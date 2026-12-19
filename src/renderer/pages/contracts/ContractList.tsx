import { Add as AddIcon, Description as DescriptionIcon } from '@mui/icons-material'
import { Box, Button } from '@mui/material'
import React, { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'
import ConfirmDialog from '../../components/ConfirmDialog'
import GlobalSnackbar from '../../components/GlobalSnackbar'
import PageHeader from '../../components/PageHeader'
import StandardDialog from '../../components/StandardDialog'
import StandardTable from '../../components/StandardTable'
import { useFetch } from '../../hooks/useFetch'
import { useSnackbar } from '../../hooks/useSnackbar'
import { daysUntil } from '../../utils/dateUtils'
import DuesReviewDialog from '../dues/DuesReviewDialog'
import { ContractForm } from './ContractForm'
import { buildContractColumns, type Contract } from './contractListColumns'
import { ContractRenewalForm } from './ContractRenewalForm'
import type { RenewalSourceContract, RenewalSourceScheduleRow } from './contractRenewalSchema'

/** Tracks which destructive action is pending confirmation. */
type PendingAction = { id: number; kind: 'terminate' | 'delete' } | null

export function ContractList(): React.ReactElement {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { snack, showError, showSuccess, hideSnackbar } = useSnackbar()
  const [openDialog, setOpenDialog] = useState<boolean>(false)
  const [selectedContract, setSelectedContract] = useState<Contract | null>(null)
  const [pendingAction, setPendingAction] = useState<PendingAction>(null)
  const [renewalSource, setRenewalSource] = useState<{
    contract: RenewalSourceContract
    schedule: RenewalSourceScheduleRow[]
  } | null>(null)
  // Contract whose freshly-generated dues should be reviewed (opened for backdated contracts).
  const [reviewContractId, setReviewContractId] = useState<number | null>(null)

  const fetchContracts = useCallback(() => window.api.contracts.list(), [])

  const { data, loading, error, refetch } = useFetch(fetchContracts)
  const contracts = data ?? []

  // Expiry-cue window — mirrors the notification evaluator's contract-end reminder setting.
  const [reminderDays, setReminderDays] = useState<number>(30)
  useEffect(() => {
    window.api.settings
      .get()
      .then((data) => {
        const days = (data as { reminder_days_before_contract_end?: number } | null)
          ?.reminder_days_before_contract_end
        if (typeof days === 'number' && days > 0) setReminderDays(days)
      })
      .catch(() => {
        /* keep the 30-day default on failure */
      })
  }, [])

  const handleAddClick = (): void => {
    setSelectedContract(null)
    setOpenDialog(true)
  }

  const handleEditClick = (contract: Contract): void => {
    setSelectedContract(contract)
    setOpenDialog(true)
  }

  const handleTerminateClick = (id: number): void => {
    setPendingAction({ id, kind: 'terminate' })
  }

  const handleDeleteClick = (id: number): void => {
    setPendingAction({ id, kind: 'delete' })
  }

  // INTENT: Fetch the full contract detail (including escalation schedule) and open the
  //         renewal dialog. The list row only has summary fields; the renewal form needs the
  //         schedule too so it can pre-fill the variable-escalation editor.
  const handleRenewClick = async (contract: Contract): Promise<void> => {
    try {
      const detail = (await window.api.contracts.getDetail(contract.id)) as {
        contract: RenewalSourceContract
        schedule: RenewalSourceScheduleRow[]
      }
      setRenewalSource({ contract: detail.contract, schedule: detail.schedule })
    } catch (err) {
      console.error(err)
      showError('common.error')
    }
  }

  const confirmAction = async (): Promise<void> => {
    if (!pendingAction) return
    const { id, kind } = pendingAction
    setPendingAction(null)
    try {
      if (kind === 'terminate') {
        await window.api.contracts.terminate({ id })
        showSuccess('common.saveSuccess')
      } else {
        await window.api.contracts.delete(id)
        showSuccess('common.deleteSuccess')
      }
      refetch()
    } catch (err) {
      console.error(err)
      showError('common.deleteError')
    }
  }

  const columns = buildContractColumns(t, {
    navigate,
    reminderDays,
    onEdit: handleEditClick,
    onTerminate: handleTerminateClick,
    onRenew: handleRenewClick,
    onDelete: handleDeleteClick
  })

  return (
    <Box sx={{ py: 3, px: 4 }}>
      <PageHeader
        icon={<DescriptionIcon />}
        title={t('contract.title')}
        action={
          <Button
            variant="contained"
            startIcon={<AddIcon />}
            onClick={handleAddClick}
            sx={{ px: 3, py: 1, borderRadius: 2 }}
          >
            {t('contract.add')}
          </Button>
        }
      />

      <StandardTable
        columns={columns}
        rows={contracts}
        loading={loading}
        error={error ?? undefined}
        onRetry={refetch}
        emptyMessage={t('contract.noContracts')}
        tableId="contract-list"
      />

      <StandardDialog
        open={openDialog}
        onClose={() => {
          setOpenDialog(false)
          refetch()
        }}
        title={selectedContract ? t('contract.editTitle') : t('contract.add')}
        maxWidth="lg"
      >
        <ContractForm
          contract={selectedContract}
          onSuccess={(info) => {
            refetch()
            // Backdated contracts materialize historical dues — offer the review/settle step.
            if (info && daysUntil(info.startDate) < 0) {
              setReviewContractId(info.id)
            }
          }}
          onCancel={() => {
            setOpenDialog(false)
            refetch()
          }}
        />
      </StandardDialog>

      {/* Review of generated dues for a newly-saved backdated contract */}
      {reviewContractId != null && (
        <DuesReviewDialog
          open
          contractId={reviewContractId}
          onClose={() => setReviewContractId(null)}
          onSuccess={showSuccess}
          onError={showError}
        />
      )}

      {/* Renewal dialog */}
      {renewalSource && (
        <StandardDialog
          open
          onClose={() => setRenewalSource(null)}
          title={t('contract.renewTitle')}
          maxWidth="lg"
        >
          <ContractRenewalForm
            sourceContract={renewalSource.contract}
            sourceSchedule={renewalSource.schedule}
            onSuccess={() => {
              setRenewalSource(null)
              refetch()
              showSuccess('contract.renewSuccess')
            }}
            onCancel={() => setRenewalSource(null)}
          />
        </StandardDialog>
      )}

      {/* Terminate / delete confirmation */}
      <ConfirmDialog
        open={pendingAction !== null}
        title={
          pendingAction?.kind === 'terminate'
            ? t('contract.terminateConfirm')
            : t('common.confirmDelete')
        }
        message={
          pendingAction?.kind === 'terminate'
            ? t('contract.terminateConfirm')
            : t('common.confirmDelete')
        }
        confirmLabel={
          pendingAction?.kind === 'terminate' ? t('contract.terminate') : t('common.delete')
        }
        severity={pendingAction?.kind === 'terminate' ? 'warning' : 'error'}
        onConfirm={confirmAction}
        onCancel={() => setPendingAction(null)}
      />

      <GlobalSnackbar state={snack} onClose={hideSnackbar} />
    </Box>
  )
}
