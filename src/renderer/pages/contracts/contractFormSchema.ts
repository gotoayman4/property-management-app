import { z } from 'zod'

/**
 * Contract form schema + shared domain shapes.
 * Extracted from ContractForm so sibling components import types without a circular dependency.
 */

export const contractSchema = z
  .object({
    contract_number: z.string().min(2, 'numberRequired').max(50),
    property_id: z.number().int().positive('propertyRequired'),
    tenant_id: z.number().int().positive('tenantRequired'),
    start_date: z.string().min(1, 'startDateRequired'),
    end_date: z.string().min(1, 'endDateRequired'),
    rent_amount: z.number().positive('rentRequired'),
    currency: z.string().min(3).max(3),
    payment_frequency: z
      .enum(['monthly', 'quarterly', 'every_4_months', 'semi-annual', 'annual'])
      .default('monthly'),
    payment_due_day: z.number().int().min(1, 'dueDayInvalid').max(31, 'dueDayInvalid').default(1),
    security_deposit: z.number().nonnegative().default(0.0),
    status: z.enum(['draft', 'active', 'expired', 'renewing', 'cancelled']).default('draft'),
    annual_increase_percent: z.number().min(0).max(100).optional().nullable(),
    payment_method: z.string().optional().nullable(),
    auto_renew: z.number().int().min(0).max(1).default(0),
    auto_renew_increase_percent: z.number().min(0).max(100).optional().nullable(),
    notes: z.string().optional().nullable()
  })
  .refine((d) => new Date(d.end_date) > new Date(d.start_date), {
    message: 'endDateAfterStart',
    path: ['end_date']
  })

// Form values hold raw user input (schema INPUT shape); `onSubmit` receives the OUTPUT shape.
export type ContractFormValues = z.input<typeof contractSchema>
export type ContractFormOutput = z.output<typeof contractSchema>

export interface Property {
  id: number
  code: string
  name: string
  status: string
  monthly_rent_default: number
  currency: string
}
export interface Tenant {
  id: number
  code: string
  fullname: string
  is_active: number
}
export interface Contract {
  id: number
  contract_number: string
  property_id: number
  tenant_id: number
  start_date: string
  end_date: string
  rent_amount: number
  currency: string
  payment_frequency: 'monthly' | 'quarterly' | 'every_4_months' | 'semi-annual' | 'annual'
  payment_due_day?: number
  security_deposit: number
  status: 'draft' | 'active' | 'expired' | 'renewing' | 'cancelled'
  has_variable_escalation?: number
  annual_increase_percent?: number | null
  payment_method?: string | null
  auto_renew?: number
  auto_renew_increase_percent?: number | null
  notes?: string
}

export type IncreaseMode = 'flat' | 'variable'
