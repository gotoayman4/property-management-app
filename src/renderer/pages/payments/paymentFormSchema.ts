import { z } from 'zod'

/** Payment form validation schema and shared domain shapes. */

export const paymentSchema = z.object({
  property_id: z.number().int().positive('propertyRequired'),
  contract_id: z.number().int().positive().optional().nullable(),
  tenant_id: z.number().int().positive().optional().nullable(),
  payment_type: z.enum(['rent', 'deposit', 'other_income']),
  payment_date: z.string().min(1, 'dateRequired'),
  amount: z.number().positive('amountRequired'),
  currency: z.string().min(3).max(3),
  payment_method: z.enum(['cash', 'bank_transfer', 'cheque', 'other']).default('cash'),
  is_partial: z.boolean().default(false),
  related_period_month: z
    .string()
    // Single YYYY-MM or comma-separated list e.g. "2026-01,2026-02"
    .regex(/^\d{4}-\d{2}(,\d{4}-\d{2})*$/, 'dateRequired')
    .optional()
    .nullable(),
  notes: z.string().optional().nullable()
})

// Form values hold the raw user input (the schema's INPUT shape) — fields with `.default()`
// are optional here. `onSubmit` receives the OUTPUT shape after Zod applies defaults.
export type PaymentFormValues = z.input<typeof paymentSchema>
export type PaymentFormOutput = z.output<typeof paymentSchema>

export interface Property {
  id: number
  code: string
  name: string
  currency: string
  status: string
}
export interface Contract {
  id: number
  contract_number: string
  property_id: number
  tenant_id: number | null
  tenant_fullname: string
  status: string
}
