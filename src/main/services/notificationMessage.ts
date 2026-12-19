import { db } from '../db/database'
import { type TriggerType } from './notificationTemplates'

export function resolveTemplateMessage(
  triggerType: TriggerType,
  language: string,
  vars: Record<string, string>,
  templateMap?: Map<string, string>
): string | null {
  let body: string | undefined
  if (templateMap) {
    body = templateMap.get(`${triggerType}:${language}`)
  } else {
    const template = db
      .prepare(
        `SELECT message_body FROM notification_templates
         WHERE trigger_type = ? AND language = ?
         LIMIT 1`
      )
      .get(triggerType, language) as { message_body: string } | undefined
    body = template?.message_body
  }

  if (!body) return null

  for (const [key, value] of Object.entries(vars)) {
    body = body.replace(new RegExp(`\\{${key}\\}`, 'g'), value)
  }
  return body
}

export function resolveLanguage(
  tenantPrefLang: string | null | undefined,
  appLanguage: string
): string {
  if (tenantPrefLang) return tenantPrefLang
  return appLanguage || 'en'
}
