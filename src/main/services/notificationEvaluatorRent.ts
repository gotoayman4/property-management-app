import { type Database } from 'better-sqlite3'
import type { NotificationInserter } from './notificationEvaluatorShared'
import { resolveLanguage, resolveTemplateMessage } from './notificationMessage'

/** Rent due, overdue, and arrears summary notifications driven by rent_dues. */
export function evaluateRentNotifications(
  targetDb: Database,
  today: string,
  insert: NotificationInserter,
  appLanguage: string,
  templateMap: Map<string, string>
): void {
  // Per-contract arrears aggregate across all still-open past-due dues (one row per currency;
  // a contract has a single currency so at most one row per contract).
  const arrearsRows = targetDb
    .prepare(
      `SELECT d.contract_id,
                d.currency,
                COUNT(*) AS months_overdue,
                SUM(d.amount_due - d.amount_paid) AS total_outstanding
         FROM rent_dues d
         JOIN contracts c ON d.contract_id = c.id
         WHERE d.status IN ('pending', 'partial') AND d.due_date < ? AND c.is_archived = 0
         GROUP BY d.contract_id, d.currency`
    )
    .all(today) as Array<{
    contract_id: number
    currency: string
    months_overdue: number
    total_outstanding: number
  }>
  const arrearsByContract = new Map<
    number,
    { months_overdue: number; total_outstanding: number; currency: string }
  >()
  for (const row of arrearsRows) {
    arrearsByContract.set(row.contract_id, {
      months_overdue: row.months_overdue,
      total_outstanding: row.total_outstanding,
      currency: row.currency
    })
  }

  const dueRowFields = `d.id AS due_id, d.contract_id, d.period_key, d.due_type, d.due_date,
            d.amount_due, (d.amount_due - d.amount_paid) AS outstanding, d.currency,
            p.name AS property_name, t.fullname AS tenant_name,
            t.preferred_language AS tenant_lang`

  interface DueNotifyRow {
    due_id: number
    contract_id: number
    period_key: string
    due_type: string
    due_date: string
    amount_due: number
    outstanding: number
    currency: string
    property_name: string
    tenant_name: string
    tenant_lang: string | null
  }

  // Build the enriched variable set shared by rent_due / overdue / arrears_summary.
  const buildVars = (d: DueNotifyRow): Record<string, string> => {
    const agg = arrearsByContract.get(d.contract_id)
    return {
      tenant_name: d.tenant_name,
      property_name: d.property_name,
      amount: `${d.amount_due} ${d.currency}`,
      amount_due: `${d.amount_due} ${d.currency}`,
      amount_outstanding: `${d.outstanding} ${d.currency}`,
      period: d.period_key,
      due_date: d.due_date,
      months_overdue: String(agg?.months_overdue ?? 0),
      total_outstanding: `${agg?.total_outstanding ?? d.outstanding} ${d.currency}`
    }
  }

  // 1a. Rent Due — fires ONLY on the exact due day (due_date = today). No advance reminders:
  //     upcoming dues would clutter the list for ordinary users, and if the app isn't opened on
  //     the due day the overdue evaluator (step 2) covers it on the next launch.
  const rentDueDues = targetDb
    .prepare(
      `SELECT ${dueRowFields}
         FROM rent_dues d
         JOIN properties p ON d.property_id = p.id
         JOIN contracts c ON d.contract_id = c.id
         JOIN tenants t ON d.tenant_id = t.id
         WHERE d.status IN ('pending', 'partial') AND d.due_type = 'rent'
           AND d.due_date = ? AND c.is_archived = 0`
    )
    .all(today) as DueNotifyRow[]

  for (const d of rentDueDues) {
    const vars = buildVars(d)
    const lang = resolveLanguage(d.tenant_lang, appLanguage)
    const message = resolveTemplateMessage('rent_due', lang, vars, templateMap)
    insert.run(
      'rent_due',
      'contract',
      d.contract_id,
      'rent_due_title',
      message ?? `Rent due for ${d.property_name}`,
      'notification.body.rentDue',
      JSON.stringify(vars),
      d.due_date
    )
  }

  // 2. Overdue — every open due whose due_date has already passed. Using each due's own
  //    due_date as the notification due_date makes the dedup key period-specific, so multiple
  //    unpaid periods for one contract each surface distinctly. The unread rent_due notification
  //    for the same period (if any) is removed first — ONE live notification per period.
  const deleteStaleRentDue = targetDb.prepare(
    `DELETE FROM notifications
       WHERE notification_type = 'rent_due' AND entity_type = 'contract'
         AND entity_id = ? AND due_date = ? AND is_read = 0`
  )
  const overdueDues = targetDb
    .prepare(
      `SELECT ${dueRowFields}
         FROM rent_dues d
         JOIN properties p ON d.property_id = p.id
         JOIN contracts c ON d.contract_id = c.id
         JOIN tenants t ON d.tenant_id = t.id
         WHERE d.status IN ('pending', 'partial') AND d.due_date < ? AND c.is_archived = 0
         ORDER BY d.due_date ASC`
    )
    .all(today) as DueNotifyRow[]

  for (const d of overdueDues) {
    const vars = buildVars(d)
    const lang = resolveLanguage(d.tenant_lang, appLanguage)
    const message = resolveTemplateMessage('overdue', lang, vars, templateMap)
    deleteStaleRentDue.run(d.contract_id, d.due_date)
    insert.run(
      'overdue',
      'contract',
      d.contract_id,
      'overdue_title',
      message ?? `Rent overdue for ${d.property_name}`,
      'notification.body.overdue',
      JSON.stringify(vars),
      d.due_date
    )
  }

  // 2b. Arrears Summary — one aggregate reminder per contract carrying MULTIPLE open past-due
  //     periods (the migrated pre-app debt case). Deduped on the OLDEST open due_date (stable
  //     across days — deduping on `today` re-created a fresh row every launch, cluttering the
  //     list). Stale unread summaries for the same contract are replaced when that date moves.
  const deleteStaleArrearsSummary = targetDb.prepare(
    `DELETE FROM notifications
       WHERE notification_type = 'arrears_summary' AND entity_type = 'contract'
         AND entity_id = ? AND due_date <> ? AND is_read = 0`
  )
  const arrearsSummaryDues = targetDb
    .prepare(
      `SELECT d.contract_id, MIN(d.due_date) AS due_date, d.currency,
                p.name AS property_name, t.fullname AS tenant_name,
                t.preferred_language AS tenant_lang
         FROM rent_dues d
         JOIN properties p ON d.property_id = p.id
         JOIN contracts c ON d.contract_id = c.id
         JOIN tenants t ON d.tenant_id = t.id
         WHERE d.status IN ('pending', 'partial') AND d.due_date < ? AND c.is_archived = 0
         GROUP BY d.contract_id, d.currency, p.name, t.fullname, t.preferred_language
         HAVING COUNT(*) > 1`
    )
    .all(today) as Array<{
    contract_id: number
    due_date: string
    currency: string
    property_name: string
    tenant_name: string
    tenant_lang: string | null
  }>

  for (const row of arrearsSummaryDues) {
    const agg = arrearsByContract.get(row.contract_id)
    const vars: Record<string, string> = {
      tenant_name: row.tenant_name,
      property_name: row.property_name,
      months_overdue: String(agg?.months_overdue ?? 0),
      total_outstanding: `${agg?.total_outstanding ?? 0} ${row.currency}`,
      due_date: row.due_date
    }
    const lang = resolveLanguage(row.tenant_lang, appLanguage)
    const message = resolveTemplateMessage('arrears_summary', lang, vars, templateMap)
    deleteStaleArrearsSummary.run(row.contract_id, row.due_date)
    insert.run(
      'arrears_summary',
      'contract',
      row.contract_id,
      'arrears_summary_title',
      message ??
        `${row.tenant_name} has ${agg?.months_overdue ?? 0} unpaid periods totaling ${agg?.total_outstanding ?? 0} ${row.currency}`,
      'notification.body.arrearsSummary',
      JSON.stringify(vars),
      row.due_date
    )
  }
}
