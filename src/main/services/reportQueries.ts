/**
 * @file reportQueries — Core SQL report builders for income and expense reports.
 * INTENT: Encapsulates SQL data queries and formatting logic for the primary report types.
 */
import { Database } from 'better-sqlite3'
import { getReportingCurrency } from '../utils/currencyHelper'
import {
  type ReportData,
  type ReportColumn,
  groupByCurrency,
  buildConsolidatedGroup,
  REPORT_ROW_LIMIT,
  resolveLocaleKey,
  tryResolveLocaleKey
} from './exportService/exportUtils'
import { type ReportFilters, langOf, dateRangeClause } from './reportQueryTypes'

export {
  type ReportType,
  type ReportFilters,
  ReportError,
  langOf,
  dateRangeClause
} from './reportQueryTypes'
export {
  buildProfitLossReport,
  buildVacancyReport,
  buildLedgerReport
} from './reportQueriesAdvanced'

/* Income Report */
const INCOME_COLUMNS: ReportColumn[] = [
  { key: 'payment_date', headerKey: 'reports.col.date', type: 'date' },
  { key: 'receipt_number', headerKey: 'reports.col.receiptNo', type: 'text' },
  { key: 'property_name', headerKey: 'reports.col.property', type: 'text' },
  { key: 'currency', headerKey: 'reports.col.currency', type: 'text' },
  { key: 'tenant_name', headerKey: 'reports.col.tenant', type: 'text' },
  { key: 'payment_type', headerKey: 'reports.col.paymentType', type: 'text' },
  { key: 'payment_method', headerKey: 'reports.col.paymentMethod', type: 'text' },
  { key: 'amount', headerKey: 'reports.col.amount', type: 'currency', sumInTotals: true }
]

export function buildIncomeReport(db: Database, filters: ReportFilters): ReportData {
  const params: Record<string, unknown> = {}
  const conditions = [dateRangeClause('p.payment_date', filters, params), 'p.is_voided = 0']
  if (filters.property_id) {
    conditions.push('p.property_id = @property_id')
    params.property_id = filters.property_id
  }
  if (filters.tenant_id) {
    conditions.push('p.tenant_id = @tenant_id')
    params.tenant_id = filters.tenant_id
  }
  if (filters.payment_method) {
    conditions.push('p.payment_method = @payment_method')
    params.payment_method = filters.payment_method
  }
  const lang = langOf(filters)

  const rows = db
    .prepare(
      `SELECT p.payment_date, p.receipt_number, p.amount, p.currency, p.payment_type, p.payment_method,
              p.base_amount, p.reporting_currency,
              pr.name AS property_name, t.fullname AS tenant_name
         FROM payments p
         LEFT JOIN properties pr ON p.property_id = pr.id
         LEFT JOIN tenants t ON p.tenant_id = t.id
        WHERE ${conditions.join(' AND ')}
        ORDER BY p.payment_date DESC, p.id DESC
        LIMIT ${REPORT_ROW_LIMIT + 1}`
    )
    .all(params) as Record<string, unknown>[]

  const paymentTypeMap: Record<string, string> = {
    rent: resolveLocaleKey('payment.rent', lang),
    deposit: resolveLocaleKey('payment.deposit', lang),
    other_income: resolveLocaleKey('payment.otherIncome', lang)
  }
  const paymentMethodMap: Record<string, string> = {
    cash: resolveLocaleKey('payment.methodCash', lang),
    bank_transfer: resolveLocaleKey('payment.methodBank', lang),
    cheque: resolveLocaleKey('payment.methodCheque', lang),
    other: resolveLocaleKey('payment.methodOther', lang)
  }
  for (const row of rows) {
    row['payment_type'] = paymentTypeMap[String(row['payment_type'])] ?? String(row['payment_type'])
    row['payment_method'] =
      paymentMethodMap[String(row['payment_method'])] ?? String(row['payment_method'])
  }

  const groups = groupByCurrency(rows, 'currency', ['amount'])
  return {
    titleKey: 'reports.type.income',
    columns: INCOME_COLUMNS,
    groups,
    consolidatedGroup: buildConsolidatedGroup(rows, getReportingCurrency(db), 'amount')
  }
}

/* Expense Report */
const EXPENSE_COLUMNS: ReportColumn[] = [
  { key: 'expense_date', headerKey: 'reports.col.date', type: 'date' },
  { key: 'property_name', headerKey: 'reports.col.property', type: 'text' },
  { key: 'currency', headerKey: 'reports.col.currency', type: 'text' },
  { key: 'category_key', headerKey: 'reports.col.category', type: 'text' },
  { key: 'vendor_name', headerKey: 'reports.col.vendor', type: 'text' },
  { key: 'amount', headerKey: 'reports.col.amount', type: 'currency', sumInTotals: true }
]

export function buildExpenseReport(db: Database, filters: ReportFilters): ReportData {
  const params: Record<string, unknown> = {}
  const conditions = [dateRangeClause('e.expense_date', filters, params), 'e.is_voided = 0']
  if (filters.property_id) {
    conditions.push('e.property_id = @property_id')
    params.property_id = filters.property_id
  }
  if (filters.category_id) {
    conditions.push('e.category_id = @category_id')
    params.category_id = filters.category_id
  }
  const lang = langOf(filters)

  const rows = db
    .prepare(
      `SELECT e.expense_date, e.amount, e.currency, e.vendor_name,
              e.base_amount, e.reporting_currency,
              ec.name_key AS category_key,
              pr.name AS property_name
         FROM expenses e
         LEFT JOIN expense_categories ec ON e.category_id = ec.id
         LEFT JOIN properties pr ON e.property_id = pr.id
        WHERE ${conditions.join(' AND ')}
        ORDER BY e.expense_date DESC, e.id DESC
        LIMIT ${REPORT_ROW_LIMIT + 1}`
    )
    .all(params) as Record<string, unknown>[]

  for (const row of rows) {
    row['category_key'] = tryResolveLocaleKey(String(row['category_key']), lang)
  }

  const groups = groupByCurrency(rows, 'currency', ['amount'])
  return {
    titleKey: 'reports.type.expense',
    columns: EXPENSE_COLUMNS,
    groups,
    consolidatedGroup: buildConsolidatedGroup(rows, getReportingCurrency(db), 'amount')
  }
}
