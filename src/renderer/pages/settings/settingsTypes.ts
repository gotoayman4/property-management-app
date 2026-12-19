/** Settings page data shape and supported currency list. */

export interface SettingsData {
  app_language: string
  theme: string
  font_size: string
  reporting_currency: string
  default_payment_method: string
  backup_path: string | null
  date_format: string
  reminder_days_before_due: number
  reminder_days_before_contract_end: number
  reminder_days_before_document_expiry: number
  reminder_days_before_recurring_expense: number
  require_auth: number
  default_country: string | null
  max_backup_count: number
  receipt_prefix: string
  receipt_starting_sequence: number
  company_name?: string | null
  company_logo?: string | null
  auto_update_check?: number
  auto_update_download?: number
}

export const CURRENCIES = ['JOD', 'TRY', 'QAR', 'USD', 'EUR', 'SAR']
