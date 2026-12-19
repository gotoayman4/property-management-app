import { z } from 'zod'

/** Contract renewal form validation schema and shared domain shapes. */

export const renewalSchema = z
  .object({
    new_start_date: z.string().min(1, 'startDateRequired'),
    new_end_date: z.string().min(1, 'endDateRequired'),
    rent_amount: z.number().positive('rentRequired'),
    security_deposit: z.number().nonnegative().default(0.0),
    annual_increase_percent: z.number().min(0).max(100).optional().nullable(),
    payment_frequency: z
      .enum(['monthly', 'quarterly', 'every_4_months', 'semi-annual', 'annual'])
      .default('monthly'),
    payment_method: z.string().optional().nullable(),
    auto_renew: z.number().int().min(0).max(1).default(0),
    auto_renew_increase_percent: z.number().min(0).max(100).optional().nullable(),
    notes: z.string().optional().nullable()
  })
  .refine((d) => new Date(d.new_end_date) > new Date(d.new_start_date), {
    message: 'renewalEndBeforeStart',
    path: ['new_end_date']
  })

export type RenewalFormValues = z.input<typeof renewalSchema>
export type RenewalFormOutput = z.output<typeof renewalSchema>

export interface RenewalSourceContract {
  id: number
  contract_number: string
  start_date: string
  end_date: string
  rent_amount: number
  currency: string
  security_deposit: number | null
  has_variable_escalation: number
  contract_term_years: number
  annual_increase_percent: number | null
  notes: string | null
  property_name: string
  tenant_fullname: string
}

export interface RenewalSourceScheduleRow {
  year_number: number
  effective_start_date: string
  rent_amount: number
  increase_percent_applied: number | null
  notes?: string | null
}
