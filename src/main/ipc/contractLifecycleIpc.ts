import { ipcMain } from 'electron'
import { ZodError } from 'zod'
import {
  validateEscalationSchedule,
  persistSchedule,
  type EscalationYearInput,
  EscalationValidationError
} from '../db/contractEscalation'
import { syncPropertyStatus, logHistory } from '../db/contractHelpers'
import { db } from '../db/database'
import { generateDuesForContract, regenerateFutureDues } from '../db/duesGeneration'
import { appendLedgerEntry } from '../db/ledgerService'
import { createPayment } from '../db/paymentRepository'
import { toLocalISODate } from '../utils/dateUtils'
import { logger } from '../utils/logger'
import {
  contractDeleteSchema,
  contractRenewSchema,
  contractTerminateSchema,
  depositStatusUpdateSchema,
  escalationSetSchema
} from './contractSchemas'

/**
 * INTENT: Lifecycle IPC handlers for contracts — escalation schedule replacement, renewal,
 *         termination, archival, and security deposit status updates.
 */
export function registerContractLifecycleHandlers(): void {
  // Replace a contract's multi-year escalation schedule (FR-CON-09..13)
  ipcMain.handle('contracts:setEscalation', async (_, data: unknown) => {
    try {
      const v = escalationSetSchema.parse(data)
      const contract = db
        .prepare('SELECT start_date FROM contracts WHERE id = ?')
        .get(v.contract_id) as { start_date: string } | undefined
      if (!contract) throw new Error('CONTRACT_NOT_FOUND')

      validateEscalationSchedule(contract.start_date, v.schedule as EscalationYearInput[])

      db.transaction(() => {
        persistSchedule(db, v.contract_id, v.schedule as EscalationYearInput[])
        // Flip the contract to variable-escalation mode + set the term length (BR-16)
        db.prepare(
          `UPDATE contracts SET has_variable_escalation = 1,
             contract_term_years = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`
        ).run(v.schedule.length, v.contract_id)
        logHistory(v.contract_id, 'amended', null, 'set escalation schedule')
        // Escalation changes future per-period amounts; rebuild pending future dues to match.
        regenerateFutureDues(db, v.contract_id)
      })()
      return { success: true, yearCount: v.schedule.length }
    } catch (error: unknown) {
      logger.error('Error setting escalation', error)
      if (error instanceof EscalationValidationError) throw new Error(error.message)
      if (error instanceof ZodError) throw new Error('INVALID_INPUT')
      throw error
    }
  })

  ipcMain.handle('contracts:terminate', async (_, payload: unknown) => {
    try {
      const { id, reason } = contractTerminateSchema.parse(payload)
      const old = db.prepare('SELECT * FROM contracts WHERE id = ?').get(id) as
        Record<string, unknown> | undefined
      if (!old) throw new Error('CONTRACT_NOT_FOUND')

      db.transaction(() => {
        // INTENT: migration 014 replaced 'terminated' with 'cancelled' in the enum; the
        //         previous 'terminated' write here would violate the CHECK constraint.
        db.prepare(
          `UPDATE contracts SET status = 'cancelled', cancellation_reason = ?,
             updated_at = CURRENT_TIMESTAMP WHERE id = ?`
        ).run(reason ?? null, id)
        logHistory(id, 'cancelled', old, reason ?? undefined)
        syncPropertyStatus(old.property_id as number)
      })()
      return { success: true }
    } catch (error) {
      logger.error('Error terminating contract', error)
      throw new Error('FAILED_TO_TERMINATE_CONTRACT')
    }
  })

  /**
   * INTENT: Renew an existing contract in place (FR-CON-04, FR-CON-13; SRS §11.3 / §11.3b).
   * CONSTRAINT: One atomic transaction — contract UPDATE + schedule replacement + history
   *             snapshot + property status sync all succeed together or all roll back.
   * DECISION: Renewal updates start_date to the renewal date so the escalation validator's
   *           BR-17 ("year-1 date must equal contract start") holds without modification.
   *           The full prior state (contract row + schedule) is snapshotted into
   *           contract_history.previous_values_json with action_type='renewed' (BR-07).
   * CAVEAT: Eligibility is status IN ('active','expired'). 'draft' / 'cancelled' / 'renewing'
   *         cannot be renewed (D4).
   */
  ipcMain.handle('contracts:renew', async (_, data: unknown) => {
    try {
      const v = contractRenewSchema.parse(data)

      if (new Date(v.new_end_date) <= new Date(v.new_start_date)) {
        throw new Error('RENEWAL_END_BEFORE_START')
      }

      const old = db
        .prepare('SELECT * FROM contracts WHERE id = ? AND is_archived = 0')
        .get(v.contract_id) as Record<string, unknown> | undefined
      if (!old) throw new Error('CONTRACT_NOT_FOUND')

      if (old.status !== 'active' && old.status !== 'expired') {
        throw new Error('CONTRACT_NOT_RENEWABLE')
      }

      // Variable escalation: validate the schedule against BR-17 using the NEW start date.
      if (v.has_variable_escalation === 1) {
        if (!v.schedule || v.schedule.length < 2) {
          throw new Error('SCHEDULE_TOO_SHORT')
        }
        validateEscalationSchedule(v.new_start_date, v.schedule as EscalationYearInput[])
      }

      const priorSchedule = db
        .prepare(
          'SELECT * FROM rent_escalation_schedule WHERE contract_id = ? ORDER BY year_number'
        )
        .all(v.contract_id) as unknown[]

      db.transaction(() => {
        db.prepare(
          `UPDATE contracts SET
             start_date = @new_start_date, end_date = @new_end_date,
             rent_amount = @rent_amount, security_deposit = @security_deposit,
             has_variable_escalation = @has_variable_escalation,
             contract_term_years = @contract_term_years,
             annual_increase_percent = @annual_increase_percent,
             payment_frequency = @payment_frequency, payment_method = @payment_method,
             auto_renew = @auto_renew, auto_renew_increase_percent = @auto_renew_increase_percent,
             status = 'active', cancellation_reason = NULL,
             notes = @notes, updated_at = CURRENT_TIMESTAMP
           WHERE id = @contract_id`
        ).run({
          contract_id: v.contract_id,
          new_start_date: v.new_start_date,
          new_end_date: v.new_end_date,
          rent_amount: v.rent_amount,
          security_deposit: v.security_deposit,
          has_variable_escalation: v.has_variable_escalation,
          contract_term_years: v.contract_term_years,
          annual_increase_percent: v.annual_increase_percent ?? null,
          // Manual renewal may amend frequency/method; fall back to the prior values when omitted.
          payment_frequency: v.payment_frequency ?? (old.payment_frequency as string),
          payment_method: v.payment_method ?? (old.payment_method as string | null) ?? null,
          auto_renew: v.auto_renew,
          auto_renew_increase_percent: v.auto_renew_increase_percent ?? null,
          notes: v.notes ?? null
        })

        if (v.has_variable_escalation === 1 && v.schedule) {
          persistSchedule(db, v.contract_id, v.schedule as EscalationYearInput[])
        } else if (priorSchedule.length > 0) {
          // Clear stale schedule when renewing into flat mode (or staying flat with a prior variable history).
          db.prepare('DELETE FROM rent_escalation_schedule WHERE contract_id = ?').run(
            v.contract_id
          )
        }

        logHistory(
          v.contract_id,
          'renewed',
          { contract: old, schedule: priorSchedule },
          `renewed: ${v.new_start_date} → ${v.new_end_date}`
        )
        syncPropertyStatus(old.property_id as number)
        // Generate dues for the renewed term (idempotent for any overlap with prior periods).
        generateDuesForContract(db, v.contract_id)
      })()
      return { success: true, id: v.contract_id }
    } catch (error: unknown) {
      logger.error('Error renewing contract', error)
      if (error instanceof EscalationValidationError) throw new Error(error.message)
      if (error instanceof ZodError) throw new Error('INVALID_INPUT')
      throw error
    }
  })

  ipcMain.handle('contracts:delete', async (_, data: unknown) => {
    try {
      const id = contractDeleteSchema.parse(data)
      const old = db.prepare('SELECT property_id FROM contracts WHERE id = ?').get(id) as
        { property_id: number } | undefined
      if (!old) throw new Error('CONTRACT_NOT_FOUND')
      db.transaction(() => {
        db.prepare(
          'UPDATE contracts SET is_archived = 1, updated_at = CURRENT_TIMESTAMP WHERE id = ?'
        ).run(id)
        syncPropertyStatus(old.property_id)
      })()
      return { success: true }
    } catch (error) {
      if (error instanceof ZodError) throw new Error('INVALID_INPUT')
      if (error instanceof Error && error.message === 'CONTRACT_NOT_FOUND') throw error
      logger.error('Error deleting contract', error)
      throw new Error('FAILED_TO_DELETE_CONTRACT')
    }
  })

  /**
   * FR-INC-02: Update deposit status (held → returned | partially_forfeited | forfeited).
   * CONSTRAINT: Atomic transaction — updates deposit_status + creates payment + ledger entry.
   * DECISION: Return creates a refund payment (negative amount) for returned/forfeited deposits.
   *           Partially forfeited allows a custom amount (refund the difference, forfeit the rest).
   */
  ipcMain.handle('contracts:updateDepositStatus', async (_, data: unknown) => {
    try {
      const { contract_id, new_status, refund_amount, forfeit_amount, notes } =
        depositStatusUpdateSchema.parse(data)

      const contract = db
        .prepare(
          `SELECT c.*, p.currency AS property_currency
           FROM contracts c JOIN properties p ON c.property_id = p.id
           WHERE c.id = ?`
        )
        .get(contract_id) as
        | {
            id: number
            security_deposit: number
            deposit_status: string | null
            property_id: number
            property_currency: string
            tenant_id: number | null
            status: string
          }
        | undefined

      if (!contract) throw new Error('CONTRACT_NOT_FOUND')
      if (contract.deposit_status !== 'held') {
        throw new Error('DEPOSIT_NOT_HELD')
      }
      if (contract.security_deposit <= 0) {
        throw new Error('NO_DEPOSIT_TO_PROCESS')
      }

      // Validate amounts for partial forfeiture
      if (new_status === 'partially_forfeited') {
        if (refund_amount == null || forfeit_amount == null) {
          throw new Error('PARTIAL_FORFEIT_REQUIRES_AMOUNTS')
        }
        if (Math.abs(refund_amount + forfeit_amount - contract.security_deposit) > 0.01) {
          throw new Error('AMOUNTS_MUST_SUM_TO_DEPOSIT')
        }
      }

      db.transaction(() => {
        // Update deposit_status on the contract
        db.prepare(
          `UPDATE contracts SET deposit_status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`
        ).run(new_status, contract_id)

        // Create refund payment(s) via ledger
        if (new_status === 'returned' || new_status === 'partially_forfeited') {
          const refundAmt = new_status === 'returned' ? contract.security_deposit : refund_amount!
          if (refundAmt > 0) {
            createPayment(db, {
              contract_id,
              property_id: contract.property_id,
              tenant_id: contract.tenant_id,
              payment_type: 'deposit',
              payment_date: toLocalISODate(new Date()),
              amount: refundAmt,
              currency: contract.property_currency,
              property_currency: contract.property_currency,
              notes: notes ?? `Deposit ${new_status}`
            })
          }
        }
        if (new_status === 'partially_forfeited' && forfeit_amount! > 0) {
          // Forfeited portion goes as income
          appendLedgerEntry(db, {
            propertyId: contract.property_id,
            entryType: 'income',
            referenceType: 'manual',
            referenceId: contract_id,
            debit: forfeit_amount!,
            currency: contract.property_currency,
            entryDate: toLocalISODate(new Date()),
            description: `[deposit_forfeiture] ${notes ?? 'Deposit forfeited'}`
          })
        }

        logHistory(contract_id, 'amended', null, `deposit ${new_status}`)
      })()

      return { success: true }
    } catch (error: unknown) {
      logger.error('Error updating deposit status', error)
      if (error instanceof ZodError) throw new Error('INVALID_INPUT')
      throw error
    }
  })
}
