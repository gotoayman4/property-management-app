/** Shared report types, filter shapes, and query helpers for report builders. */

export type ReportType =
  | 'income'
  | 'expense'
  | 'profit_loss'
  | 'vacancy'
  | 'rent_roll'
  | 'tenant_statement'
  | 'property_statement'
  | 'deposit'
  | 'tax_summary'
  | 'overdue'
  | 'ledger'
  | 'property_profitability'
  | 'tenant_payment_history'
  | 'outstanding_balances'
  | 'contract_expiry'
  | 'recurring_schedule'
  | 'document_expiry'
  | 'dues_schedule'

export interface ReportFilters {
  from_date?: string
  to_date?: string
  property_id?: number
  tenant_id?: number
  ledger_property_id?: number
  payment_method?: string
  category_id?: number
  language?: 'ar' | 'en'
}

export class ReportError extends Error {
  constructor(public code: string) {
    super(code)
    this.name = 'ReportError'
  }
}

export function langOf(filters: ReportFilters): 'ar' | 'en' {
  return filters.language === 'en' ? 'en' : 'ar'
}

export function dateRangeClause(
  dateColumn: string,
  filters: ReportFilters,
  params: Record<string, unknown>
): string {
  const clauses: string[] = []
  if (filters.from_date) {
    clauses.push(`${dateColumn} >= @from_date`)
    params.from_date = filters.from_date
  }
  if (filters.to_date) {
    clauses.push(`${dateColumn} <= @to_date`)
    params.to_date = filters.to_date
  }
  return clauses.length > 0 ? clauses.join(' AND ') : '1=1'
}
