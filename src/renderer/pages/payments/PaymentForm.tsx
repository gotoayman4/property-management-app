import { zodResolver } from '@hookform/resolvers/zod'
import { Box, Button } from '@mui/material'
import React, { useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import GlobalSnackbar from '../../components/GlobalSnackbar'
import { useCurrencyConversion } from '../../hooks/useCurrencyConversion'
import { useSnackbar } from '../../hooks/useSnackbar'
import { toLocalISODate } from '../../utils/dateUtils'
import { notifyDataChanged } from '../../utils/eventBus'
import { PaymentFormFields } from './PaymentFormFields'
import {
  paymentSchema,
  type Contract,
  type PaymentFormOutput,
  type PaymentFormValues,
  type Property
} from './paymentFormSchema'

/**
 * INTENT: Create a payment (income). Editing/voiding are separate flows — a payment's amount is
 *         immutable once written; corrections use void + re-record (BR-20).
 * CONSTRAINT (BR-13): currency is locked to the selected property's currency and sent read-only.
 *           The server rejects any mismatch with PAYMENT_CURRENCY_MISMATCH.
 * DECISION: contract_id is auto-suggested from active contracts on the property but optional, so
 *           "other_income" not tied to a contract can still be recorded (FR-INC-03).
 */

interface PaymentFormProps {
  /** Called after a successful save; the parent closes the dialog and refreshes the list. */
  onSuccess: (receiptNumber: string) => void
  onCancel: () => void
}

export function PaymentForm({ onSuccess, onCancel }: PaymentFormProps): React.ReactElement {
  const { t } = useTranslation()
  const { snack, showError, showSuccess, hideSnackbar } = useSnackbar()

  const [properties, setProperties] = useState<Property[]>([])
  const [contracts, setContracts] = useState<Contract[]>([])
  // Reporting currency drives the display-only conversion preview (BR-13, FR-FX-06).
  const [reportingCurrency, setReportingCurrency] = useState<string>('USD')
  const [customRate, setCustomRate] = useState<number | null>(null)
  const [fetching, setFetching] = useState<boolean>(false)

  // Period picker local state — serialised to "YYYY-MM,..." before setting the RHF field.
  const currentYear = new Date().getFullYear()
  const [periodYear, setPeriodYear] = useState<number>(currentYear)
  const [periodMonths, setPeriodMonths] = useState<number[]>([new Date().getMonth() + 1])

  const YEAR_RANGE = 5 // years back + forward
  const yearOptions = Array.from(
    { length: YEAR_RANGE * 2 + 1 },
    (_, i) => currentYear - YEAR_RANGE + i
  )

  // Month abbreviations are resolved at render time so i18n is respected.
  const monthKeys = [
    'Jan',
    'Feb',
    'Mar',
    'Apr',
    'May',
    'Jun',
    'Jul',
    'Aug',
    'Sep',
    'Oct',
    'Nov',
    'Dec'
  ] as const

  const defaultValues: PaymentFormValues = {
    property_id: 0,
    contract_id: null,
    tenant_id: null,
    payment_type: 'rent',
    payment_date: toLocalISODate(new Date()),
    amount: 0,
    currency: 'JOD',
    payment_method: 'cash',
    is_partial: false,
    related_period_month: null,
    notes: ''
  }

  const {
    control,
    handleSubmit,
    watch,
    setValue,
    setError,
    formState: { errors, isSubmitting }
  } = useForm<PaymentFormValues, unknown, PaymentFormOutput>({
    resolver: zodResolver(paymentSchema),
    defaultValues
  })

  /**
   * INTENT: Keep the RHF hidden field in sync whenever the user changes the year or months in the
   *         period picker. Produces null when no months selected, or a sorted comma-separated string.
   * CAVEAT: We skip the effect when months array is empty to avoid wiping a previous valid value
   *         while the user is mid-selection.
   */
  useEffect(() => {
    if (periodMonths.length === 0) {
      setValue('related_period_month', null)
      return
    }
    const sorted = [...periodMonths].sort((a, b) => a - b)
    const value = sorted.map((m) => `${periodYear}-${String(m).padStart(2, '0')}`).join(',')
    setValue('related_period_month', value)
  }, [periodYear, periodMonths, setValue])

  useEffect(() => {
    const load = async (): Promise<void> => {
      try {
        const [propsData, contractsData, settings] = await Promise.all([
          window.api.properties.list() as Promise<Property[]>,
          window.api.contracts.list({ status: 'active' }) as Promise<Contract[]>,
          window.api.settings.get() as Promise<{ reporting_currency?: string } | null>
        ])
        setProperties(propsData)
        setContracts(contractsData)
        if (settings?.reporting_currency) {
          setReportingCurrency(settings.reporting_currency)
        }
      } catch (err) {
        console.error('Failed to load properties/contracts:', err)
      }
    }
    load()
  }, [])

  const selectedPropertyId = watch('property_id')
  const selectedContractId = watch('contract_id')

  // Open (pending/partial) dues for the selected contract — powers the CoveredPeriodPicker hint
  // so users allocate a payment to a period that is actually still outstanding.
  const [openDuePeriods, setOpenDuePeriods] = useState<string[]>([])
  useEffect(() => {
    if (!selectedContractId) {
      setOpenDuePeriods([])
      return
    }
    window.api.dues
      .listByContract(selectedContractId)
      .then((rows) => {
        const list = (rows ?? []) as unknown as Array<{ period_key: string; status: string }>
        setOpenDuePeriods(
          list
            .filter((d) => d.status === 'pending' || d.status === 'partial')
            .map((d) => d.period_key)
        )
      })
      .catch(() => setOpenDuePeriods([]))
  }, [selectedContractId])

  // Months (1-12) with an open due in the currently-selected year.
  const openDueMonths = openDuePeriods
    .filter((key) => key.startsWith(`${periodYear}-`))
    .map((key) => Number(key.slice(5, 7)))
    .filter((m) => m >= 1 && m <= 12)
  const watchedAmount = watch('amount')
  const watchedCurrency = watch('currency')
  // Single conversion target = reporting currency; the hook returns one result.
  const conversions = useCurrencyConversion(watchedAmount, watchedCurrency, reportingCurrency)
  const primaryConversion =
    conversions.find((c) => c.currency === reportingCurrency && c.currency !== watchedCurrency) ??
    null

  const handleFetchOnline = async (): Promise<void> => {
    if (!watchedCurrency || !reportingCurrency || watchedCurrency === reportingCurrency) return
    setFetching(true)
    try {
      const res = await window.api.exchangeRates.fetchOnline({
        currency_from: watchedCurrency,
        currency_to: reportingCurrency
      })
      await window.api.exchangeRates.add({
        currency_from: res.currency_from,
        currency_to: res.currency_to,
        rate: res.rate,
        effective_date: res.effective_date,
        source: 'online'
      })
      showSuccess('currency.fetchedSuccessfully', { rate: res.rate })
    } catch {
      showError('currency.fetchFailed')
    } finally {
      setFetching(false)
    }
  }

  // Lock currency to the selected property (BR-13) and clear it when none selected.
  useEffect(() => {
    if (selectedPropertyId) {
      const prop = properties.find((p) => p.id === selectedPropertyId)
      if (prop) setValue('currency', prop.currency)
    }
  }, [selectedPropertyId, properties, setValue])

  // Auto-fill tenant from the selected contract.
  useEffect(() => {
    if (selectedContractId) {
      const c = contracts.find((x) => x.id === selectedContractId)
      if (c?.tenant_id) setValue('tenant_id', c.tenant_id)
    }
  }, [selectedContractId, contracts, setValue])

  // Contracts available for the selected property.
  const availableContracts = contracts.filter((c) => c.property_id === selectedPropertyId)

  const onSubmit = async (data: PaymentFormOutput): Promise<void> => {
    try {
      const result = await window.api.payments.create({
        property_id: data.property_id,
        contract_id: data.contract_id ?? null,
        tenant_id: data.tenant_id ?? null,
        payment_type: data.payment_type,
        payment_date: data.payment_date,
        amount: data.amount,
        currency: data.currency,
        payment_method: data.payment_method,
        is_partial: data.is_partial,
        related_period_month: data.related_period_month ?? null,
        notes: data.notes ?? null,
        custom_exchange_rate: customRate
      })
      showSuccess('common.saveSuccess')
      notifyDataChanged()
      onSuccess(result.receipt_number)
    } catch (err: unknown) {
      console.error(err)
      const msg = err instanceof Error ? err.message : ''
      if (msg === 'PAYMENT_CURRENCY_MISMATCH') {
        setError('amount', { type: 'manual', message: t('payment.currencyMismatch') })
      } else if (msg === 'PAYMENT_AMOUNT_INVALID') {
        setError('amount', { type: 'manual', message: t('payment.amountRequired') })
      } else if (msg === 'PROPERTY_NOT_FOUND') {
        setError('property_id', { type: 'manual', message: t('payment.propertyRequired') })
      } else {
        showError('common.saveError')
      }
    }
  }

  return (
    <>
      <Box component="form" onSubmit={handleSubmit(onSubmit)} sx={{ mt: 1 }}>
        <PaymentFormFields
          control={control}
          errors={errors}
          properties={properties}
          availableContracts={availableContracts}
          watchedCurrency={watchedCurrency}
          watchedAmount={watchedAmount}
          reportingCurrency={reportingCurrency}
          primaryConversion={primaryConversion}
          handleFetchOnline={handleFetchOnline}
          fetching={fetching}
          customRate={customRate}
          onCustomRateChange={setCustomRate}
          periodYear={periodYear}
          onYearChange={setPeriodYear}
          periodMonths={periodMonths}
          onMonthsChange={setPeriodMonths}
          yearOptions={yearOptions}
          monthKeys={monthKeys}
          openDueMonths={openDueMonths}
        />

        <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 2, mt: 4 }}>
          <Button variant="outlined" onClick={onCancel} disabled={isSubmitting}>
            {t('common.cancel')}
          </Button>
          <Button type="submit" variant="contained" disabled={isSubmitting}>
            {t('common.save')}
          </Button>
        </Box>
      </Box>
      <GlobalSnackbar state={snack} onClose={hideSnackbar} />
    </>
  )
}
