/**
 * @file notificationEvaluator — Evaluates notification triggers on application startup.
 * INTENT: Generates in-app alerts for rent due, overdue payments, contract expiry,
 *         escalation steps, document expiry, recurring expense due, and backup failures.
 *
 * CONSTRAINT: All message bodies are resolved using tenant preferred_language (or app_language).
 */
import { type Database } from 'better-sqlite3'
import { db } from '../db/database'
import { toLocalISODate } from '../utils/dateUtils'
import { evaluateLifecycleNotifications } from './notificationEvaluatorLifecycle'
import { evaluateRentNotifications } from './notificationEvaluatorRent'
import type { NotificationInserter } from './notificationEvaluatorShared'

export { resolveLanguage, resolveTemplateMessage } from './notificationMessage'

export function evaluateNotifications(dbParam?: Database): void {
  const targetDb = dbParam || db
  const settings = targetDb.prepare('SELECT * FROM settings WHERE id = 1').get() as {
    app_language: string
    reminder_days_before_due: number
    reminder_days_before_contract_end: number
    reminder_days_before_document_expiry: number
    reminder_days_before_recurring_expense: number
  }
  const appLanguage = settings?.app_language || 'en'

  // Pre-load all notification templates in a single query to eliminate N+1 lookup queries
  const templateRows = targetDb
    .prepare('SELECT trigger_type, language, message_body FROM notification_templates')
    .all() as Array<{ trigger_type: string; language: string; message_body: string }>
  const templateMap = new Map<string, string>()
  for (const row of templateRows) {
    templateMap.set(`${row.trigger_type}:${row.language}`, row.message_body)
  }

  targetDb.transaction(() => {
    const today = toLocalISODate(new Date())

    // DECISION: INSERT OR IGNORE + the UNIQUE idx_notifications_dedup index (migration 033) is the
    //           single dedup mechanism. The previous WHERE NOT EXISTS (... is_read = 0) guard let
    //           re-inserts of already-READ rows through, which then hit the unique index and
    //           aborted the WHOLE evaluation transaction on the next launch.
    const insert = targetDb.prepare(`
      INSERT OR IGNORE INTO notifications (notification_type, entity_type, entity_id, title, message, message_key, message_vars, due_date)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `) as unknown as NotificationInserter

    evaluateRentNotifications(targetDb, today, insert, appLanguage, templateMap)
    evaluateLifecycleNotifications(targetDb, today, settings, insert, appLanguage, templateMap)

    // 7. Retention: purge dismissed notifications older than 90 days. Recent dismissed rows are
    //    kept so idx_notifications_dedup keeps suppressing re-inserts; a purged row can only be
    //    re-created if its trigger is STILL live (e.g. rent still unpaid), which is intentional.
    targetDb
      .prepare(
        `DELETE FROM notifications WHERE status = 'dismissed' AND created_at < datetime('now', '-90 days')`
      )
      .run()
  })()
}
