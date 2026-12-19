import { type Database } from 'better-sqlite3'
import { toLocalISODate } from '../utils/dateUtils'
import type { NotificationInserter, NotificationSettings } from './notificationEvaluatorShared'
import { resolveLanguage, resolveTemplateMessage } from './notificationMessage'

/** Contract expiry, escalation, document expiry, and recurring expense notifications. */
export function evaluateLifecycleNotifications(
  targetDb: Database,
  today: string,
  settings: NotificationSettings,
  insert: NotificationInserter,
  appLanguage: string,
  templateMap: Map<string, string>
): void {
  // 3. Contract Expiring
  const contractExpDays = settings.reminder_days_before_contract_end || 30
  const contractExpThreshold = new Date()
  contractExpThreshold.setDate(contractExpThreshold.getDate() + contractExpDays)
  const contractExpStr = toLocalISODate(contractExpThreshold)

  const expiringContracts = targetDb
    .prepare(
      `SELECT c.id, c.end_date, c.auto_renew, c.has_variable_escalation,
                p.name as property_name, t.fullname as tenant_name, t.preferred_language as tenant_lang
         FROM contracts c
         JOIN properties p ON c.property_id = p.id
         JOIN tenants t ON c.tenant_id = t.id
         WHERE c.status = 'active' AND c.end_date <= ? AND c.end_date >= ? AND c.is_archived = 0`
    )
    .all(contractExpStr, today) as Array<{
    id: number
    end_date: string
    auto_renew: number
    has_variable_escalation: number
    property_name: string
    tenant_name: string
    tenant_lang: string | null
  }>

  for (const contract of expiringContracts) {
    const vars: Record<string, string> = {
      tenant_name: contract.tenant_name,
      property_name: contract.property_name,
      due_date: contract.end_date
    }
    const lang = resolveLanguage(contract.tenant_lang, appLanguage)
    // Contracts armed for auto-renewal get a reassuring "will auto-renew" variant instead of
    // the plain expiry warning (only flat-mode contracts can be armed — see AUTO_RENEW_REQUIRES_FLAT).
    const willAutoRenew = contract.auto_renew === 1 && contract.has_variable_escalation === 0
    if (willAutoRenew) {
      const message = resolveTemplateMessage('auto_renew_upcoming', lang, vars, templateMap)
      insert.run(
        'auto_renew_upcoming',
        'contract',
        contract.id,
        'auto_renew_upcoming_title',
        message ?? `Lease for "${contract.property_name}" will auto-renew on ${contract.end_date}`,
        'notification.body.autoRenewUpcoming',
        JSON.stringify(vars),
        contract.end_date
      )
    } else {
      const message = resolveTemplateMessage('contract_expiring', lang, vars, templateMap)
      insert.run(
        'contract_expiry',
        'contract',
        contract.id,
        'contract_expiring_title',
        message ?? `Lease contract for "${contract.property_name}" expires on ${contract.end_date}`,
        'notification.body.contractExpiring',
        JSON.stringify(vars),
        contract.end_date
      )
    }
  }

  // 4. Escalation Upcoming
  const escalationThreshold = new Date()
  escalationThreshold.setDate(escalationThreshold.getDate() + 14)
  const escalationThresholdStr = toLocalISODate(escalationThreshold)

  const upcomingEscalations = targetDb
    .prepare(
      `SELECT s.id, s.contract_id, s.effective_start_date AS effective_date, s.rent_amount AS new_rent_amount,
                p.name as property_name, t.fullname as tenant_name, t.preferred_language as tenant_lang
         FROM rent_escalation_schedule s
         JOIN contracts c ON s.contract_id = c.id
         JOIN properties p ON c.property_id = p.id
         JOIN tenants t ON c.tenant_id = t.id
         WHERE s.effective_start_date <= ? AND s.effective_start_date >= ? AND c.is_archived = 0 AND c.status = 'active'`
    )
    .all(escalationThresholdStr, today) as Array<{
    id: number
    contract_id: number
    effective_date: string
    new_rent_amount: number
    property_name: string
    tenant_name: string
    tenant_lang: string | null
  }>

  for (const esc of upcomingEscalations) {
    const vars: Record<string, string> = {
      tenant_name: esc.tenant_name,
      property_name: esc.property_name,
      due_date: esc.effective_date
    }
    const lang = resolveLanguage(esc.tenant_lang, appLanguage)
    const message = resolveTemplateMessage('escalation_upcoming', lang, vars, templateMap)
    insert.run(
      'escalation_upcoming',
      'contract',
      esc.contract_id,
      'escalation_upcoming_title',
      message ?? `Rent escalation for "${esc.property_name}" takes effect on ${esc.effective_date}`,
      'notification.body.escalationUpcoming',
      JSON.stringify(vars),
      esc.effective_date
    )
  }

  // 5. Document Expiring
  const docDays = settings.reminder_days_before_document_expiry || 30
  const docThreshold = new Date()
  docThreshold.setDate(docThreshold.getDate() + docDays)
  const docThresholdStr = toLocalISODate(docThreshold)

  const expiringDocuments = targetDb
    .prepare(
      `SELECT id, file_name AS name, COALESCE(document_type, mime_type) AS type, expiry_date
         FROM documents
         WHERE expiry_date IS NOT NULL AND expiry_date <= ? AND expiry_date >= ?`
    )
    .all(docThresholdStr, today) as Array<{
    id: number
    name: string
    type: string
    expiry_date: string
  }>

  for (const docItem of expiringDocuments) {
    const vars: Record<string, string> = {
      document_name: docItem.name,
      document_type: docItem.type,
      expiry_date: docItem.expiry_date
    }
    const message = resolveTemplateMessage('document_expiring', appLanguage, vars, templateMap)
    // CAVEAT: the notifications CHECK (migration 033) only allows 'document_expiry' — the
    //         'document_expiring' spelling is the TEMPLATE trigger enum. Inserting the template
    //         spelling here violated the CHECK and rolled back the whole evaluation.
    insert.run(
      'document_expiry',
      'document',
      docItem.id,
      'document_expiring_title',
      message ?? `Document "${docItem.name}" expires on ${docItem.expiry_date}`,
      'notification.body.documentExpiring',
      JSON.stringify(vars),
      docItem.expiry_date
    )
  }

  // 6. Recurring Expense Due
  const recDays = settings.reminder_days_before_recurring_expense || 3
  const recThreshold = new Date()
  recThreshold.setDate(recThreshold.getDate() + recDays)
  const recThresholdStr = toLocalISODate(recThreshold)

  const activeTemplates = targetDb
    .prepare(
      `SELECT id, name, amount, currency, day_of_month, frequency, next_due_date
         FROM recurring_expense_templates
         WHERE is_active = 1 AND next_due_date IS NOT NULL AND next_due_date <= ? AND next_due_date >= ?`
    )
    .all(recThresholdStr, today) as Array<{
    id: number
    name: string
    amount: number
    currency: string
    day_of_month: number
    frequency: string
    next_due_date: string | null
  }>

  for (const template of activeTemplates) {
    if (!template.next_due_date) continue
    const vars: Record<string, string> = {
      due_date: template.next_due_date,
      property_name: template.name,
      amount: `${template.amount} ${template.currency}`,
      expense_category: template.name
    }
    const message = resolveTemplateMessage('recurring_expense_due', appLanguage, vars, templateMap)
    insert.run(
      'recurring_expense_due',
      'recurring_expense',
      template.id,
      'recurring_expense_due_title',
      message ?? `Recurring expense "${template.name}" due on ${template.next_due_date}`,
      'notification.body.recurringExpenseDue',
      JSON.stringify(vars),
      template.next_due_date
    )
  }
}
