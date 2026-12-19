/** Shared domain shapes for the Ledger screen and its extracted column/filter modules. */

export interface Property {
  id: number
  code: string
  name: string
  currency: string
}

export interface LedgerRow {
  id: number
  entry_date: string
  entry_type: 'income' | 'expense' | 'income_void' | 'expense_void' | 'manual_adjustment'
  reference_type: string | null
  reference_id: number | null
  description: string
  debit: number
  credit: number
  currency: string
  running_balance: number
  /** Frozen reporting-currency snapshot (NULL when no rate existed at write time). */
  base_amount: number | null
  reporting_currency: string | null
  exchange_rate: number | null
}

export interface LedgerSummary {
  total_debit: number
  total_credit: number
  net_balance: number
  row_count: number
}
