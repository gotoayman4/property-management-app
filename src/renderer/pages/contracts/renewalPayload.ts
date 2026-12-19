import type { IncreaseMode } from './contractFormSchema'
import type { RenewalFormOutput } from './contractRenewalSchema'
import type { EscalationRow } from './EscalationScheduleEditor'

export interface RenewalPayload {
  contract_id: number
  new_start_date: string
  new_end_date: string
  rent_amount: number
  security_deposit: number
  has_variable_escalation: number
  contract_term_years: number
  annual_increase_percent: number | null
  payment_frequency: RenewalFormOutput['payment_frequency']
  payment_method: string | null
  auto_renew: number
  auto_renew_increase_percent: number | null
  schedule:
    | Array<{
        year_number: number
        effective_start_date: string
        rent_amount: number
        increase_percent_applied: number
        notes: string | undefined
      }>
    | undefined
  notes: string | null
}

interface BuildRenewalPayloadInput {
  contractId: number
  data: RenewalFormOutput
  increaseMode: IncreaseMode
  schedule: EscalationRow[]
  oneTimeDescription: string | null
}

/** Build the IPC renewal payload from submitted form values and escalation state. */
export function buildRenewalPayload({
  contractId,
  data,
  increaseMode,
  schedule,
  oneTimeDescription
}: BuildRenewalPayloadInput): RenewalPayload {
  // Append the one-time adjustment description (if any) to the renewal notes.
  const combinedNotes = [data.notes?.trim() || '', oneTimeDescription || '']
    .filter(Boolean)
    .join(' — ')
  const payload = {
    contract_id: contractId,
    new_start_date: data.new_start_date,
    new_end_date: data.new_end_date,
    rent_amount: data.rent_amount,
    security_deposit: data.security_deposit,
    has_variable_escalation: increaseMode === 'variable' ? 1 : 0,
    contract_term_years: increaseMode === 'variable' ? Math.max(schedule.length, 1) : 1,
    annual_increase_percent:
      increaseMode === 'flat' ? (data.annual_increase_percent ?? null) : null,
    payment_frequency: data.payment_frequency,
    payment_method: data.payment_method ?? null,
    // Auto-renew is flat-mode only; force it off when renewing into variable mode.
    auto_renew: increaseMode === 'variable' ? 0 : data.auto_renew,
    auto_renew_increase_percent:
      increaseMode === 'variable' ? null : (data.auto_renew_increase_percent ?? null),
    schedule:
      increaseMode === 'variable'
        ? schedule.map((r) => ({
            year_number: r.year_number,
            effective_start_date: r.effective_start_date,
            rent_amount: r.rent_amount,
            increase_percent_applied: r.increase_percent_applied,
            notes: r.notes
          }))
        : undefined,
    notes: combinedNotes || null
  }

  return payload
}
