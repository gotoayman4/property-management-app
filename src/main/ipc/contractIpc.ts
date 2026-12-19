import { ipcMain } from 'electron'
import { ZodError } from 'zod'
import { checkOverlap, syncPropertyStatus, logHistory } from '../db/contractHelpers'
import { db } from '../db/database'
import { generateDuesForContract, regenerateFutureDues } from '../db/duesGeneration'
import { logger } from '../utils/logger'
import { registerContractLifecycleHandlers } from './contractLifecycleIpc'
import { contractCreateSchema, contractUpdateSchema } from './contractSchemas'

/**
 * INTENT: IPC handlers for the contracts domain (renamed from leases) + multi-year escalation.
 * CONSTRAINT: All writes that touch escalation or status changes are atomic (db.transaction)
 *             and log to contract_history (BR-07). Channels use the domain:verb convention.
 */

export function registerContractIpcHandlers(): void {
  ipcMain.handle(
    'contracts:list',
    async (_, filters?: { status?: string; property_id?: number; tenant_id?: number }) => {
      try {
        let query = `
          SELECT c.*,
                 p.name AS property_name, p.code AS property_code,
                 t.fullname AS tenant_fullname, t.code AS tenant_code
          FROM contracts c
          JOIN properties p ON c.property_id = p.id
          JOIN tenants t ON c.tenant_id = t.id
          WHERE c.is_archived = 0
        `
        const params: unknown[] = []
        if (filters) {
          if (filters.status) {
            query += ' AND c.status = ?'
            params.push(filters.status)
          }
          if (filters.property_id) {
            query += ' AND c.property_id = ?'
            params.push(filters.property_id)
          }
          if (filters.tenant_id) {
            query += ' AND c.tenant_id = ?'
            params.push(filters.tenant_id)
          }
        }
        query += ' ORDER BY c.start_date DESC'
        return db.prepare(query).all(...params)
      } catch (error) {
        logger.error('Error listing contracts', error)
        throw new Error('FAILED_TO_LIST_CONTRACTS')
      }
    }
  )

  ipcMain.handle('contracts:get', async (_, id: number) => {
    try {
      return db
        .prepare(
          `SELECT c.*, p.name AS property_name, p.code AS property_code,
                  t.fullname AS tenant_fullname, t.code AS tenant_code
           FROM contracts c
           JOIN properties p ON c.property_id = p.id
           JOIN tenants t ON c.tenant_id = t.id
           WHERE c.id = ? AND c.is_archived = 0`
        )
        .get(id)
    } catch (error) {
      logger.error('Error getting contract', error)
      throw new Error('FAILED_TO_GET_CONTRACT')
    }
  })

  // Return the full escalation schedule + history for a contract (detail view)
  ipcMain.handle('contracts:getDetail', async (_, id: number) => {
    try {
      const contract = db
        .prepare(
          `SELECT c.*, p.name AS property_name, p.code AS property_code,
                  t.fullname AS tenant_fullname, t.code AS tenant_code
           FROM contracts c
           JOIN properties p ON c.property_id = p.id
           JOIN tenants t ON c.tenant_id = t.id
           WHERE c.id = ?`
        )
        .get(id)
      const schedule = db
        .prepare(
          'SELECT * FROM rent_escalation_schedule WHERE contract_id = ? ORDER BY year_number'
        )
        .all(id)
      const history = db
        .prepare('SELECT * FROM contract_history WHERE contract_id = ? ORDER BY changed_at DESC')
        .all(id)
      return { contract, schedule, history }
    } catch (error) {
      logger.error('Error getting contract detail', error)
      throw new Error('FAILED_TO_GET_CONTRACT_DETAIL')
    }
  })

  ipcMain.handle('contracts:create', async (_, data: unknown) => {
    try {
      const v = contractCreateSchema.parse(data)
      if (new Date(v.end_date) <= new Date(v.start_date))
        throw new Error('CONTRACT_END_DATE_INVALID')
      if (v.status === 'active' && checkOverlap(v.property_id, v.start_date, v.end_date)) {
        throw new Error('CONTRACT_OVERLAPS')
      }
      if (db.prepare('SELECT 1 FROM contracts WHERE contract_number = ?').get(v.contract_number)) {
        throw new Error('CONTRACT_NUMBER_DUPLICATE')
      }

      let insertedId = 0
      db.transaction(() => {
        const res = db
          .prepare(
            `INSERT INTO contracts (
               contract_number, property_id, tenant_id, start_date, end_date, rent_amount, currency,
               payment_frequency, payment_due_day, security_deposit, status, contract_term_years,
               has_variable_escalation, annual_increase_percent, payment_method,
               auto_renew, auto_renew_increase_percent, notes
             ) VALUES (
               @contract_number, @property_id, @tenant_id, @start_date, @end_date, @rent_amount, @currency,
               @payment_frequency, @payment_due_day, @security_deposit, @status, @contract_term_years,
               @has_variable_escalation, @annual_increase_percent, @payment_method,
               @auto_renew, @auto_renew_increase_percent, @notes
             )`
          )
          .run({
            contract_number: v.contract_number,
            property_id: v.property_id,
            tenant_id: v.tenant_id,
            start_date: v.start_date,
            end_date: v.end_date,
            rent_amount: v.rent_amount,
            currency: v.currency,
            payment_frequency: v.payment_frequency,
            payment_due_day: v.payment_due_day,
            security_deposit: v.security_deposit,
            status: v.status,
            contract_term_years: v.contract_term_years,
            has_variable_escalation: v.has_variable_escalation,
            annual_increase_percent: v.annual_increase_percent ?? null,
            payment_method: v.payment_method ?? null,
            auto_renew: v.auto_renew,
            auto_renew_increase_percent: v.auto_renew_increase_percent ?? null,
            notes: v.notes ?? null
          })
        insertedId = Number(res.lastInsertRowid)
        logHistory(insertedId, 'created', null)
        syncPropertyStatus(v.property_id)
        // Materialize the receivables schedule up-front so backdated contracts immediately
        // surface their accumulated arrears (idempotent; runs in this same transaction).
        generateDuesForContract(db, insertedId)
      })()
      return { id: insertedId, ...v }
    } catch (error: unknown) {
      logger.error('Error creating contract', error)
      if (error instanceof ZodError) throw new Error('INVALID_INPUT')
      throw error
    }
  })

  ipcMain.handle('contracts:update', async (_, data: unknown) => {
    try {
      const v = contractUpdateSchema.parse(data)
      if (new Date(v.end_date) <= new Date(v.start_date))
        throw new Error('CONTRACT_END_DATE_INVALID')
      if (v.status === 'active' && checkOverlap(v.property_id, v.start_date, v.end_date, v.id)) {
        throw new Error('CONTRACT_OVERLAPS')
      }
      if (
        db
          .prepare('SELECT 1 FROM contracts WHERE contract_number = ? AND id != ?')
          .get(v.contract_number, v.id)
      ) {
        throw new Error('CONTRACT_NUMBER_DUPLICATE')
      }

      const old = db.prepare('SELECT * FROM contracts WHERE id = ?').get(v.id) as
        Record<string, unknown> | undefined
      if (!old) throw new Error('CONTRACT_NOT_FOUND')

      db.transaction(() => {
        db.prepare(
          `UPDATE contracts SET
             contract_number = @contract_number, property_id = @property_id, tenant_id = @tenant_id,
             start_date = @start_date, end_date = @end_date, rent_amount = @rent_amount, currency = @currency,
             payment_frequency = @payment_frequency, payment_due_day = @payment_due_day,
             security_deposit = @security_deposit, status = @status,
             contract_term_years = @contract_term_years, has_variable_escalation = @has_variable_escalation,
             annual_increase_percent = @annual_increase_percent, payment_method = @payment_method,
             auto_renew = @auto_renew, auto_renew_increase_percent = @auto_renew_increase_percent, notes = @notes,
             updated_at = CURRENT_TIMESTAMP
           WHERE id = @id`
        ).run({
          id: v.id,
          contract_number: v.contract_number,
          property_id: v.property_id,
          tenant_id: v.tenant_id,
          start_date: v.start_date,
          end_date: v.end_date,
          rent_amount: v.rent_amount,
          currency: v.currency,
          payment_frequency: v.payment_frequency,
          payment_due_day: v.payment_due_day,
          security_deposit: v.security_deposit,
          status: v.status,
          contract_term_years: v.contract_term_years,
          has_variable_escalation: v.has_variable_escalation,
          annual_increase_percent: v.annual_increase_percent ?? null,
          payment_method: v.payment_method ?? null,
          auto_renew: v.auto_renew,
          auto_renew_increase_percent: v.auto_renew_increase_percent ?? null,
          notes: v.notes ?? null
        })
        logHistory(v.id, 'amended', old)
        syncPropertyStatus(v.property_id)
        const oldProp = old.property_id as number
        if (oldProp !== v.property_id) syncPropertyStatus(oldProp)
        // Rebuild only FUTURE pending dues from the amended terms; past/paid rows are preserved.
        regenerateFutureDues(db, v.id)
      })()
      return v
    } catch (error: unknown) {
      logger.error('Error updating contract', error)
      if (error instanceof ZodError) throw new Error('INVALID_INPUT')
      throw error
    }
  })

  registerContractLifecycleHandlers()
}
