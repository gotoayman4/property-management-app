import { ipcMain } from 'electron'
import { db } from '../db/database'
import {
  getNextDueDate,
  normalizeFrequency,
  shouldMarkEnded,
  type RecurringScheduleTemplate
} from '../db/recurringSchedule'
import { evaluateRecurringExpenses, loadTemplateForSchedule } from '../services/recurringEvaluator'
import { toLocalISODate } from '../utils/dateUtils'
import { logger } from '../utils/logger'
import { registerRecurringExpenseInstanceHandlers } from './recurringExpenseInstanceIpc'
import {
  templateCreateSchema,
  templateUpdateSchema,
  templateListFiltersSchema,
  idSchema
} from './recurringExpenseSchemas'

export { evaluateRecurringExpenses }

export function registerRecurringExpenseIpcHandlers(): void {
  ipcMain.handle('recurringExpenses:list', async (_, rawFilters: unknown) => {
    try {
      const filters = rawFilters ? templateListFiltersSchema.parse(rawFilters) : undefined
      let query = `
        SELECT t.*,
               p.name as property_name, p.code as property_code,
               c.name_key as category_name_key
        FROM recurring_expense_templates t
        LEFT JOIN properties p ON t.property_id = p.id
        LEFT JOIN expense_categories c ON t.category_id = c.id
        WHERE 1=1`
      const params: (string | number)[] = []

      if (filters?.property_id !== undefined) {
        query += ' AND t.property_id = ?'
        params.push(filters.property_id)
      }
      if (filters?.is_active !== undefined) {
        query += ' AND t.is_active = ?'
        params.push(filters.is_active ? 1 : 0)
      }
      if (filters?.frequency !== undefined) {
        query += ' AND t.frequency = ?'
        params.push(filters.frequency)
      }

      query += ' ORDER BY t.is_active DESC, t.next_due_date ASC, t.name ASC'
      const rows = db.prepare(query).all(...params) as Array<Record<string, unknown>>

      const today = toLocalISODate(new Date())
      return rows.map((row) => {
        const scheduleTpl = loadTemplateForSchedule(row)
        const isEnded = shouldMarkEnded(scheduleTpl, today)
        return {
          ...row,
          is_active: Number(row['is_active']) === 1 && !isEnded,
          is_ended: isEnded
        }
      })
    } catch (err) {
      if (process.env.NODE_ENV !== 'production')
        logger.error('Error listing recurring expenses', err)
      throw new Error('FAILED_TO_LIST_RECURRING_TEMPLATES')
    }
  })

  ipcMain.handle('recurringExpenses:get', async (_, rawId: unknown) => {
    try {
      const id = idSchema.parse(rawId)
      const row = db
        .prepare(
          `SELECT t.*,
                  p.name as property_name, p.code as property_code,
                  c.name_key as category_name_key
           FROM recurring_expense_templates t
           LEFT JOIN properties p ON t.property_id = p.id
           LEFT JOIN expense_categories c ON t.category_id = c.id
           WHERE t.id = ?`
        )
        .get(id) as Record<string, unknown> | undefined

      if (!row) throw new Error('RECURRING_TEMPLATE_NOT_FOUND')

      const today = toLocalISODate(new Date())
      const scheduleTpl = loadTemplateForSchedule(row)
      const isEnded = shouldMarkEnded(scheduleTpl, today)

      return {
        ...row,
        is_active: Number(row['is_active']) === 1 && !isEnded,
        is_ended: isEnded
      }
    } catch (err) {
      if (err instanceof Error && err.message === 'RECURRING_TEMPLATE_NOT_FOUND') {
        throw err
      }
      throw new Error('FAILED_TO_GET_RECURRING_TEMPLATE')
    }
  })

  ipcMain.handle('recurringExpenses:create', async (_, rawData: unknown) => {
    try {
      const data = templateCreateSchema.parse(rawData)

      if (data.property_id !== null) {
        const prop = db
          .prepare('SELECT id FROM properties WHERE id = ? AND is_archived = 0')
          .get(data.property_id)
        if (!prop) throw new Error('PROPERTY_NOT_FOUND')
      }

      const cat = db.prepare('SELECT id FROM expense_categories WHERE id = ?').get(data.category_id)
      if (!cat) throw new Error('CATEGORY_NOT_FOUND')

      const normalizedFreq = normalizeFrequency(data.frequency)
      const initialNextDue = data.start_date

      let templateId = 0
      db.transaction(() => {
        const res = db
          .prepare(
            `INSERT INTO recurring_expense_templates (
               property_id, category_id, name, description, amount, currency, frequency, day_of_month,
               start_date, end_date, next_due_date, vendor_name, notes, is_active
             ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`
          )
          .run(
            data.property_id,
            data.category_id,
            data.name,
            data.name,
            data.amount,
            data.currency.toUpperCase(),
            normalizedFreq,
            data.day_of_month,
            data.start_date,
            data.end_date ?? null,
            initialNextDue,
            data.vendor_name ?? null,
            data.notes ?? null
          )

        templateId = Number(res.lastInsertRowid)
      })()

      return { success: true, id: templateId }
    } catch (err) {
      logger.error('Error in recurringExpenses:create', err)
      if (
        err instanceof Error &&
        (err.message === 'PROPERTY_NOT_FOUND' || err.message === 'CATEGORY_NOT_FOUND')
      ) {
        throw err
      }
      throw new Error('FAILED_TO_CREATE_RECURRING_TEMPLATE')
    }
  })

  ipcMain.handle('recurringExpenses:update', async (_, rawData: unknown) => {
    try {
      const data = templateUpdateSchema.parse(rawData)

      const existing = db
        .prepare('SELECT * FROM recurring_expense_templates WHERE id = ?')
        .get(data.id) as Record<string, unknown> | undefined
      if (!existing) throw new Error('RECURRING_TEMPLATE_NOT_FOUND')

      if (data.property_id !== null) {
        const prop = db
          .prepare('SELECT id FROM properties WHERE id = ? AND is_archived = 0')
          .get(data.property_id)
        if (!prop) throw new Error('PROPERTY_NOT_FOUND')
      }

      const cat = db.prepare('SELECT id FROM expense_categories WHERE id = ?').get(data.category_id)
      if (!cat) throw new Error('CATEGORY_NOT_FOUND')

      const normalizedFreq = normalizeFrequency(data.frequency)
      const existingSchedule = loadTemplateForSchedule(existing)
      const updatedSchedule: RecurringScheduleTemplate = {
        ...existingSchedule,
        frequency: normalizedFreq,
        day_of_month: data.day_of_month,
        start_date: data.start_date,
        end_date: data.end_date ?? null
      }
      const recalculatedNextDue = getNextDueDate(
        updatedSchedule,
        existingSchedule.last_generated_date ?? data.start_date
      )

      db.prepare(
        `UPDATE recurring_expense_templates
         SET property_id = ?, category_id = ?, name = ?, amount = ?, currency = ?,
             frequency = ?, day_of_month = ?, start_date = ?, end_date = ?,
             next_due_date = ?, vendor_name = ?, notes = ?, updated_at = CURRENT_TIMESTAMP
         WHERE id = ?`
      ).run(
        data.property_id,
        data.category_id,
        data.name,
        data.amount,
        data.currency.toUpperCase(),
        normalizedFreq,
        data.day_of_month,
        data.start_date,
        data.end_date ?? null,
        recalculatedNextDue,
        data.vendor_name ?? null,
        data.notes ?? null,
        data.id
      )

      return { success: true }
    } catch (err) {
      if (
        err instanceof Error &&
        (err.message === 'RECURRING_TEMPLATE_NOT_FOUND' ||
          err.message === 'PROPERTY_NOT_FOUND' ||
          err.message === 'CATEGORY_NOT_FOUND')
      ) {
        throw err
      }
      throw new Error('FAILED_TO_UPDATE_RECURRING_TEMPLATE')
    }
  })

  ipcMain.handle('recurringExpenses:activate', async (_, rawId: unknown) => {
    try {
      const id = idSchema.parse(rawId)
      const res = db
        .prepare('UPDATE recurring_expense_templates SET is_active = 1 WHERE id = ?')
        .run(id)
      if (res.changes === 0) throw new Error('RECURRING_TEMPLATE_NOT_FOUND')
      return { success: true, is_active: true }
    } catch (err) {
      if (err instanceof Error && err.message === 'RECURRING_TEMPLATE_NOT_FOUND') throw err
      throw new Error('FAILED_TO_ACTIVATE_RECURRING_TEMPLATE')
    }
  })

  ipcMain.handle('recurringExpenses:deactivate', async (_, rawId: unknown) => {
    try {
      const id = idSchema.parse(rawId)
      const res = db
        .prepare('UPDATE recurring_expense_templates SET is_active = 0 WHERE id = ?')
        .run(id)
      if (res.changes === 0) throw new Error('RECURRING_TEMPLATE_NOT_FOUND')
      return { success: true, is_active: false }
    } catch (err) {
      if (err instanceof Error && err.message === 'RECURRING_TEMPLATE_NOT_FOUND') throw err
      throw new Error('FAILED_TO_DEACTIVATE_RECURRING_TEMPLATE')
    }
  })

  ipcMain.handle('recurringExpenses:toggleActive', async (_, rawId: unknown) => {
    try {
      const id = idSchema.parse(rawId)
      const row = db
        .prepare('SELECT is_active FROM recurring_expense_templates WHERE id = ?')
        .get(id) as { is_active: number } | undefined
      if (!row) throw new Error('RECURRING_TEMPLATE_NOT_FOUND')

      const nextActive = row.is_active === 1 ? 0 : 1
      db.prepare('UPDATE recurring_expense_templates SET is_active = ? WHERE id = ?').run(
        nextActive,
        id
      )

      return { success: true, is_active: nextActive === 1 }
    } catch (err) {
      if (err instanceof Error && err.message === 'RECURRING_TEMPLATE_NOT_FOUND') throw err
      throw new Error('FAILED_TO_TOGGLE_RECURRING_TEMPLATE')
    }
  })

  ipcMain.handle('recurringExpenses:delete', async (_, rawId: unknown) => {
    try {
      const id = idSchema.parse(rawId)
      const res = db.prepare('DELETE FROM recurring_expense_templates WHERE id = ?').run(id)
      if (res.changes === 0) throw new Error('RECURRING_TEMPLATE_NOT_FOUND')
      return { success: true }
    } catch (err) {
      if (err instanceof Error && err.message === 'RECURRING_TEMPLATE_NOT_FOUND') throw err
      throw new Error('FAILED_TO_DELETE_RECURRING_TEMPLATE')
    }
  })

  registerRecurringExpenseInstanceHandlers()
}
