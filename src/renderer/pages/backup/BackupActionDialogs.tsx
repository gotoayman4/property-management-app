import {
  Alert,
  Button,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  TextField,
  Typography
} from '@mui/material'
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import type { BackupRow } from './backupColumns'

interface RestoreConfirmDialogProps {
  open: boolean
  isRtl: boolean
  selectedBackup: BackupRow | null
  confirmText: string
  onConfirmTextChange: (value: string) => void
  restoring: boolean
  onClose: () => void
  onConfirm: () => void
}

/** FR-BAK-05 restore confirmation requiring the user to type "confirm". */
export function RestoreConfirmDialog({
  open,
  isRtl,
  selectedBackup,
  confirmText,
  onConfirmTextChange,
  restoring,
  onClose,
  onConfirm
}: RestoreConfirmDialogProps): ReactElement {
  const { t } = useTranslation()
  return (
    <Dialog open={open} onClose={() => !restoring && onClose()} dir={isRtl ? 'rtl' : 'ltr'}>
      <DialogTitle>{t('backup.restoreConfirmTitle')}</DialogTitle>
      <DialogContent>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
          {t('backup.restoreConfirmBody', {
            date: selectedBackup?.created_at ?? '',
            type: selectedBackup
              ? t(`backup.type.${selectedBackup.backup_type}`, selectedBackup.backup_type)
              : ''
          })}
        </Typography>
        <Alert severity="warning" sx={{ mb: 2 }}>
          {t('backup.restoreWarning')}
        </Alert>
        {selectedBackup?.backup_content === 'database-only' && (
          <Alert severity="info" sx={{ mb: 2 }}>
            {t('backup.restoreDatabaseOnlyNote')}
          </Alert>
        )}
        <TextField
          fullWidth
          label={t('backup.restoreTypeConfirm')}
          value={confirmText}
          onChange={(e) => onConfirmTextChange(e.target.value)}
          placeholder={t('backup.restoreConfirmPlaceholder')}
          slotProps={{ htmlInput: { dir: 'ltr' } }}
        />
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={restoring}>
          {t('common.cancel')}
        </Button>
        <Button
          variant="contained"
          color="warning"
          onClick={onConfirm}
          disabled={confirmText.toLowerCase() !== 'confirm' || restoring}
        >
          {restoring ? <CircularProgress size={18} color="inherit" /> : t('backup.restoreButton')}
        </Button>
      </DialogActions>
    </Dialog>
  )
}

interface VerifyResultDialogProps {
  open: boolean
  isRtl: boolean
  valid: boolean
  error?: string
  onClose: () => void
}

export function VerifyResultDialog({
  open,
  isRtl,
  valid,
  error,
  onClose
}: VerifyResultDialogProps): ReactElement {
  const { t } = useTranslation()
  return (
    <Dialog open={open} onClose={() => onClose()} dir={isRtl ? 'rtl' : 'ltr'}>
      <DialogTitle>{t('backup.verifyResult')}</DialogTitle>
      <DialogContent>
        <Alert severity={valid ? 'success' : 'error'}>
          {valid ? t('backup.verifySuccess') : error || t('backup.verifyFailed')}
        </Alert>
      </DialogContent>
      <DialogActions>
        <Button onClick={() => onClose()}>{t('common.ok')}</Button>
      </DialogActions>
    </Dialog>
  )
}

interface RestartPromptDialogProps {
  open: boolean
  isRtl: boolean
  onLater: () => void
  onRestartNow: () => void
}

export function RestartPromptDialog({
  open,
  isRtl,
  onLater,
  onRestartNow
}: RestartPromptDialogProps): ReactElement {
  const { t } = useTranslation()
  return (
    <Dialog open={open} dir={isRtl ? 'rtl' : 'ltr'}>
      <DialogTitle>{t('backup.restoreRestartTitle')}</DialogTitle>
      <DialogContent>
        <Alert severity="success">{t('backup.restoreRestartBody')}</Alert>
      </DialogContent>
      <DialogActions>
        <Button onClick={onLater}>{t('backup.restoreRestartLater')}</Button>
        <Button variant="contained" color="warning" onClick={onRestartNow}>
          {t('backup.restoreRestartButton')}
        </Button>
      </DialogActions>
    </Dialog>
  )
}
