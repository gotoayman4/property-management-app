import { z } from 'zod'

/** Schema and shared domain shapes for the recurring expense template form. */

export const templateSchema = z.object({
  name: z.string().min(2, 'nameRequired').max(150),
  property_id: z.number().int().positive().optional().nullable(),
  category_id: z.number().int().positive('categoryRequired'),
  vendor_name: z.string().optional().nullable(),
  amount: z.number().positive('amountRequired'),
  currency: z.string().min(3).max(3),
  frequency: z.enum(['daily', 'weekly', 'monthly', 'quarterly', 'semi_annual', 'annual']),
  day_of_month: z.number().int().min(1).max(28),
  start_date: z.string().min(1, 'startDateRequired'),
  end_date: z.string().optional().nullable(),
  notes: z.string().optional().nullable()
})

export type TemplateFormValues = z.infer<typeof templateSchema>

export interface Property {
  id: number
  code: string
  name: string
  currency: string
}
export interface Category {
  id: number
  name_key: string
  is_default: number
}

/** FR-REC-02: daily and weekly are first-class frequencies. */
export const FREQUENCY_OPTIONS: Array<{ value: string; labelKey: string }> = [
  { value: 'daily', labelKey: 'recurringExpense.frequencyDaily' },
  { value: 'weekly', labelKey: 'recurringExpense.frequencyWeekly' },
  { value: 'monthly', labelKey: 'contract.monthly' },
  { value: 'quarterly', labelKey: 'contract.quarterly' },
  { value: 'semi_annual', labelKey: 'contract.semiAnnual' },
  { value: 'annual', labelKey: 'contract.annual' }
]
