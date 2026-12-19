import { zodResolver } from '@hookform/resolvers/zod'
import { Box, Button, Tabs, Tab } from '@mui/material'
import React, { useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import EntityDocumentsTab from '../../components/EntityDocumentsTab'
import GlobalSnackbar from '../../components/GlobalSnackbar'
import { useSnackbar } from '../../hooks/useSnackbar'
import { addYear, round2 } from '../../utils/contractDates'
import { toLocalISODate } from '../../utils/dateUtils'
import { notifyDataChanged } from '../../utils/eventBus'
import { ContractFormFields } from './ContractFormFields'
import {
  contractSchema,
  type Contract,
  type ContractFormOutput,
  type ContractFormValues,
  type IncreaseMode,
  type Property,
  type Tenant
} from './contractFormSchema'
import type { EscalationRow } from './EscalationScheduleEditor'

/**
 * INTENT: Create/edit a contract with optional multi-year variable rent escalation (FR-CON-09..13).
 * CONSTRAINT: When increase mode = 'variable', the escalation schedule is submitted via a separate
 *             contracts:setEscalation call after the contract is created (the schedule needs the
 *             contract id). Currency is locked to the property's currency.
 */

interface ContractFormProps {
  contract: Contract | null
  /**
   * Fired after a successful save. Receives the saved contract's id and start date so the caller
   * can surface the "review generated dues" step for backdated contracts.
   */
  onSuccess: (info?: { id: number; startDate: string }) => void
  onCancel: () => void
}

export function ContractForm({
  contract,
  onSuccess,
  onCancel
}: ContractFormProps): React.ReactElement {
  const { t } = useTranslation()
  const { snack, showError, showSuccess, hideSnackbar } = useSnackbar()
  const isEdit = !!contract
  const [createdEntity, setCreatedEntity] = useState<{ id: number } | null>(null)
  const effectiveIsEdit = isEdit || !!createdEntity
  const currentEntityId = contract?.id ?? createdEntity?.id ?? null
  const [activeTab, setActiveTab] = useState(0)

  const [properties, setProperties] = useState<Property[]>([])
  const [tenants, setTenants] = useState<Tenant[]>([])
  const [increaseMode, setIncreaseMode] = useState<IncreaseMode>('flat')
  const [schedule, setSchedule] = useState<EscalationRow[]>([])
  // Tracks user edits to the escalation mode/schedule — these live outside RHF,
  // so isDirty alone cannot detect them for the Save-button disabled state.
  const [escalationTouched, setEscalationTouched] = useState(false)

  const defaultValues: Partial<ContractFormValues> = contract
    ? {
        contract_number: contract.contract_number,
        property_id: contract.property_id,
        tenant_id: contract.tenant_id,
        start_date: contract.start_date,
        end_date: contract.end_date,
        rent_amount: contract.rent_amount,
        currency: contract.currency,
        payment_frequency: contract.payment_frequency,
        payment_due_day: contract.payment_due_day ?? 1,
        security_deposit: contract.security_deposit,
        status: contract.status,
        annual_increase_percent: contract.annual_increase_percent ?? null,
        payment_method: contract.payment_method ?? null,
        auto_renew: contract.auto_renew ?? 0,
        auto_renew_increase_percent: contract.auto_renew_increase_percent ?? null,
        notes: contract.notes || ''
      }
    : {
        contract_number: '',
        start_date: toLocalISODate(new Date()),
        end_date: '',
        rent_amount: 0,
        currency: 'USD',
        payment_frequency: 'monthly',
        payment_due_day: 1,
        security_deposit: 0.0,
        status: 'draft',
        auto_renew: 0,
        auto_renew_increase_percent: null,
        notes: ''
      }

  const {
    control,
    handleSubmit,
    watch,
    setValue,
    setError,
    reset,
    formState: { errors, isDirty, isSubmitting }
  } = useForm<ContractFormValues, unknown, ContractFormOutput>({
    resolver: zodResolver(contractSchema),
    defaultValues
  })

  useEffect(() => {
    const load = async (): Promise<void> => {
      try {
        // CAVEAT: Do NOT pre-filter by status here — a vacant-only filter previously
        // emptied the dropdown for rented/maintenance properties. Overlap protection
        // is enforced by the main process (CONTRACT_OVERLAPS), so all non-archived
        // properties must stay selectable (e.g., future-dated or draft contracts).
        const propsData = (await window.api.properties.list()) as Property[]
        const tenantsData = (await window.api.tenants.list({ is_active: 1 })) as Tenant[]
        setProperties(propsData)
        setTenants(tenantsData)
      } catch (err) {
        console.error('Failed to load properties/tenants:', err)
      }
    }
    load()
  }, [contract])

  const selectedPropertyId = watch('property_id')
  const startDate = watch('start_date')
  const rentAmount = watch('rent_amount')
  const currency = watch('currency')

  // Auto-fill rent + currency from the selected property
  useEffect(() => {
    if (selectedPropertyId && !isEdit) {
      const prop = properties.find((p) => p.id === selectedPropertyId)
      if (prop) {
        setValue('rent_amount', prop.monthly_rent_default)
        setValue('currency', prop.currency)
      }
    }
  }, [selectedPropertyId, properties, isEdit, setValue])

  // When entering variable mode, seed a default 3-year schedule if empty
  useEffect(() => {
    if (increaseMode === 'variable' && schedule.length === 0 && startDate) {
      setSchedule([
        {
          year_number: 1,
          effective_start_date: startDate,
          rent_amount: round2(rentAmount),
          increase_percent_applied: 0
        },
        {
          year_number: 2,
          effective_start_date: addYear(startDate),
          rent_amount: round2(rentAmount * 1.05),
          increase_percent_applied: 5
        },
        {
          year_number: 3,
          effective_start_date: addYear(addYear(startDate)),
          rent_amount: round2(rentAmount * 1.05 * 1.05),
          increase_percent_applied: 5
        }
      ])
    }
  }, [increaseMode, schedule.length, startDate, rentAmount])

  const onSubmit = async (data: ContractFormOutput): Promise<void> => {
    try {
      const base = {
        ...data,
        contract_term_years: increaseMode === 'variable' ? schedule.length : 1,
        has_variable_escalation: increaseMode === 'variable' ? 1 : 0,
        // Auto-renew is flat-mode only (AUTO_RENEW_REQUIRES_FLAT) — force it off in variable mode.
        auto_renew: increaseMode === 'variable' ? 0 : data.auto_renew,
        auto_renew_increase_percent:
          increaseMode === 'variable' ? null : (data.auto_renew_increase_percent ?? null)
      }
      let newId: number
      if (isEdit && contract) {
        await window.api.contracts.update({ id: contract.id, ...base })
        newId = contract.id
      } else {
        const res = (await window.api.contracts.create(base)) as { id: number }
        newId = res.id
      }
      // Persist the multi-year schedule if variable mode (FR-CON-10)
      if (increaseMode === 'variable' && schedule.length >= 2) {
        await window.api.contracts.setEscalation({
          contract_id: newId,
          schedule: schedule.map((r) => ({
            year_number: r.year_number,
            effective_start_date: r.effective_start_date,
            rent_amount: r.rent_amount,
            increase_percent_applied: r.increase_percent_applied,
            notes: r.notes
          }))
        })
      }
      if (isEdit && contract) {
        reset(data)
        setEscalationTouched(false)
        showSuccess('common.saveSuccess')
        notifyDataChanged()
        onSuccess({ id: newId, startDate: data.start_date })
      } else {
        setCreatedEntity({ id: newId })
        // Re-baseline so isDirty clears; point the user at the new Documents tab.
        reset(data)
        setEscalationTouched(false)
        showSuccess('common.saveSuccessWithDocuments')
        notifyDataChanged()
        onSuccess({ id: newId, startDate: data.start_date })
      }
    } catch (err: unknown) {
      console.error(err)
      const msg = err instanceof Error ? err.message : ''
      if (msg === 'CONTRACT_OVERLAPS')
        setError('property_id', { type: 'manual', message: t('contract.overlapError') })
      else if (msg === 'CONTRACT_NUMBER_DUPLICATE')
        setError('contract_number', { type: 'manual', message: t('contract.numberUnique') })
      else if (
        msg.startsWith('YEAR') ||
        msg.startsWith('SCHEDULE') ||
        msg === 'PERCENT_OUT_OF_RANGE' ||
        msg === 'RENT_NON_POSITIVE'
      ) {
        showError('contract.escalationInvalid')
      } else {
        showError('common.saveError')
      }
    }
  }

  return (
    <>
      {effectiveIsEdit && (
        <Tabs value={activeTab} onChange={(_, v) => setActiveTab(v)} sx={{ mb: 1 }}>
          <Tab label={t('common.details')} />
          <Tab label={t('contractDetail.documents')} />
        </Tabs>
      )}
      <Box
        component="form"
        onSubmit={handleSubmit(onSubmit)}
        sx={{ mt: 1 }}
        hidden={activeTab !== 0}
      >
        <ContractFormFields
          control={control}
          errors={errors}
          properties={properties}
          tenants={tenants}
          currency={currency}
          increaseMode={increaseMode}
          onIncreaseModeChange={(mode) => {
            setIncreaseMode(mode)
            setEscalationTouched(true)
          }}
          schedule={schedule}
          onScheduleChange={(rows) => {
            setSchedule(rows)
            setEscalationTouched(true)
          }}
          startDate={startDate}
          rentAmount={rentAmount}
        />

        <Box
          sx={{
            display: 'flex',
            justifyContent: 'flex-end',
            gap: 2,
            mt: 4
          }}
        >
          {createdEntity ? (
            // Record already saved — a single Close button dismisses the dialog (same path as Cancel).
            <Button variant="contained" onClick={onCancel}>
              {t('common.close')}
            </Button>
          ) : (
            <>
              <Button variant="outlined" onClick={onCancel} disabled={isSubmitting}>
                {t('common.cancel')}
              </Button>
              <Button
                type="submit"
                variant="contained"
                disabled={isSubmitting || (!isDirty && !escalationTouched)}
              >
                {t('common.save')}
              </Button>
            </>
          )}
        </Box>
      </Box>
      {effectiveIsEdit && activeTab === 1 && currentEntityId !== null && (
        <EntityDocumentsTab entityType="contract" entityId={currentEntityId} />
      )}
      <GlobalSnackbar state={snack} onClose={hideSnackbar} />
    </>
  )
}
