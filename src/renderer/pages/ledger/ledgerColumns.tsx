import { Chip, Typography } from '@mui/material'
import { GridColDef } from '@mui/x-data-grid'
import type { TFunction } from 'i18next'
import type { LedgerRow } from './ledgerTypes'

const ENTRY_TYPE_LABEL: Record<LedgerRow['entry_type'], string> = {
  income: 'typeIncome',
  expense: 'typeExpense',
  income_void: 'typeIncomeVoid',
  expense_void: 'typeExpenseVoid',
  manual_adjustment: 'typeManual'
}

export function buildLedgerColumns(t: TFunction, numberLocale: string): GridColDef[] {
  return [
    { field: 'entry_date', headerName: t('ledger.entryDate'), flex: 1.1 },
    {
      field: 'entry_type',
      headerName: t('ledger.entryType'),
      flex: 1.2,
      renderCell: (params) => {
        const row = params.row as LedgerRow
        const tone =
          row.entry_type === 'income' || row.entry_type === 'expense_void'
            ? 'success'
            : row.entry_type === 'manual_adjustment'
              ? 'default'
              : 'error'
        return (
          <Chip
            label={t(`ledger.${ENTRY_TYPE_LABEL[row.entry_type]}`)}
            color={tone}
            size="small"
            variant="outlined"
          />
        )
      }
    },
    { field: 'description', headerName: t('ledger.description'), flex: 2.5 },
    {
      field: 'debit',
      headerName: t('ledger.debit'),
      flex: 1,
      renderCell: (params) => {
        const row = params.row as LedgerRow
        return row.debit ? `${row.debit.toLocaleString(numberLocale)}` : '—'
      }
    },
    {
      field: 'credit',
      headerName: t('ledger.credit'),
      flex: 1,
      renderCell: (params) => {
        const row = params.row as LedgerRow
        return row.credit ? `${row.credit.toLocaleString(numberLocale)}` : '—'
      }
    },
    {
      field: 'running_balance',
      headerName: t('ledger.runningBalance'),
      flex: 1.3,
      renderCell: (params) => {
        const row = params.row as LedgerRow
        const color = row.running_balance >= 0 ? 'success.main' : 'error.main'
        return (
          <Typography component="span" sx={{ color, fontWeight: 600 }}>
            {row.running_balance.toLocaleString(numberLocale)} {row.currency}
          </Typography>
        )
      }
    }
  ]
}
