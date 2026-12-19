/** Shared settings and statement contracts for notification evaluator modules. */

export interface NotificationSettings {
  app_language: string
  reminder_days_before_due: number
  reminder_days_before_contract_end: number
  reminder_days_before_document_expiry: number
  reminder_days_before_recurring_expense: number
}

export interface NotificationInserter {
  run(...params: unknown[]): unknown
}
