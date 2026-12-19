import CheckCircleIcon from '@mui/icons-material/CheckCircle'
import EditIcon from '@mui/icons-material/Edit'
import RemoveCircleIcon from '@mui/icons-material/RemoveCircle'
import {
  Box,
  Button,
  Card,
  CardContent,
  Grid,
  IconButton,
  TextField,
  Tooltip,
  Typography
} from '@mui/material'
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { getLocalizedCountryName } from '../utils/countryUtils'

export interface CountryRow {
  id: number
  code: string
  name: string
  default_currency: string
  is_active: number
}

export interface CountryEditDraft {
  id: number
  name: string
  default_currency: string
}

interface CountryManagerRowProps {
  country: CountryRow
  isDefault: boolean
  editing: CountryEditDraft | null
  onEditDraftChange: (draft: CountryEditDraft) => void
  onStartEdit: (country: CountryRow) => void
  onSaveEdit: () => void
  onCancelEdit: () => void
  onDeactivate: (code: string) => void
  onDeactivateReset: () => void
}

/** One country card row in the country manager's list. */
export function CountryManagerRow({
  country,
  isDefault,
  editing,
  onEditDraftChange,
  onStartEdit,
  onSaveEdit,
  onCancelEdit,
  onDeactivate,
  onDeactivateReset
}: CountryManagerRowProps): ReactElement {
  const { t, i18n } = useTranslation()
  const isEditing = editing !== null
  return (
    <Card
      key={country.id}
      variant="outlined"
      sx={{
        opacity: country.is_active ? 1 : 0.55,
        borderColor: isDefault ? 'primary.main' : undefined
      }}
    >
      <CardContent sx={{ p: 2, '&:last-child': { pb: 2 } }}>
        <Grid container spacing={1} sx={{ alignItems: 'center' }}>
          {/* Code + default badge */}
          <Grid size={{ xs: 12, sm: 2 }}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
              <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
                {country.code}
              </Typography>
              {isDefault && (
                <Tooltip title={t('countries.defaultCountryLabel')}>
                  <CheckCircleIcon color="primary" fontSize="small" />
                </Tooltip>
              )}
            </Box>
          </Grid>

          {/* Name */}
          <Grid size={{ xs: 12, sm: 4 }}>
            {isEditing ? (
              <TextField
                fullWidth
                size="small"
                value={editing.name}
                onChange={(e) => editing && onEditDraftChange({ ...editing, name: e.target.value })}
                label={t('countries.name')}
              />
            ) : (
              <Typography variant="body2">
                {getLocalizedCountryName(country.code, i18n.language, country.name)}
              </Typography>
            )}
          </Grid>

          {/* Default Currency */}
          <Grid size={{ xs: 12, sm: 3 }}>
            {isEditing ? (
              <TextField
                fullWidth
                size="small"
                value={editing.default_currency}
                onChange={(e) =>
                  editing && onEditDraftChange({ ...editing, default_currency: e.target.value })
                }
                label={t('countries.defaultCurrency')}
              />
            ) : (
              <Typography variant="body2" color="text.secondary">
                {country.default_currency}
              </Typography>
            )}
          </Grid>

          {/* Active badge */}
          <Grid size={{ xs: 6, sm: 1.5 }}>
            <Typography
              variant="caption"
              color={country.is_active ? 'success.main' : 'text.disabled'}
            >
              {country.is_active ? t('countries.active') : t('countries.inactive')}
            </Typography>
          </Grid>

          {/* Actions */}
          <Grid
            size={{ xs: 6, sm: 1.5 }}
            sx={{ display: 'flex', justifyContent: 'flex-end', gap: 0.5 }}
          >
            {isEditing ? (
              <>
                <Button size="small" variant="contained" onClick={onSaveEdit}>
                  {t('common.save')}
                </Button>
                <Button size="small" onClick={onCancelEdit}>
                  {t('common.cancel')}
                </Button>
              </>
            ) : (
              <>
                <Tooltip title={t('common.edit')}>
                  <IconButton
                    size="small"
                    color="primary"
                    aria-label={t('common.edit')}
                    onClick={() => onStartEdit(country)}
                  >
                    <EditIcon fontSize="small" />
                  </IconButton>
                </Tooltip>
                {country.is_active ? (
                  <Tooltip title={t('common.deactivate')}>
                    <IconButton
                      size="small"
                      color="error"
                      aria-label={t('common.deactivate')}
                      onClick={() => {
                        onDeactivate(country.code)
                        onDeactivateReset()
                      }}
                    >
                      <RemoveCircleIcon fontSize="small" />
                    </IconButton>
                  </Tooltip>
                ) : null}
              </>
            )}
          </Grid>
        </Grid>
      </CardContent>
    </Card>
  )
}
