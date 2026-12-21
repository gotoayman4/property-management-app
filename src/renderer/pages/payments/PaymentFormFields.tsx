import {
  Box,
  Checkbox,
  FormControl,
  FormControlLabel,
  FormHelperText,
  Grid,
  InputLabel,
  MenuItem,
  Select,
  Typography
} from '@mui/material'
import React from 'react'
import { type Control, Controller, type FieldErrors } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { CurrencyInput } from '../../components/CurrencyInput'
import { DualCurrencySummary } from '../../components/DualCurrencySummary'
import { FormField } from '../../components/FormField'
import type { ConversionResult } from '../../hooks/useCurrencyConversion'
import { CoveredPeriodPicker } from './components/CoveredPeriodPicker'
import type { Contract, PaymentFormValues, Property } from './paymentFormSchema'

interface PaymentFormFieldsProps {
  control: Control<PaymentFormValues>
  errors: FieldErrors<PaymentFormValues>
  properties: Property[]
  availableContracts: Contract[]
  watchedCurrency: string
  watchedAmount: number
  reportingCurrency: string
  primaryConversion: ConversionResult | null
  handleFetchOnline: () => Promise<void>
  fetching: boolean
  customRate: number | null
  onCustomRateChange: (rate: number | null) => void
  periodYear: number
  onYearChange: (year: number) => void
  periodMonths: number[]
  onMonthsChange: (months: number[]) => void
  yearOptions: number[]
  monthKeys: readonly string[]
  openDueMonths: number[]
}

/** Payment form fields grid — extracted from PaymentForm to keep the form under the size cap. */
export function PaymentFormFields({
  control,
  errors,
  properties,
  availableContracts,
  watchedCurrency,
  watchedAmount,
  reportingCurrency,
  primaryConversion,
  handleFetchOnline,
  fetching,
  customRate,
  onCustomRateChange,
  periodYear,
  onYearChange,
  periodMonths,
  onMonthsChange,
  yearOptions,
  monthKeys,
  openDueMonths
}: PaymentFormFieldsProps): React.ReactElement {
  const { t } = useTranslation()

  return (
    <Grid container spacing={3}>
      <Grid size={{ xs: 12, sm: 6 }}>
        <FormControl fullWidth error={!!errors.property_id}>
          <InputLabel id="payment-property-label">{t('common.property')}</InputLabel>
          <Controller
            name="property_id"
            control={control}
            render={({ field }) => {
              const hasOption = properties.some((p) => p.id === field.value)
              return (
                <Select
                  {...field}
                  labelId="payment-property-label"
                  label={t('common.property')}
                  value={hasOption ? field.value : ''}
                  onChange={(e) => field.onChange(Number(e.target.value))}
                >
                  {properties.map((p) => (
                    <MenuItem key={p.id} value={p.id}>
                      {p.name} ({p.code})
                    </MenuItem>
                  ))}
                </Select>
              )
            }}
          />
          {errors.property_id && (
            <FormHelperText>{t(`payment.${errors.property_id.message}`)}</FormHelperText>
          )}
        </FormControl>
      </Grid>

      <Grid size={{ xs: 12, sm: 6 }}>
        <FormControl fullWidth>
          <InputLabel id="payment-contract-label">{t('payment.selectContract')}</InputLabel>
          <Controller
            name="contract_id"
            control={control}
            render={({ field }) => (
              <Select
                labelId="payment-contract-label"
                label={t('payment.selectContract')}
                value={field.value ? String(field.value) : ''}
                onChange={(e) =>
                  field.onChange(e.target.value === '' ? null : Number(e.target.value))
                }
              >
                <MenuItem value="">{t('payment.noContract')}</MenuItem>
                {availableContracts.map((c) => (
                  <MenuItem key={c.id} value={c.id}>
                    {c.contract_number} — {c.tenant_fullname}
                  </MenuItem>
                ))}
              </Select>
            )}
          />
        </FormControl>
      </Grid>

      <Grid size={{ xs: 12, sm: 6 }}>
        <FormControl fullWidth>
          <InputLabel id="payment-type-label">{t('payment.paymentType')}</InputLabel>
          <Controller
            name="payment_type"
            control={control}
            render={({ field }) => (
              <Select {...field} labelId="payment-type-label" label={t('payment.paymentType')}>
                <MenuItem value="rent">{t('payment.rent')}</MenuItem>
                <MenuItem value="deposit">{t('payment.deposit')}</MenuItem>
                <MenuItem value="other_income">{t('payment.otherIncome')}</MenuItem>
              </Select>
            )}
          />
        </FormControl>
      </Grid>

      <Grid size={{ xs: 12, sm: 6 }}>
        <FormField
          name="payment_date"
          control={control}
          errors={errors}
          label={t('payment.paymentDate')}
          required
          errorNamespace="payment"
          type="date"
        />
      </Grid>

      <Grid size={{ xs: 12, sm: 6 }}>
        <CurrencyInput
          name="amount"
          control={control}
          label={t('payment.amount')}
          currency={watchedCurrency}
          required
          conversion={primaryConversion}
          noRateLabel={t('common.noRateAvailable')}
        />
      </Grid>

      {/* Dual Currency Summary Card */}
      {watchedAmount > 0 && watchedCurrency !== reportingCurrency && (
        <Grid size={{ xs: 12 }}>
          <DualCurrencySummary
            amount={watchedAmount}
            nativeCurrency={watchedCurrency}
            reportingCurrency={reportingCurrency}
            conversion={primaryConversion}
            onFetchOnline={handleFetchOnline}
            isFetching={fetching}
            customRate={customRate}
            onCustomRateChange={onCustomRateChange}
          />
        </Grid>
      )}

      <Grid size={{ xs: 12, sm: 6 }}>
        <FormControl fullWidth>
          <InputLabel id="payment-method-label">{t('payment.paymentMethod')}</InputLabel>
          <Controller
            name="payment_method"
            control={control}
            render={({ field }) => (
              <Select {...field} labelId="payment-method-label" label={t('payment.paymentMethod')}>
                <MenuItem value="cash">{t('payment.methodCash')}</MenuItem>
                <MenuItem value="bank_transfer">{t('payment.methodBank')}</MenuItem>
                <MenuItem value="cheque">{t('payment.methodCheque')}</MenuItem>
                <MenuItem value="other">{t('payment.methodOther')}</MenuItem>
              </Select>
            )}
          />
        </FormControl>
      </Grid>

      <Grid size={{ xs: 12 }}>
        <CoveredPeriodPicker
          periodYear={periodYear}
          onYearChange={onYearChange}
          periodMonths={periodMonths}
          onMonthsChange={onMonthsChange}
          yearOptions={yearOptions}
          monthKeys={monthKeys}
          openDueMonths={openDueMonths}
          error={errors.related_period_month}
        />
        {/* Hidden RHF controller — only carries the serialised value; no UI rendered. */}
        <Controller name="related_period_month" control={control} render={() => <></>} />
      </Grid>

      <Grid size={{ xs: 12, sm: 6 }}>
        <Box sx={{ pt: 1.5 }}>
          <Controller
            name="is_partial"
            control={control}
            render={({ field }) => (
              <FormControlLabel
                control={<Checkbox {...field} checked={!!field.value} />}
                label={t('payment.isPartial')}
              />
            )}
          />
        </Box>
      </Grid>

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
          {t('payment.receiptNumber')}: {t('payment.autoGenerated')}
        </Typography>
      </Grid>
    </Grid>
  )
}
