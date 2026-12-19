import { Delete as DeleteIcon } from '@mui/icons-material'
import { IconButton, Tooltip } from '@mui/material'
import { GridColDef } from '@mui/x-data-grid'
import type { TFunction } from 'i18next'

/** Column builders for the contract detail tabs (schedule, history, documents). */

export interface EscalationRow {
  id: number
  year_number: number
  effective_start_date: string
  rent_amount: number
  increase_percent_applied: number | null
  notes: string | null
}

export interface HistoryRow {
  id: number
  action_type: string
  previous_values_json: string | null
  changed_at: string
  changed_by_note: string | null
}

export interface DocumentRow {
  id: number
  file_name: string
  mime_type: string
  file_size: number
  description: string | null
  issue_date: string | null
  expiry_date: string | null
  uploaded_at: string
}

export function buildScheduleColumns(t: TFunction, currency: string): GridColDef[] {
  return [
    { field: 'year_number', headerName: t('contract.year'), flex: 0.7 },
    { field: 'effective_start_date', headerName: t('contract.effectiveDate'), flex: 1.2 },
    {
      field: 'rent_amount',
      headerName: t('contract.rentAmount'),
      flex: 1.2,
      renderCell: (params) =>
        `${(params.row as EscalationRow).rent_amount.toLocaleString()} ${currency}`
    },
    {
      field: 'increase_percent_applied',
      headerName: t('contract.increasePercent'),
      flex: 1,
      renderCell: (params) => {
        const val = (params.row as EscalationRow).increase_percent_applied
        return val != null ? `${val}%` : '—'
      }
    },
    {
      field: 'notes',
      headerName: t('contract.notes'),
      flex: 1.2,
      renderCell: (params) => (params.row as EscalationRow).notes ?? '—'
    }
  ]
}

export function buildHistoryColumns(t: TFunction): GridColDef[] {
  return [
    { field: 'action_type', headerName: t('contract.historyAction'), flex: 1 },
    { field: 'changed_at', headerName: t('contract.historyDate'), flex: 1.2 },
    {
      field: 'changed_by_note',
      headerName: t('contract.historyNote'),
      flex: 1.5,
      renderCell: (params) => (params.row as HistoryRow).changed_by_note ?? '—'
    },
    {
      field: 'previous_values',
      headerName: t('contract.historyPrevious'),
      flex: 2,
      renderCell: (params) => {
        const row = params.row as HistoryRow
        if (!row.previous_values_json) return '—'
        try {
          const obj = JSON.parse(row.previous_values_json) as Record<string, unknown>
          const entries = Object.entries(obj).slice(0, 3)
          return entries.map(([k, v]) => `${k}: ${String(v)}`).join(', ')
        } catch {
          return '—'
        }
      }
    }
  ]
}

export function buildDocumentColumns(
  t: TFunction,
  onDeleteDocument: (docId: number) => void
): GridColDef[] {
  return [
    { field: 'file_name', headerName: t('documents.fileName'), flex: 2 },
    { field: 'mime_type', headerName: t('documents.mimeType'), flex: 1 },
    { field: 'description', headerName: t('common.description'), flex: 1.5 },
    {
      field: 'issue_date',
      headerName: t('documents.issueDate'),
      flex: 1,
      renderCell: (params) => (params.row as DocumentRow).issue_date ?? '—'
    },
    {
      field: 'expiry_date',
      headerName: t('documents.expiryDate'),
      flex: 1,
      renderCell: (params) => (params.row as DocumentRow).expiry_date ?? '—'
    },
    { field: 'uploaded_at', headerName: t('documents.uploadedAt'), flex: 1.2 },
    {
      field: 'actions',
      headerName: t('common.actions'),
      flex: 0.8,
      sortable: false,
      renderCell: (params) => (
        <Tooltip title={t('common.delete')}>
          <IconButton
            size="small"
            color="error"
            onClick={() => onDeleteDocument((params.row as DocumentRow).id)}
            aria-label={t('common.delete')}
          >
            <DeleteIcon fontSize="small" />
          </IconButton>
        </Tooltip>
      )
    }
  ]
}
