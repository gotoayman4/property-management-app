import { zodResolver } from '@hookform/resolvers/zod'
import {
  Box,
  Button,
  TextField,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  FormHelperText,
  Grid,
  Typography
} from '@mui/material'
import React, { useEffect, useState } from 'react'
import { useForm, Controller } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { z } from 'zod'
import { CurrencyInput } from '../../components/CurrencyInput'
import { DualCurrencySummary } from '../../components/DualCurrencySummary'
import ExpenseCategoryManagerDialog from '../../components/ExpenseCategoryManagerDialog'
import { FormField } from '../../components/FormField'
import GlobalSnackbar from '../../components/GlobalSnackbar'
import { useCurrencyConversion } from '../../hooks/useCurrencyConversion'
import { useSnackbar } from '../../hooks/useSnackbar'
import { toLocalISODate } from '../../utils/dateUtils'
import { notifyDataChanged } from '../../utils/eventBus'

/**
 * INTENT: Record an expense. Category is required (FR-EXP-01); property is optional so a general
 *         expense (BR-11) can be recorded without any property link.
 * CONSTRAINT (BR-13): when a property IS selected, the currency is locked to that property's
 *           currency and the server enforces the match. General expenses accept a free currency.
 */

const expenseSchema = z.object({
  property_id: z.number().int().positive().optional().nullable(),
  category_id: z.number().int().positive('categoryRequired'),
  expense_date: z.string().min(1, 'dateRequired'),
  vendor_name: z.string().optional().nullable(),
  amount: z.number().positive('amountRequired'),
  currency: z.string().min(3).max(3),
  notes: z.string().optional().nullable()
})

type ExpenseFormValues = z.infer<typeof expenseSchema>

interface Property {
  id: number
  code: string
  name: string
  currency: string
}
interface Category {
  id: number
  name_key: string
  is_default: number
}

interface ExpenseFormProps {
  onSuccess: () => void
  onCancel: () => void
}

export function ExpenseForm({ onSuccess, onCancel }: ExpenseFormProps): React.ReactElement {
  const { t } = useTranslation()
  const { snack, showError, showSuccess, hideSnackbar } = useSnackbar()

  const [properties, setProperties] = useState<Property[]>([])
  const [categories, setCategories] = useState<Category[]>([])
  const [manageCatsOpen, setManageCatsOpen] = useState<boolean>(false)
  // Reporting currency drives the display-only conversion preview (BR-13, FR-FX-06).
  const [reportingCurrency, setReportingCurrency] = useState<string>('USD')
  const [customRate, setCustomRate] = useState<number | null>(null)
  const [fetching, setFetching] = useState<boolean>(false)

  const defaultValues: ExpenseFormValues = {
    property_id: null,
    category_id: 0,
    expense_date: toLocalISODate(new Date()),
    vendor_name: '',
    amount: 0,
    currency: 'JOD',
    notes: ''
  }

  const {
    control,
    handleSubmit,
    watch,
    setValue,
    setError,
    formState: { errors, isSubmitting }
  } = useForm<ExpenseFormValues>({
    resolver: zodResolver(expenseSchema),
    defaultValues
  })

  const loadCategories = async (): Promise<void> => {
    try {
      const catsData = await window.api.expenseCategories.list()
      setCategories(catsData as Category[])
    } catch (err) {
      console.error('Failed to load categories:', err)
    }
  }

  useEffect(() => {
    const load = async (): Promise<void> => {
      try {
        const [propsData, settings] = await Promise.all([
          window.api.properties.list(),
          window.api.settings.get() as Promise<{ reporting_currency?: string } | null>
        ])
        setProperties(propsData as Property[])
        if (settings?.reporting_currency) {
          setReportingCurrency(settings.reporting_currency)
        }
        loadCategories()
      } catch (err) {
        console.error('Failed to load properties:', err)
      }
    }
    load()
  }, [])

  const selectedPropertyId = watch('property_id')
  const selectedCurrency = watch('currency')
  const watchedAmount = watch('amount')
  // Single conversion target = reporting currency; applies to both property-linked and
  // general (no-property) expense branches so every monetary field shows the preview.
  const conversions = useCurrencyConversion(watchedAmount, selectedCurrency, reportingCurrency)
  const primaryConversion =
    conversions.find((c) => c.currency === reportingCurrency && c.currency !== selectedCurrency) ??
    null

  const handleFetchOnline = async (): Promise<void> => {
    if (!selectedCurrency || !reportingCurrency || selectedCurrency === reportingCurrency) return
    setFetching(true)
    try {
      const res = await window.api.exchangeRates.fetchOnline({
        currency_from: selectedCurrency,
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

  // Lock currency to the selected property (BR-13); when no property, keep the editable default.
  useEffect(() => {
    if (selectedPropertyId) {
      const prop = properties.find((p) => p.id === selectedPropertyId)
      if (prop) setValue('currency', prop.currency)
    }
  }, [selectedPropertyId, properties, setValue])

  const onSubmit = async (data: ExpenseFormValues): Promise<void> => {
    try {
      await window.api.expenses.create({
        property_id: data.property_id ?? null,
        category_id: data.category_id,
        expense_date: data.expense_date,
        vendor_name: data.vendor_name ?? null,
        amount: data.amount,
        currency: data.currency,
        notes: data.notes ?? null,
        custom_exchange_rate: customRate
      })
      showSuccess('common.saveSuccess')
      notifyDataChanged()
      onSuccess()
    } catch (err: unknown) {
      console.error(err)
      const msg = err instanceof Error ? err.message : ''
      if (msg === 'EXPENSE_CURRENCY_MISMATCH') {
        setError('amount', { type: 'manual', message: t('expense.currencyMismatch') })
      } else if (msg === 'EXPENSE_AMOUNT_INVALID') {
        setError('amount', { type: 'manual', message: t('expense.amountRequired') })
      } else if (msg === 'EXPENSE_CATEGORY_NOT_FOUND') {
        setError('category_id', { type: 'manual', message: t('expense.categoryRequired') })
      } else {
        showError('common.saveError')
      }
    }
  }

  return (
    <>
      <Box component="form" onSubmit={handleSubmit(onSubmit)} sx={{ mt: 1 }}>
        <Grid container spacing={3}>
          <Grid size={{ xs: 12, sm: 6 }}>
            <FormControl fullWidth>
              <InputLabel>{t('expense.propertyOptional')}</InputLabel>
              <Controller
                name="property_id"
                control={control}
                render={({ field }) => (
                  <Select
                    label={t('expense.propertyOptional')}
                    value={field.value ? String(field.value) : ''}
                    onChange={(e) =>
                      field.onChange(e.target.value === '' ? null : Number(e.target.value))
                    }
                  >
                    <MenuItem value="">{t('common.general')}</MenuItem>
                    {properties.map((p) => (
                      <MenuItem key={p.id} value={p.id}>
                        {p.name} ({p.code})
                      </MenuItem>
                    ))}
                  </Select>
                )}
              />
            </FormControl>
          </Grid>

          <Grid size={{ xs: 12, sm: 6 }}>
            <Box sx={{ display: 'flex', gap: 1, alignItems: 'flex-start' }}>
              <FormControl fullWidth error={!!errors.category_id}>
                <InputLabel>{t('common.category')}</InputLabel>
                <Controller
                  name="category_id"
                  control={control}
                  render={({ field }) => (
                    <Select
                      {...field}
                      label={t('common.category')}
                      value={field.value || ''}
                      onChange={(e) => field.onChange(Number(e.target.value))}
                    >
                      <MenuItem value="" disabled>
                        {t('expense.selectCategory')}
                      </MenuItem>
                      {categories.map((c) => (
                        <MenuItem key={c.id} value={c.id}>
                          {c.is_default === 1
                            ? t(c.name_key)
                            : c.name_key.startsWith('expense.category.')
                              ? c.name_key.replace('expense.category.', '')
                              : c.name_key}
                        </MenuItem>
                      ))}
                    </Select>
                  )}
                />
                {errors.category_id && (
                  <FormHelperText>{t(`expense.${errors.category_id.message}`)}</FormHelperText>
                )}
              </FormControl>
              <Button
                variant="outlined"
                sx={{ height: 40, minWidth: 80, mt: 1 }}
                onClick={() => setManageCatsOpen(true)}
              >
                {t('common.manage')}
              </Button>
            </Box>
          </Grid>

          <Grid size={{ xs: 12, sm: 6 }}>
            <FormField
              name="expense_date"
              control={control}
              errors={errors}
              label={t('expense.expenseDate')}
              required
              errorNamespace="expense"
              type="date"
            />
          </Grid>

          <Grid size={{ xs: 12, sm: 6 }}>
            <FormField
              name="vendor_name"
              control={control}
              errors={errors}
              label={t('expense.vendor')}
              errorNamespace="expense"
            />
          </Grid>

          <Grid size={{ xs: 12, sm: 6 }}>
            {/* Both property-linked and general expenses show the conversion preview;
                the IPC resolves reverse-rate fallbacks so a stored `USD→JOD` also
                satisfies a `JOD→USD` request. Currency is locked by the property when
                one is selected, editable otherwise. */}
            <CurrencyInput
              name="amount"
              control={control}
              label={t('expense.amount')}
              currency={selectedCurrency}
              required
              conversion={primaryConversion}
              noRateLabel={t('common.noRateAvailable')}
            />
          </Grid>

          {/* Currency is read-only when a property locks it; editable for general expenses. */}
          <Grid size={{ xs: 12, sm: 6 }}>
            <Controller
              name="currency"
              control={control}
              render={({ field }) => (
                <TextField
                  {...field}
                  label={t('common.currency')}
                  fullWidth
                  disabled={!!selectedPropertyId}
                  helperText={selectedPropertyId ? t('expense.currencyMismatch') : undefined}
                />
              )}
            />
          </Grid>

          {/* Dual Currency Summary Card */}
          {watchedAmount > 0 && selectedCurrency !== reportingCurrency && (
            <Grid size={{ xs: 12 }}>
              <DualCurrencySummary
                amount={watchedAmount}
                nativeCurrency={selectedCurrency}
                reportingCurrency={reportingCurrency}
                conversion={primaryConversion}
                onFetchOnline={handleFetchOnline}
                isFetching={fetching}
                customRate={customRate}
                onCustomRateChange={setCustomRate}
              />
            </Grid>
          )}

          <Grid size={{ xs: 12 }}>
            <FormField
              name="notes"
              control={control}
              errors={errors}
              label={t('contract.notes')}
              multiline
              rows={2}
            />
          </Grid>

          <Grid size={{ xs: 12 }}>
            <Typography variant="caption" color="text.secondary">
              {t('expense.receiptNote')}
            </Typography>
          </Grid>
        </Grid>

        <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 2, mt: 4 }}>
          <Button variant="outlined" onClick={onCancel} disabled={isSubmitting}>
            {t('common.cancel')}
          </Button>
          <Button type="submit" variant="contained" disabled={isSubmitting}>
            {t('common.save')}
          </Button>
        </Box>
      </Box>
      <ExpenseCategoryManagerDialog
        open={manageCatsOpen}
        onClose={() => setManageCatsOpen(false)}
        onChange={loadCategories}
      />
      <GlobalSnackbar state={snack} onClose={hideSnackbar} />
    </>
  )
}
