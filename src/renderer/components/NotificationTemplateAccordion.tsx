import RestartAltIcon from '@mui/icons-material/RestartAlt'
import SaveIcon from '@mui/icons-material/Save'
import {
  Accordion,
  AccordionDetails,
  AccordionSummary,
  Box,
  Button,
  Chip,
  IconButton,
  Paper,
  Tab,
  Tabs,
  Tooltip,
  Typography
} from '@mui/material'
import type { ChangeEvent, ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import {
  AVAILABLE_VARS,
  LANGUAGES,
  SAMPLE_DATA,
  renderPreview,
  type TemplateLanguage,
  type TemplateRow,
  type TriggerType
} from './notificationTemplateConfig'

interface NotificationTemplateAccordionProps {
  type: TriggerType
  expanded: boolean
  onToggle: (expanded: boolean) => void
  currentLang: TemplateLanguage
  onLangChange: (lang: TemplateLanguage) => void
  tpl: TemplateRow | undefined
  effectiveBody: string
  isDirty: boolean
  onBodyChange: (tplId: number, value: string) => void
  onSave: (tplId: number) => void
  onReset: (triggerType: TriggerType, language: TemplateLanguage) => void
}

/** Single trigger-type accordion with language tabs, edit body, variables, and live preview. */
export function NotificationTemplateAccordion({
  type,
  expanded,
  onToggle,
  currentLang,
  onLangChange,
  tpl,
  effectiveBody,
  isDirty,
  onBodyChange,
  onSave,
  onReset
}: NotificationTemplateAccordionProps): ReactElement {
  const { t } = useTranslation()
  const isExpanded = expanded
  const sampleVars = SAMPLE_DATA[type]
  const availableVars = AVAILABLE_VARS[type]
  return (
    <Accordion
      key={type}
      expanded={isExpanded}
      onChange={(_, expanded) => onToggle(expanded)}
      disableGutters
    >
      <AccordionSummary>
        <Typography variant="subtitle1" sx={{ fontWeight: 600 }}>
          {t(`notifications.type.${type}`)}
        </Typography>
      </AccordionSummary>

      <AccordionDetails>
        {/* Language Tabs */}
        <Tabs
          value={LANGUAGES.indexOf(currentLang)}
          onChange={(_, idx) => onLangChange(LANGUAGES[idx])}
          sx={{ mb: 2, minHeight: 36 }}
        >
          <Tab label={t('settings.langAr')} sx={{ minHeight: 36, py: 0 }} />
          <Tab label={t('settings.langEn')} sx={{ minHeight: 36, py: 0 }} />
          <Tab label={t('settings.langTr')} sx={{ minHeight: 36, py: 0 }} />
        </Tabs>

        {tpl ? (
          <Box
            sx={{
              display: 'flex',
              flexDirection: 'column',
              gap: 2
            }}
          >
            {/* Editable message body */}
            <Box
              component="textarea"
              value={effectiveBody}
              onChange={(e: ChangeEvent<HTMLTextAreaElement>) =>
                onBodyChange(tpl.id, e.target.value)
              }
              rows={3}
              dir={currentLang === 'ar' ? 'rtl' : 'ltr'}
              sx={{
                width: '100%',
                fontFamily:
                  currentLang === 'ar' ? "'Tajawal', 'Cairo', system-ui" : "'Inter', system-ui",
                fontSize: '0.95rem',
                lineHeight: 1.6,
                p: 1.5,
                border: '1px solid',
                borderColor: 'divider',
                borderRadius: 1,
                resize: 'vertical',
                bgcolor: 'background.paper',
                color: 'text.primary',
                '&:focus': {
                  outline: 'none',
                  borderColor: 'primary.main'
                }
              }}
              aria-label={t('settings.templateBody')}
            />

            {/* Save + Reset buttons */}
            <Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
              <Button
                size="small"
                variant="contained"
                startIcon={<SaveIcon />}
                disabled={!isDirty || !effectiveBody.trim()}
                onClick={() => onSave(tpl.id)}
              >
                {t('common.save')}
              </Button>
              <Tooltip title={t('settings.resetTemplate')}>
                <IconButton size="small" color="warning" onClick={() => onReset(type, currentLang)}>
                  <RestartAltIcon fontSize="small" />
                </IconButton>
              </Tooltip>
            </Box>

            {/* Available variables */}
            <Box>
              <Typography
                variant="caption"
                color="text.secondary"
                sx={{ mb: 0.5, display: 'block' }}
              >
                {t('settings.templateVariables')}
              </Typography>
              <Box sx={{ display: 'flex', gap: 0.5, flexWrap: 'wrap' }}>
                {availableVars.map((v) => (
                  <Chip
                    key={v}
                    label={`{${v}}`}
                    size="small"
                    variant="outlined"
                    onClick={() => {
                      const textarea = document.querySelector(
                        `[aria-label="${t('settings.templateBody')}"]`
                      ) as HTMLTextAreaElement | null
                      if (textarea) {
                        const pos = textarea.selectionStart || effectiveBody.length
                        const newVal =
                          effectiveBody.slice(0, pos) + `{${v}}` + effectiveBody.slice(pos)
                        onBodyChange(tpl.id, newVal)
                      }
                    }}
                    sx={{ cursor: 'pointer' }}
                  />
                ))}
              </Box>
            </Box>

            {/* Live Preview */}
            <Box>
              <Typography
                variant="caption"
                color="text.secondary"
                sx={{ mb: 0.5, display: 'block' }}
              >
                {t('settings.templatePreview')}
              </Typography>
              <Paper
                variant="outlined"
                sx={{
                  p: 1.5,
                  bgcolor: 'action.hover',
                  fontFamily:
                    currentLang === 'ar' ? "'Tajawal', 'Cairo', system-ui" : "'Inter', system-ui",
                  fontSize: '0.95rem',
                  lineHeight: 1.6,
                  direction: currentLang === 'ar' ? 'rtl' : 'ltr'
                }}
              >
                {renderPreview(effectiveBody, sampleVars)}
              </Paper>
            </Box>
          </Box>
        ) : (
          <Typography color="text.secondary" sx={{ fontStyle: 'italic' }}>
            {t('common.loading')}
          </Typography>
        )}
      </AccordionDetails>
    </Accordion>
  )
}
