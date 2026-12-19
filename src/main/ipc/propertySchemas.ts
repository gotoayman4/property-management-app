import { z } from 'zod'

/** Validation schemas for property, settings, and country IPC handlers. */

// Define validation schemas for property creation/update
export const propertyCreateSchema = z.object({
  code: z
    .string()
    .min(2)
    .max(20)
    .regex(/^[a-zA-Z0-9-]+$/),
  name: z.string().min(3).max(100),
  type: z.enum(['apartment', 'shop']),
  country: z.string().length(2),
  currency: z.string().min(3).max(3),
  address: z.string().optional().nullable(),
  area_sqm: z.number().positive().optional().nullable(),
  status: z.enum(['vacant', 'rented', 'maintenance']).default('vacant'),
  monthly_rent_default: z.number().nonnegative().default(0.0),
  notes: z.string().optional().nullable()
})

export const propertyUpdateSchema = propertyCreateSchema.extend({
  id: z.number().int().positive()
})

export const settingsUpdateSchema = z.object({
  app_language: z.enum(['ar', 'en']).optional(),
  theme: z.enum(['light', 'dark']).optional(),
  font_size: z.enum(['small', 'medium', 'large']).optional(),
  reporting_currency: z.string().min(3).max(3).optional(),
  default_payment_method: z.enum(['cash', 'bank_transfer', 'cheque', 'other']).optional(),
  backup_path: z.string().optional(),
  date_format: z.string().optional(),
  reminder_days_before_due: z.number().int().min(0).max(90).optional(),
  reminder_days_before_contract_end: z.number().int().min(0).max(365).optional(),
  reminder_days_before_document_expiry: z.number().int().min(0).max(365).optional(),
  reminder_days_before_recurring_expense: z.number().int().min(0).max(30).optional(),
  require_auth: z.number().int().min(0).max(1).optional(),
  default_country: z.string().length(2).nullable().optional(),
  max_backup_count: z.number().int().min(1).max(100).optional(),
  receipt_prefix: z.string().min(1).max(20).optional(),
  receipt_starting_sequence: z.number().int().min(1).max(999999).optional(),
  backup_enabled: z.number().int().min(0).max(1).optional(),
  backup_frequency: z.enum(['daily', 'weekly']).optional(),
  backup_time: z
    .string()
    .regex(/^\d{2}:\d{2}$/)
    .optional(),
  full_backup_enabled: z.number().int().min(0).max(1).optional(),
  full_backup_frequency: z.enum(['monthly', 'weekly']).optional(),
  full_backup_time: z
    .string()
    .regex(/^\d{2}:\d{2}$/)
    .optional(),
  company_name: z.string().max(200).nullable().optional(),
  company_logo: z.string().nullable().optional(),
  company_signature: z.string().max(500_000).nullable().optional(),
  company_signer_name: z.string().max(120).nullable().optional(),
  company_address: z.string().max(500).nullable().optional(),
  company_phone: z.string().max(50).nullable().optional(),
  company_email: z.string().max(200).nullable().optional(),
  dashboard_hidden_widgets: z.string().optional(),
  auto_update_check: z.number().int().min(0).max(1).optional(),
  auto_update_download: z.number().int().min(0).max(1).optional()
})

export const countryCreateSchema = z.object({
  code: z.string().length(2).toUpperCase(),
  name: z.string().min(1).max(100),
  default_currency: z.string().length(3).toUpperCase()
})

export const countryUpdateSchema = z.object({
  id: z.number().int().positive(),
  name: z.string().min(1).max(100).optional(),
  default_currency: z.string().length(3).toUpperCase().optional()
})
