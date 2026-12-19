/** Shared configuration, types, and preview helper for the notification template editor. */

export type TriggerType =
  | 'rent_due'
  | 'overdue'
  | 'contract_expiring'
  | 'escalation_upcoming'
  | 'recurring_expense_due'
  | 'document_expiring'
  | 'backup_failed'

export type TemplateLanguage = 'ar' | 'tr' | 'en'

export interface TemplateRow {
  id: number
  name: string
  trigger_type: TriggerType
  language: TemplateLanguage
  message_body: string
}

export const TRIGGER_TYPES: TriggerType[] = [
  'rent_due',
  'overdue',
  'contract_expiring',
  'escalation_upcoming',
  'recurring_expense_due',
  'document_expiring',
  'backup_failed'
]

export const LANGUAGES: TemplateLanguage[] = ['ar', 'en', 'tr']

/** Sample data for live preview — realistic placeholder values per trigger type. */
export const SAMPLE_DATA: Record<TriggerType, Record<string, string>> = {
  rent_due: {
    tenant_name: 'أحمد محمد',
    amount: '500 JOD',
    due_date: '2026-08-01',
    property_name: 'محل تجاري - العبدلي'
  },
  overdue: {
    tenant_name: 'سارة العلي',
    amount: '1,200 TRY',
    due_date: '2026-07-01',
    property_name: 'شقة سكنية - شارع الملك حسين'
  },
  contract_expiring: {
    tenant_name: 'علي حسن',
    due_date: '2026-12-31',
    property_name: 'محل تجاري - صويلح'
  },
  escalation_upcoming: {
    tenant_name: 'فاطمة الزهراء',
    due_date: '2027-01-01',
    property_name: 'شقة سكنية - الدوار الثاني'
  },
  recurring_expense_due: {
    property_name: 'تنظيف شهري - العمارة',
    due_date: '2026-08-05',
    amount: '150 JOD'
  },
  document_expiring: {
    document_type: 'عقد التأمين',
    due_date: '2026-09-15',
    property_name: 'محل تجاري - جبل الحسين'
  },
  backup_failed: {
    due_date: '2026-07-20'
  }
}

/** Placeholders available per trigger type. */
export const AVAILABLE_VARS: Record<TriggerType, string[]> = {
  rent_due: ['tenant_name', 'amount', 'due_date', 'property_name'],
  overdue: ['tenant_name', 'amount', 'due_date', 'property_name'],
  contract_expiring: ['tenant_name', 'due_date', 'property_name'],
  escalation_upcoming: ['tenant_name', 'due_date', 'property_name'],
  recurring_expense_due: ['property_name', 'due_date', 'amount'],
  document_expiring: ['document_type', 'due_date', 'property_name'],
  backup_failed: ['due_date']
}

/** Render a preview string by replacing {var} placeholders with sample values. */
export function renderPreview(template: string, vars: Record<string, string>): string {
  let result = template
  for (const [key, value] of Object.entries(vars)) {
    result = result.replace(new RegExp(`\\{${key}\\}`, 'g'), value)
  }
  return result
}
