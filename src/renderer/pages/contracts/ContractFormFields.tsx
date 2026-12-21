import { FormControl, FormHelperText, Grid, InputLabel, MenuItem, Select } from '@mui/material'
import React from 'react'
import { Controller, type Control, type FieldErrors } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { AmountField } from '../../components/AmountField'
import { CurrencyInput } from '../../components/CurrencyInput'
import { FormField } from '../../components/FormField'
import { AutoRenewSection } from './AutoRenewSection'
import type { ContractFormValues, IncreaseMode, Property, Tenant } from './contractFormSchema'
import { ContractIncreaseMode } from './ContractIncreaseMode'
import type { EscalationRow } from './EscalationScheduleEditor'
import { PaymentDueDayField } from './PaymentDueDayField'

interface ContractFormFieldsProps {
  control: Control<ContractFormValues>
  errors: FieldErrors<ContractFormValues>
  properties: Property[]
  tenants: Tenant[]
  currency: string
  increaseMode: IncreaseMode
  onIncreaseModeChange: (mode: IncreaseMode) => void
  schedule: EscalationRow[]
  onScheduleChange: (rows: EscalationRow[]) => void
  startDate: string
  rentAmount: number
}

/** Main contract fields grid — extracted from ContractForm to keep the form under the size cap. */
export function ContractFormFields({
  control,
  errors,
  properties,
  tenants,
  currency,
  increaseMode,
  onIncreaseModeChange,
  schedule,
  onScheduleChange,
  startDate,
  rentAmount
}: ContractFormFieldsProps): React.ReactElement {
  const { t } = useTranslation()

  return (
    <Grid container spacing={3}>
      <Grid size={{ xs: 12, sm: 6 }}>
        <FormField
          name="contract_number"
          control={control}
          errors={errors}
          label={t('contract.contractNumber')}
          required
          errorNamespace="contract"
        />
      </Grid>
      <Grid size={{ xs: 12, sm: 6 }}>
        <FormControl fullWidth error={!!errors.status}>
          <InputLabel id="contract-status-label">{t('contract.status')}</InputLabel>
          <Controller
            name="status"
            control={control}
            render={({ field }) => (
              <Select {...field} labelId="contract-status-label" label={t('contract.status')}>
                <MenuItem value="draft">{t('contract.draft')}</MenuItem>
                <MenuItem value="active">{t('contract.active')}</MenuItem>
                <MenuItem value="expired">{t('contract.expired')}</MenuItem>
                <MenuItem value="cancelled">{t('contract.cancelled')}</MenuItem>
              </Select>
            )}
          />
        </FormControl>
      </Grid>
      <Grid size={{ xs: 12, sm: 6 }}>
        <FormControl fullWidth error={!!errors.property_id}>
          <InputLabel id="contract-property-label">{t('contract.property')}</InputLabel>
          <Controller
            name="property_id"
            control={control}
            render={({ field }) => {
              const hasOption = properties.some((p) => p.id === field.value)
              return (
                <Select
                  {...field}
                  labelId="contract-property-label"
                  label={t('contract.property')}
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
            <FormHelperText>{t(`contract.${errors.property_id.message}`)}</FormHelperText>
          )}
        </FormControl>
      </Grid>
      <Grid size={{ xs: 12, sm: 6 }}>
        <FormControl fullWidth error={!!errors.tenant_id}>
          <InputLabel id="contract-tenant-label">{t('contract.tenant')}</InputLabel>
          <Controller
            name="tenant_id"
            control={control}
            render={({ field }) => {
              const hasOption = tenants.some((tn) => tn.id === field.value)
              return (
                <Select
                  {...field}
                  labelId="contract-tenant-label"
                  label={t('contract.tenant')}
                  value={hasOption ? field.value : ''}
                  onChange={(e) => field.onChange(Number(e.target.value))}
                >
                  {tenants.map((tn) => (
                    <MenuItem key={tn.id} value={tn.id}>
                      {tn.fullname} ({tn.code})
                    </MenuItem>
                  ))}
                </Select>
              )
            }}
          />
          {errors.tenant_id && (
            <FormHelperText>{t(`contract.${errors.tenant_id.message}`)}</FormHelperText>
          )}
        </FormControl>
      </Grid>
      <Grid size={{ xs: 12, sm: 6 }}>
        <FormField
          name="start_date"
          control={control}
          errors={errors}
          label={t('contract.startDate')}
          required
          errorNamespace="contract"
          type="date"
        />
      </Grid>
      <Grid size={{ xs: 12, sm: 6 }}>
        <FormField
          name="end_date"
          control={control}
          errors={errors}
          label={t('contract.endDate')}
          required
          errorNamespace="contract"
          type="date"
        />
      </Grid>
      <Grid size={{ xs: 12, sm: 6 }}>
        <CurrencyInput
          name="rent_amount"
          control={control}
          label={t('contract.rentAmount')}
          currency={currency}
          required
          noRateLabel={t('common.noRateAvailable')}
        />
      </Grid>
      <Grid size={{ xs: 12, sm: 6 }}>
        <AmountField
          name="security_deposit"
          control={control}
          label={t('contract.securityDeposit')}
          min={0}
          endAdornment={<strong>{currency}</strong>}
        />
      </Grid>
      <Grid size={{ xs: 12, sm: 6 }}>
        <FormControl fullWidth>
          <InputLabel id="contract-frequency-label">{t('contract.frequency')}</InputLabel>
          <Controller
            name="payment_frequency"
            control={control}
            render={({ field }) => (
              <Select {...field} labelId="contract-frequency-label" label={t('contract.frequency')}>
                <MenuItem value="monthly">{t('contract.monthly')}</MenuItem>
                <MenuItem value="quarterly">{t('contract.quarterly')}</MenuItem>
                <MenuItem value="every_4_months">{t('contract.every_4_months')}</MenuItem>
                <MenuItem value="semi-annual">{t('contract.semiAnnual')}</MenuItem>
                <MenuItem value="annual">{t('contract.annual')}</MenuItem>
              </Select>
            )}
          />
        </FormControl>
      </Grid>
      <PaymentDueDayField control={control} hasError={!!errors.payment_due_day} />

      <ContractIncreaseMode
        increaseMode={increaseMode}
        onIncreaseModeChange={onIncreaseModeChange}
        schedule={schedule}
        onScheduleChange={onScheduleChange}
        startDate={startDate}
        rentAmount={rentAmount}
        currency={currency}
        control={control}
      />

      <AutoRenewSection control={control} disabled={increaseMode === 'variable'} />

      <Grid size={{ xs: 12 }}>
        <FormField
          name="notes"
          control={control}
          errors={errors}
          label={t('contract.notes')}
          errorNamespace="contract"
          multiline
          rows={2}
        />
      </Grid>
    </Grid>
  )
}
