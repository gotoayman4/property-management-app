import { ipcMain } from 'electron'
import { db } from '../db/database'
import { createExpense, ExpenseError } from '../db/expenseRepository'
import {
  evaluateRecurringExpenses,
  loadTemplateForSchedule,
  isInstanceActioned,
  insertLogRow,
  advanceTemplateCursor
} from '../services/recurringEvaluator'
import { toLocalISODate } from '../utils/dateUtils'
import { logger } from '../utils/logger'
import { idSchema, skipSchema, confirmSchema } from './recurringExpenseSchemas'

/** Registration of instance-level recurring expense handlers (skip, confirm, pending, logs). */
export function registerRecurringExpenseInstanceHandlers(): void {
  const handleSkip = async (_: unknown, rawData: unknown): Promise<{ success: boolean }> => {
    try {
      const data = skipSchema.parse(rawData)
      const tplRow = db
        .prepare('SELECT * FROM recurring_expense_templates WHERE id = ?')
        .get(data.template_id) as Record<string, unknown> | undefined
      if (!tplRow) throw new Error('RECURRING_TEMPLATE_NOT_FOUND')

      if (isInstanceActioned(data.template_id, data.due_date)) {
        throw new Error('INSTANCE_ALREADY_ACTIONED')
      }

      const template = loadTemplateForSchedule(tplRow)
      db.transaction(() => {
        insertLogRow({
          template_id: data.template_id,
          due_date: data.due_date,
          action: 'skipped',
          expense_id: null,
          skip_reason: data.skip_reason
        })
        advanceTemplateCursor(data.template_id, template, data.due_date)
      })()

      return { success: true }
    } catch (err) {
      if (
        err instanceof Error &&
        (err.message === 'RECURRING_TEMPLATE_NOT_FOUND' ||
          err.message === 'INSTANCE_ALREADY_ACTIONED')
      ) {
        throw err
      }
      throw new Error('FAILED_TO_SKIP_RECURRING_EXPENSE')
    }
  }

  ipcMain.handle('recurringExpenses:skip', handleSkip)
  ipcMain.handle('recurringExpenses:skipInstance', handleSkip)

  const handleConfirm = async (
    _: unknown,
    rawData: unknown
  ): Promise<{ success: boolean; expense_id: number }> => {
    try {
      const data = confirmSchema.parse(rawData)
      const tplRow = db
        .prepare(
          `SELECT t.*, p.currency as prop_currency
           FROM recurring_expense_templates t
           LEFT JOIN properties p ON t.property_id = p.id AND p.is_archived = 0
           WHERE t.id = ?`
        )
        .get(data.template_id) as Record<string, unknown> | undefined

      if (!tplRow) throw new Error('RECURRING_TEMPLATE_NOT_FOUND')

      if (isInstanceActioned(data.template_id, data.due_date)) {
        throw new Error('INSTANCE_ALREADY_ACTIONED')
      }

      const template = loadTemplateForSchedule(tplRow)
      const propertyId = tplRow['property_id'] !== null ? Number(tplRow['property_id']) : null
      const categoryId = Number(tplRow['category_id'])
      const templateAmount = Number(tplRow['amount'])
      const templateCurrency = String(tplRow['currency'])
      const propCurrency = tplRow['prop_currency'] ? String(tplRow['prop_currency']) : null
      const vendorName = tplRow['vendor_name'] ? String(tplRow['vendor_name']) : null
      const tplName = String(tplRow['name'])

      const confirmAmount = data.amount ?? templateAmount
      const effectiveCurrency = propCurrency ?? templateCurrency
      const finalNotes = data.notes ?? `[recurring_auto] ${tplName} ${data.due_date}`

      let createdExpenseId = 0
      db.transaction(() => {
        const { expense_id } = createExpense(db, {
          property_id: propertyId,
          category_id: categoryId,
          recurring_template_id: data.template_id,
          expense_date: data.due_date,
          vendor_name: vendorName,
          amount: confirmAmount,
          currency: templateCurrency,
          property_currency: effectiveCurrency,
          notes: finalNotes
        })

        createdExpenseId = expense_id

        insertLogRow({
          template_id: data.template_id,
          due_date: data.due_date,
          action: 'confirmed',
          expense_id: createdExpenseId,
          skip_reason: null
        })

        advanceTemplateCursor(data.template_id, template, data.due_date)
      })()

      return { success: true, expense_id: createdExpenseId }
    } catch (err) {
      if (
        err instanceof Error &&
        (err.message === 'RECURRING_TEMPLATE_NOT_FOUND' ||
          err.message === 'INSTANCE_ALREADY_ACTIONED')
      ) {
        throw err
      }
      if (err instanceof ExpenseError) {
        throw new Error(err.message)
      }
      throw new Error('FAILED_TO_CONFIRM_RECURRING_EXPENSE')
    }
  }

  ipcMain.handle('recurringExpenses:confirm', handleConfirm)
  ipcMain.handle('recurringExpenses:confirmInstance', handleConfirm)

  ipcMain.handle('recurringExpenses:pendingDue', async () => {
    try {
      const today = toLocalISODate(new Date())
      const rows = db
        .prepare(
          `SELECT t.id as template_id,
                  t.name,
                  t.property_id,
                  p.name as property_name,
                  t.next_due_date as due_date,
                  t.amount,
                  t.currency,
                  t.vendor_name,
                  t.frequency
           FROM recurring_expense_templates t
           LEFT JOIN properties p ON t.property_id = p.id
           WHERE t.is_active = 1
             AND t.next_due_date IS NOT NULL
             AND t.next_due_date <= ?
             AND (t.end_date IS NULL OR t.end_date >= t.next_due_date)
             AND NOT EXISTS (
               SELECT 1 FROM recurring_expense_log l
               WHERE l.template_id = t.id AND l.due_date = t.next_due_date
             )
           ORDER BY t.next_due_date ASC, t.name ASC`
        )
        .all(today)
      return rows
    } catch (err) {
      if (process.env.NODE_ENV !== 'production')
        logger.error('Error in recurringExpenses:pendingDue', err)
      throw new Error('FAILED_TO_GET_PENDING_DUE_RECURRING_EXPENSES')
    }
  })

  const handleLogList = async (_: unknown, rawTemplateId: unknown): Promise<unknown[]> => {
    try {
      const templateId = idSchema.parse(rawTemplateId)
      return db
        .prepare(
          `SELECT l.*, e.amount as expense_amount, e.currency as expense_currency
           FROM recurring_expense_log l
           LEFT JOIN expenses e ON l.expense_id = e.id
           WHERE l.template_id = ?
           ORDER BY l.created_at DESC`
        )
        .all(templateId)
    } catch {
      throw new Error('FAILED_TO_LIST_RECURRING_LOGS')
    }
  }

  ipcMain.handle('recurringExpenses:log', handleLogList)
  ipcMain.handle('recurringExpenses:logList', handleLogList)

  ipcMain.handle('recurringExpenses:evaluate', async () => {
    try {
      evaluateRecurringExpenses()
      return { success: true }
    } catch {
      throw new Error('FAILED_TO_EVALUATE_RECURRING_EXPENSES')
    }
  })
}
