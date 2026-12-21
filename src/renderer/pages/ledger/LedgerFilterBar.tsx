import {
  Button,
  FormControl,
  Grid,
  InputLabel,
  MenuItem,
  Paper,
  Select,
  TextField
} from '@mui/material'
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import type { Property } from './ledgerTypes'

interface LedgerFilterBarProps {
  properties: Property[]
  selectedPropertyId: number | null
  onPropertyChange: (id: number | null) => void
  fromDate: string
  onFromDateChange: (value: string) => void
  toDate: string
  onToDateChange: (value: string) => void
  onClearFilters: () => void
}

/** Property + date-range filter bar for the Ledger screen. */
export function LedgerFilterBar({
  properties,
  selectedPropertyId,
  onPropertyChange,
  fromDate,
  onFromDateChange,
  toDate,
  onToDateChange,
  onClearFilters
}: LedgerFilterBarProps): ReactElement {
  const { t } = useTranslation()

  return (
    <Paper
      elevation={1}
      sx={{ p: 2, mb: 3, borderRadius: 3, border: '1px solid', borderColor: 'divider' }}
    >
      <Grid container spacing={2} sx={{ alignItems: 'center' }}>
        <Grid size={{ xs: 12, sm: 4 }}>
          <FormControl fullWidth>
            <InputLabel id="ledger-property-label">{t('common.property')}</InputLabel>
            <Select
              labelId="ledger-property-label"
              label={t('common.property')}
              value={selectedPropertyId != null ? String(selectedPropertyId) : ''}
              onChange={(e) => {
                const raw = e.target.value as string
                onPropertyChange(raw === '' ? null : Number(raw))
              }}
            >
              <MenuItem value="" disabled>
                {t('ledger.selectProperty')}
              </MenuItem>
              {properties.map((p) => (
                <MenuItem key={p.id} value={p.id}>
                  {p.name} ({p.code})
                </MenuItem>
              ))}
            </Select>
          </FormControl>
        </Grid>
        <Grid size={{ xs: 6, sm: 3 }}>
          <TextField
            label={t('common.fromDate')}
            type="date"
            value={fromDate}
            onChange={(e) => onFromDateChange(e.target.value)}
            fullWidth
            slotProps={{ inputLabel: { shrink: true } }}
          />
        </Grid>
        <Grid size={{ xs: 6, sm: 3 }}>
          <TextField
            label={t('common.toDate')}
            type="date"
            value={toDate}
            onChange={(e) => onToDateChange(e.target.value)}
            fullWidth
            slotProps={{ inputLabel: { shrink: true } }}
          />
        </Grid>
        <Grid size={{ xs: 12, sm: 2 }}>
          <Button variant="outlined" fullWidth onClick={onClearFilters}>
            {t('common.clearFilters')}
          </Button>
        </Grid>
      </Grid>
    </Paper>
  )
}
