/** Extended report builders — contract expiry, recurring schedule, document expiry, dues schedule. */
import { Database } from 'better-sqlite3'
import { toLocalISODate } from '../utils/dateUtils'
import {
  type ReportData,
  type ReportColumn,
  groupByCurrency,
  REPORT_ROW_LIMIT,
  resolveLocaleKey,
  tryResolveLocaleKey
} from './exportService/exportUtils'
import { type ReportFilters, dateRangeClause, langOf } from './reportQueries'

/* -------------------------------------------------------------------------- */
/* Report 9 — Contract Expiration & Escalation (FR-REP-09, SRS §14.8)        */
/* -------------------------------------------------------------------------- */

const CONTRACT_EXPIRY_COLUMNS: ReportColumn[] = [
  { key: 'property_name', headerKey: 'reports.col.property', type: 'text' },
  { key: 'tenant_name', headerKey: 'reports.col.tenant', type: 'text' },
  { key: 'end_date', headerKey: 'reports.col.contractEnd', type: 'date' },
  { key: 'days_remaining', headerKey: 'reports.col.daysRemaining', type: 'number' },
  { key: 'current_rent', headerKey: 'reports.col.currentRent', type: 'currency' },
  { key: 'currency', headerKey: 'reports.col.currency', type: 'text' },
  { key: 'next_change', headerKey: 'reports.col.nextChange', type: 'text' }
]

export function buildContractExpiryReport(db: Database, filters: ReportFilters): ReportData {
  const params: Record<string, unknown> = {}
  const today = toLocalISODate(new Date())
  params.today = today
  const propertyFilter = filters.property_id ? 'AND pr.id = @property_id' : ''
  if (filters.property_id) params.property_id = filters.property_id
  const lang = langOf(filters)

  const rows = db
    .prepare(
      `SELECT c.id, pr.name AS property_name, t.fullname AS tenant_name,
              c.end_date, c.rent_amount AS current_rent, pr.currency,
              CAST(julianday(c.end_date) - julianday(@today) AS INTEGER) AS days_remaining,
              CASE WHEN res.id IS NOT NULL THEN res.year_number ELSE NULL END AS escalation_year,
              CASE WHEN res.id IS NOT NULL THEN res.rent_amount ELSE NULL END AS escalation_rent,
              CASE WHEN res.id IS NOT NULL THEN res.effective_start_date ELSE NULL END AS escalation_date,
              c.annual_increase_percent,
              CASE WHEN res.id IS NOT NULL THEN 1 ELSE 0 END AS has_escalation
         FROM contracts c
         JOIN properties pr ON c.property_id = pr.id
         JOIN tenants t ON c.tenant_id = t.id
         LEFT JOIN rent_escalation_schedule res
           ON res.contract_id = c.id
           AND res.effective_start_date > @today
         WHERE c.status = 'active'
           ${propertyFilter}
         ORDER BY days_remaining ASC
         LIMIT ${REPORT_ROW_LIMIT + 1}`
    )
    .all(params) as Record<string, unknown>[]

  for (const row of rows) {
    if (row.has_escalation) {
      row['next_change'] = resolveLocaleKey('reports.yearRow', lang, {
        year: Number(row.escalation_year),
        amount: Number(row.escalation_rent),
        currency: String(row.currency),
        date: String(row.escalation_date)
      })
    } else {
      row['next_change'] = resolveLocaleKey('reports.percentIncrease', lang, {
        percent: Number(row.annual_increase_percent)
      })
    }
  }

  const groups = groupByCurrency(rows, 'currency', ['current_rent'])
  return { titleKey: 'reports.type.contract_expiry', columns: CONTRACT_EXPIRY_COLUMNS, groups }
}

/* -------------------------------------------------------------------------- */
/* Report 10 — Recurring Expenses Schedule (FR-REP-12, SRS §14.10)           */
/* -------------------------------------------------------------------------- */

const RECURRING_SCHEDULE_COLUMNS: ReportColumn[] = [
  { key: 'template_name', headerKey: 'reports.col.templateName', type: 'text' },
  { key: 'property_name', headerKey: 'reports.col.property', type: 'text' },
  { key: 'category_key', headerKey: 'reports.col.category', type: 'text' },
  { key: 'vendor_name', headerKey: 'reports.col.vendor', type: 'text' },
  { key: 'amount', headerKey: 'reports.col.amount', type: 'currency', sumInTotals: true },
  { key: 'currency', headerKey: 'reports.col.currency', type: 'text' },
  { key: 'frequency', headerKey: 'reports.col.frequency', type: 'text' },
  { key: 'next_due_date', headerKey: 'reports.col.nextDueDate', type: 'date' },
  { key: 'is_active', headerKey: 'reports.col.status', type: 'text' }
]

export function buildRecurringScheduleReport(db: Database, filters: ReportFilters): ReportData {
  const params: Record<string, unknown> = {}
  const propertyFilter = filters.property_id ? 'AND rt.property_id = @property_id' : ''
  if (filters.property_id) params.property_id = filters.property_id
  const lang = langOf(filters)

  const rows = db
    .prepare(
      `SELECT rt.name AS template_name, pr.name AS property_name,
              ec.name_key AS category_key, rt.vendor_name,
              rt.amount, rt.currency, rt.frequency, rt.next_due_date,
              CASE WHEN rt.is_active = 1 THEN 'active'
                   WHEN rt.end_date IS NOT NULL AND rt.end_date < date('now') THEN 'ended'
                   ELSE 'paused'
              END AS status_code
         FROM recurring_expense_templates rt
         LEFT JOIN properties pr ON rt.property_id = pr.id
         LEFT JOIN expense_categories ec ON rt.category_id = ec.id
         WHERE 1=1
           ${propertyFilter}
         ORDER BY rt.next_due_date ASC NULLS LAST
         LIMIT ${REPORT_ROW_LIMIT + 1}`
    )
    .all(params) as Record<string, unknown>[]

  const statusMap: Record<string, string> = {
    active: resolveLocaleKey('reports.statusActive', lang),
    ended: resolveLocaleKey('reports.statusEnded', lang),
    paused: resolveLocaleKey('reports.statusPaused', lang)
  }
  for (const row of rows) {
    row['is_active'] = statusMap[String(row.status_code)] ?? String(row.status_code)
    row['category_key'] = tryResolveLocaleKey(String(row.category_key), lang)
    row['frequency'] = resolveLocaleKey(`reports.frequency.${row.frequency}`, lang)
  }

  const groups = groupByCurrency(rows, 'currency', ['amount'])
  return {
    titleKey: 'reports.type.recurring_schedule',
    columns: RECURRING_SCHEDULE_COLUMNS,
    groups
  }
}

/* -------------------------------------------------------------------------- */
/* Report 11 — Document Expiry (FR-REP-13, SRS §14.11)                       */
/* -------------------------------------------------------------------------- */

const DOCUMENT_EXPIRY_COLUMNS: ReportColumn[] = [
  { key: 'property_name', headerKey: 'reports.col.property', type: 'text' },
  { key: 'document_type', headerKey: 'reports.col.documentType', type: 'text' },
  { key: 'description', headerKey: 'reports.col.description', type: 'text' },
  { key: 'issue_date', headerKey: 'reports.col.issueDate', type: 'date' },
  { key: 'expiry_date', headerKey: 'reports.col.expiryDate', type: 'date' },
  { key: 'days_until_expiry', headerKey: 'reports.col.daysRemaining', type: 'number' },
  { key: 'status_label', headerKey: 'reports.col.status', type: 'text' }
]

export function buildDocumentExpiryReport(db: Database, filters: ReportFilters): ReportData {
  const params: Record<string, unknown> = {}
  const today = toLocalISODate(new Date())
  params.today = today
  const propertyFilter = filters.property_id ? 'AND pr.id = @property_id' : ''
  if (filters.property_id) params.property_id = filters.property_id
  const lang = langOf(filters)

  const rows = db
    .prepare(
      `SELECT pr.name AS property_name,
              COALESCE(d.document_type, 'other') AS document_type,
              COALESCE(d.description, d.file_name) AS description,
              d.issue_date, d.expiry_date,
              CAST(julianday(d.expiry_date) - julianday(@today) AS INTEGER) AS days_until_expiry,
              CASE
                WHEN julianday(d.expiry_date) - julianday(@today) < 0 THEN 'expired'
                WHEN julianday(d.expiry_date) - julianday(@today) <= 30 THEN 'expiring_soon'
                ELSE 'valid'
              END AS status_code
         FROM documents d
         JOIN properties pr ON d.entity_type = 'property' AND d.entity_id = pr.id
         WHERE d.is_archived = 0 AND d.expiry_date IS NOT NULL
           ${propertyFilter}
         ORDER BY d.expiry_date ASC
         LIMIT ${REPORT_ROW_LIMIT + 1}`
    )
    .all(params) as Record<string, unknown>[]

  const statusMap: Record<string, string> = {
    expired: resolveLocaleKey('reports.statusExpired', lang),
    expiring_soon: resolveLocaleKey('reports.statusExpiringSoon', lang),
    valid: resolveLocaleKey('reports.statusValid', lang)
  }
  for (const row of rows) {
    row['status_label'] = statusMap[String(row.status_code)] ?? String(row.status_code)
  }

  return {
    titleKey: 'reports.type.document_expiry',
    columns: DOCUMENT_EXPIRY_COLUMNS,
    groups: [{ currency: '—', rows, totals: {} }]
  }
}

/* -------------------------------------------------------------------------- */
/* Report 12 — Dues Schedule (rent_dues per-period ledger)                    */
/* -------------------------------------------------------------------------- */

const DUES_SCHEDULE_COLUMNS: ReportColumn[] = [
  { key: 'period', headerKey: 'reports.col.period', type: 'text' },
  { key: 'due_date', headerKey: 'reports.col.dueDate', type: 'date' },
  { key: 'amount_due', headerKey: 'reports.col.amountDue', type: 'currency', sumInTotals: true },
  { key: 'amount_paid', headerKey: 'reports.col.amountPaid', type: 'currency', sumInTotals: true },
  { key: 'outstanding', headerKey: 'reports.col.outstanding', type: 'currency', sumInTotals: true },
  { key: 'status', headerKey: 'reports.col.status', type: 'text' }
]

export function buildDuesScheduleReport(db: Database, filters: ReportFilters): ReportData {
  const params: Record<string, unknown> = {}
  // Only periods due today or already overdue are reported — future/upcoming dues are
  // excluded to match the Dues page (simplified view for ordinary users).
  params.today = toLocalISODate(new Date())
  const dueCond = dateRangeClause('d.due_date', filters, params)
  const propertyFilter = filters.property_id ? 'AND d.property_id = @property_id' : ''
  const tenantFilter = filters.tenant_id ? 'AND d.tenant_id = @tenant_id' : ''
  if (filters.property_id) params.property_id = filters.property_id
  if (filters.tenant_id) params.tenant_id = filters.tenant_id
  const lang = langOf(filters)

  const rows = db
    .prepare(
      `SELECT pr.currency, d.period_key AS period, d.due_date,
              d.amount_due, d.amount_paid,
              (d.amount_due - d.amount_paid) AS outstanding,
              d.status AS status_code
         FROM rent_dues d
         JOIN contracts c ON d.contract_id = c.id
         JOIN properties pr ON d.property_id = pr.id
         WHERE ${dueCond}
           AND d.due_date <= @today
           ${propertyFilter}
           ${tenantFilter}
         ORDER BY d.due_date ASC
         LIMIT ${REPORT_ROW_LIMIT + 1}`
    )
    .all(params) as Record<string, unknown>[]

  for (const row of rows) {
    row['status'] = resolveLocaleKey(`reports.duesStatus.${row.status_code}`, lang)
  }

  const groups = groupByCurrency(rows, 'currency', ['amount_due', 'amount_paid', 'outstanding'])
  return { titleKey: 'reports.type.dues_schedule', columns: DUES_SCHEDULE_COLUMNS, groups }
}
