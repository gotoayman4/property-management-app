import { zodResolver } from '@hookform/resolvers/zod'
import { Box, Button, Tab, Tabs } from '@mui/material'
import React, { useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import EntityDocumentsTab from '../../components/EntityDocumentsTab'
import GlobalSnackbar from '../../components/GlobalSnackbar'
import { useDirection } from '../../hooks/useDirection'
import { useSnackbar } from '../../hooks/useSnackbar'
import { notifyDataChanged } from '../../utils/eventBus'
import { TenantFormFields } from './TenantFormFields'
import {
  tenantFormSchema,
  type Tenant,
  type TenantFormOutput,
  type TenantFormValues
} from './tenantFormSchema'

interface TenantFormProps {
  tenant: Tenant | null
  onSuccess: () => void
  onCancel: () => void
}

export function TenantForm({ tenant, onSuccess, onCancel }: TenantFormProps): React.ReactElement {
  const { t } = useTranslation()
  const isRtl = useDirection()
  const { snack, showError, showSuccess, hideSnackbar } = useSnackbar()
  const isEdit = !!tenant
  const [createdEntity, setCreatedEntity] = useState<{ id: number } | null>(null)
  const effectiveIsEdit = isEdit || !!createdEntity
  const currentEntityId = tenant?.id ?? createdEntity?.id ?? null
  const [activeTab, setActiveTab] = useState(0)

  const defaultValues: Partial<TenantFormValues> = tenant
    ? {
        code: tenant.code,
        fullname: tenant.fullname,
        national_id: tenant.national_id || '',
        country_code: tenant.country_code || '',
        phone: tenant.phone,
        email: tenant.email || '',
        type: tenant.type,
        company_reg_no: tenant.company_reg_no || '',
        representative_name: tenant.representative_name || '',
        preferred_language: (tenant.preferred_language as 'ar' | 'tr' | 'en') || 'ar',
        emergency_contact_name: tenant.emergency_contact_name || '',
        emergency_contact_phone: tenant.emergency_contact_phone || '',
        address: tenant.address || '',
        notes: tenant.notes || '',
        is_active: tenant.is_active
      }
    : {
        code: '',
        fullname: '',
        national_id: '',
        country_code: '',
        phone: '',
        email: '',
        type: 'individual',
        company_reg_no: '',
        representative_name: '',
        preferred_language: 'ar',
        emergency_contact_name: '',
        emergency_contact_phone: '',
        address: '',
        notes: '',
        is_active: 1
      }

  const {
    control,
    handleSubmit,
    watch,
    setValue,
    setError,
    reset,
    formState: { errors, isDirty, isSubmitting }
  } = useForm<TenantFormValues, unknown, TenantFormOutput>({
    resolver: zodResolver(tenantFormSchema),
    defaultValues
  })

  const tenantType = watch('type')
  // Live values so the WhatsApp action next to the phone field targets what the user
  // currently sees (including unsaved edits), matching the TenantList row action.
  const phoneValue = watch('phone')
  const countryCodeValue = watch('country_code')

  // Auto-generate tenant code when type is selected (create only)
  useEffect(() => {
    if (!isEdit && tenantType) {
      window.api.tenants
        .generateCode({ type: tenantType })
        .then((code) => {
          setValue('code', code)
        })
        .catch(() => {
          // Silent — code field stays empty; form validation prevents submission
        })
    }
  }, [tenantType, setValue, isEdit])

  const onSubmit = async (data: TenantFormOutput): Promise<void> => {
    try {
      if (isEdit && tenant) {
        await window.api.tenants.update({ id: tenant.id, ...data })
        // Re-baseline so isDirty clears and Save stays disabled until the next change.
        reset(data)
        showSuccess('common.saveSuccess')
        notifyDataChanged()
        onSuccess()
      } else {
        const result = (await window.api.tenants.create(data)) as { id: number }
        setCreatedEntity(result)
        reset(data)
        // Point the user at the Documents tab that just appeared (create only).
        showSuccess('common.saveSuccessWithDocuments')
        notifyDataChanged()
        onSuccess()
      }
    } catch (err: unknown) {
      console.error(err)
      const errorMessage = err instanceof Error ? err.message : ''
      // Map machine-readable IPC error codes to actionable feedback: mark the offending
      // field AND raise a snackbar naming the reason (the form is long — the field alone
      // may be scrolled out of view). Unknown errors get a distinct "unexpected" message.
      if (errorMessage === 'TENANT_CODE_DUPLICATE') {
        setError('code', { type: 'manual', message: t('tenant.codeUnique') })
        showError('tenant.codeUnique')
      } else if (errorMessage === 'NATIONAL_ID_DUPLICATE') {
        setError('national_id', { type: 'manual', message: t('tenant.nationalIdUnique') })
        showError('tenant.nationalIdUnique')
      } else if (errorMessage === 'INVALID_INPUT') {
        showError('common.saveErrorValidation')
      } else {
        showError('common.saveErrorUnexpected')
      }
    }
  }

  return (
    <>
      {effectiveIsEdit && (
        <Tabs value={activeTab} onChange={(_, v) => setActiveTab(v)} sx={{ mb: 1 }}>
          <Tab label={t('common.details')} />
          <Tab label={t('tenantDetail.documents')} />
        </Tabs>
      )}
      <Box
        component="form"
        onSubmit={handleSubmit(onSubmit)}
        sx={{ mt: 1 }}
        hidden={activeTab !== 0}
      >
        <TenantFormFields
          control={control}
          errors={errors}
          isRtl={isRtl}
          isEdit={isEdit}
          tenantType={tenantType}
          phoneValue={phoneValue}
          countryCodeValue={countryCodeValue}
        />

        <Box
          sx={{
            display: 'flex',
            justifyContent: 'flex-end',
            gap: 2,
            mt: 4,
            flexDirection: isRtl ? 'row-reverse' : 'row'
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
              <Button type="submit" variant="contained" disabled={isSubmitting || !isDirty}>
                {t('common.save')}
              </Button>
            </>
          )}
        </Box>
      </Box>
      {effectiveIsEdit && activeTab === 1 && currentEntityId !== null && (
        <EntityDocumentsTab entityType="tenant" entityId={currentEntityId} />
      )}
      <GlobalSnackbar state={snack} onClose={hideSnackbar} />
    </>
  )
}
