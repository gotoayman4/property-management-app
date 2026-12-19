import {
  Block as BlockIcon,
  Delete as DeleteIcon,
  Edit as EditIcon,
  Autorenew as RenewIcon,
  Visibility as ViewIcon,
  Warning as WarningIcon
} from '@mui/icons-material'
import { Box, Chip, IconButton, Link, Tooltip } from '@mui/material'
import { GridColDef } from '@mui/x-data-grid'
import type { TFunction } from 'i18next'
import { daysUntil } from '../../utils/dateUtils'

export interface Contract {
  id: number
  contract_number: string
  property_id: number
  property_name: string
  property_code: string
  tenant_id: number
  tenant_fullname: string
  tenant_code: string
  start_date: string
  end_date: string
  rent_amount: number
  currency: string
  payment_frequency: 'monthly' | 'quarterly' | 'every_4_months' | 'semi-annual' | 'annual'
  security_deposit: number
  status: 'draft' | 'active' | 'expired' | 'renewing' | 'cancelled'
  contract_term_years: number
  has_variable_escalation: number
  auto_renew: number
  notes?: string
}

interface ContractColumnHandlers {
  navigate: (path: string) => void
  reminderDays: number
  onEdit: (contract: Contract) => void
  onTerminate: (id: number) => void
  onRenew: (contract: Contract) => void
  onDelete: (id: number) => void
}

const getStatusColor = (status: string): 'success' | 'warning' | 'error' | 'default' => {
  switch (status) {
    case 'active':
      return 'success'
    case 'draft':
      return 'warning'
    case 'expired':
      return 'error'
    case 'cancelled':
      return 'error'
    default:
      return 'default'
  }
}

export function buildContractColumns(
  t: TFunction,
  { navigate, reminderDays, onEdit, onTerminate, onRenew, onDelete }: ContractColumnHandlers
): GridColDef[] {
  return [
    {
      field: 'contract_number',
      headerName: t('contract.contractNumber'),
      flex: 1.2,
      renderCell: (params) => {
        const row = params.row as Contract
        return (
          <Link
            component="button"
            variant="body2"
            onClick={() => navigate(`/contracts/${row.id}`)}
            sx={{ cursor: 'pointer', textAlign: 'start' }}
          >
            {row.contract_number}
          </Link>
        )
      }
    },
    {
      field: 'property_name',
      headerName: t('sidebar.properties'),
      flex: 1.5
    },
    {
      field: 'tenant_fullname',
      headerName: t('sidebar.tenants'),
      flex: 1.5
    },
    {
      field: 'duration',
      headerName: `${t('contract.startDate')} - ${t('contract.endDate')}`,
      flex: 2.4,
      renderCell: (params) => {
        const row = params.row as Contract
        // Proximity cue only makes sense for live/expired contracts (BR: renewable statuses).
        const showCue = row.status === 'active' || row.status === 'expired'
        const days = daysUntil(row.end_date)
        const isPastDue = showCue && days < 0
        const isExpiringSoon = showCue && days >= 0 && days <= reminderDays
        return (
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, flexWrap: 'wrap' }}>
            <Box component="span">{`${row.start_date} / ${row.end_date}`}</Box>
            {isPastDue && (
              <Chip
                icon={<WarningIcon fontSize="small" />}
                label={t('contract.pastDue')}
                color="error"
                size="small"
                variant="outlined"
              />
            )}
            {isExpiringSoon && (
              <Chip
                icon={<WarningIcon fontSize="small" />}
                label={t('contract.expiresInDays', { days })}
                color="warning"
                size="small"
                variant="outlined"
              />
            )}
            {row.auto_renew === 1 && (
              <Tooltip title={t('contract.autoRenewBadge')}>
                <Chip
                  icon={<RenewIcon fontSize="small" />}
                  label={t('contract.auto')}
                  color="info"
                  size="small"
                  variant="outlined"
                />
              </Tooltip>
            )}
          </Box>
        )
      }
    },
    {
      field: 'rent_amount',
      headerName: t('contract.rentAmount'),
      flex: 1.3,
      renderCell: (params) => {
        const row = params.row as Contract
        return `${row.rent_amount.toLocaleString()} ${row.currency} (${t(
          `contract.${row.payment_frequency}`
        )})`
      }
    },
    {
      field: 'status',
      headerName: t('contract.status'),
      flex: 1,
      renderCell: (params) => {
        const row = params.row as Contract
        return (
          <Chip
            label={t(`contract.${row.status}`)}
            color={getStatusColor(row.status)}
            size="small"
            variant="outlined"
          />
        )
      }
    },
    {
      field: 'actions',
      headerName: t('common.actions'),
      flex: 1.5,
      sortable: false,
      renderCell: (params) => {
        const row = params.row as Contract
        return (
          <Box sx={{ display: 'flex', gap: 0.5 }}>
            <Tooltip title={t('common.view')}>
              <IconButton
                size="small"
                color="primary"
                onClick={() => navigate(`/contracts/${row.id}`)}
                aria-label={t('common.view')}
              >
                <ViewIcon fontSize="small" />
              </IconButton>
            </Tooltip>
            <Tooltip title={t('common.edit')}>
              <IconButton
                size="small"
                color="primary"
                onClick={() => onEdit(row)}
                aria-label={t('common.edit')}
              >
                <EditIcon fontSize="small" />
              </IconButton>
            </Tooltip>
            {row.status === 'active' && (
              <Tooltip title={t('contract.terminate')}>
                <IconButton
                  size="small"
                  color="warning"
                  onClick={() => onTerminate(row.id)}
                  aria-label={t('contract.terminate')}
                >
                  <BlockIcon fontSize="small" />
                </IconButton>
              </Tooltip>
            )}
            {(row.status === 'active' || row.status === 'expired') && (
              <Tooltip title={t('contract.renew')}>
                <IconButton
                  size="small"
                  color="primary"
                  onClick={() => onRenew(row)}
                  aria-label={t('contract.renew')}
                >
                  <RenewIcon fontSize="small" />
                </IconButton>
              </Tooltip>
            )}
            <Tooltip title={t('common.delete')}>
              <IconButton
                size="small"
                color="error"
                onClick={() => onDelete(row.id)}
                aria-label={t('common.delete')}
              >
                <DeleteIcon fontSize="small" />
              </IconButton>
            </Tooltip>
          </Box>
        )
      }
    }
  ]
}
