import { z } from 'zod'

/** Tenant form validation schema and shared domain shapes. */

export const tenantFormSchema = z.object({
  code: z
    .string()
    .min(2, 'codeRequired')
    .max(20)
    .regex(/^[a-zA-Z0-9-]+$/, 'codeInvalid'),
  fullname: z.string().min(3, 'fullnameRequired').max(100),
  national_id: z.string().optional().nullable(),
  country_code: z.string().optional().nullable(),
  phone: z.string().min(5, 'phoneRequired').max(20),
  email: z.string().email('emailInvalid').optional().nullable().or(z.literal('')),
  type: z.enum(['individual', 'company']).default('individual'),
  company_reg_no: z.string().optional().nullable(),
  representative_name: z.string().optional().nullable(),
  preferred_language: z.enum(['ar', 'tr', 'en']).default('ar'),
  emergency_contact_name: z.string().optional().nullable(),
  emergency_contact_phone: z.string().optional().nullable(),
  address: z.string().optional().nullable(),
  notes: z.string().optional().nullable(),
  is_active: z.number().int().min(0).max(1).default(1)
})

// Form values hold raw user input (schema INPUT shape); `onSubmit` receives the OUTPUT shape.
export type TenantFormValues = z.input<typeof tenantFormSchema>
export type TenantFormOutput = z.output<typeof tenantFormSchema>

export interface Tenant {
  id: number
  code: string
  fullname: string
  national_id?: string
  country_code?: string
  phone: string
  email?: string
  type: 'individual' | 'company'
  company_reg_no?: string
  representative_name?: string
  preferred_language?: string
  emergency_contact_name?: string
  emergency_contact_phone?: string
  address?: string
  notes?: string
  is_active: number
}
