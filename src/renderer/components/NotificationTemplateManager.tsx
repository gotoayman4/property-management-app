/**
 * INTENT: FR-SET-08 — Per-language notification template editor with live preview.
 *         Opens as a Dialog from Settings. Users can edit the message_body for each
 *         trigger type × language combination, see a live preview with sample data,
 *         and reset individual templates to defaults.
 *
 * CONSTRAINT (AGENTS.md): i18n keys only, logical CSS, theme.palette tokens, explicit dir
 *             on the portal Dialog, no console.log, no hex colors in JSX.
 * CONSTRAINT (NFR-I18N-02): All visible text via t() keys.
 * DECISION: Uses Accordion per trigger type with Tabs for language switching — compact
 *           layout that scales to 7 types × 3 languages without overwhelming the user.
 */
import {
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  Typography
} from '@mui/material'
import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useDirection } from '../hooks/useDirection'
import ConfirmDialog from './ConfirmDialog'
import { NotificationTemplateAccordion } from './NotificationTemplateAccordion'
import {
  TRIGGER_TYPES,
  type TemplateLanguage,
  type TemplateRow,
  type TriggerType
} from './notificationTemplateConfig'

interface NotificationTemplateManagerProps {
  open: boolean
  onClose: () => void
}

export default function NotificationTemplateManager({
  open,
  onClose
}: NotificationTemplateManagerProps): React.JSX.Element {
  const { t } = useTranslation()
  const isRtl = useDirection()

  const [templates, setTemplates] = useState<TemplateRow[]>([])
  const [loading, setLoading] = useState(true)
  const [expandedType, setExpandedType] = useState<TriggerType | null>('rent_due')
  const [activeLangTab, setActiveLangTab] = useState<Record<TriggerType, TemplateLanguage>>({
    rent_due: 'ar',
    overdue: 'ar',
    contract_expiring: 'ar',
    escalation_upcoming: 'ar',
    recurring_expense_due: 'ar',
    document_expiring: 'ar',
    backup_failed: 'ar'
  })
  /** Dirty edits keyed by template row ID. Only keys present here override the DB value. */
  const [edits, setEdits] = useState<Record<number, string>>({})
  /** Track which templates have unsaved changes for save button state. */
  const [dirtyIds, setDirtyIds] = useState<Set<number>>(new Set())

  /** Reset confirmation state. */
  const [resetTarget, setResetTarget] = useState<{
    triggerType: TriggerType
    language: TemplateLanguage
  } | null>(null)

  const loadTemplates = useCallback(async (): Promise<void> => {
    setLoading(true)
    try {
      const data = (await window.api.templates.list()) as TemplateRow[]
      setTemplates(data)
    } catch {
      // Silent — parent handles errors via snackbar
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (!open) return
    let cancelled = false
    async function init(): Promise<void> {
      setLoading(true)
      setEdits({})
      setDirtyIds(new Set())
      setResetTarget(null)
      try {
        const data = (await window.api.templates.list()) as TemplateRow[]
        if (!cancelled) setTemplates(data)
      } catch {
        // Silent
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    init()
    return () => {
      cancelled = true
    }
  }, [open])

  /** Group templates by trigger type for the accordion layout. */
  const grouped = useMemo(() => {
    const map = new Map<TriggerType, Map<TemplateLanguage, TemplateRow>>()
    for (const type of TRIGGER_TYPES) {
      map.set(type, new Map())
    }
    for (const tpl of templates) {
      map.get(tpl.trigger_type)?.set(tpl.language, tpl)
    }
    return map
  }, [templates])

  /** Get the effective body text for a template row (dirty edit or DB value). */
  const getEffectiveBody = useCallback(
    (tpl: TemplateRow): string =>
      dirtyIds.has(tpl.id) ? (edits[tpl.id] ?? tpl.message_body) : tpl.message_body,
    [edits, dirtyIds]
  )

  const handleBodyChange = useCallback((tplId: number, value: string): void => {
    setEdits((prev) => ({ ...prev, [tplId]: value }))
    setDirtyIds((prev) => {
      const next = new Set(prev)
      next.add(tplId)
      return next
    })
  }, [])

  const handleSave = useCallback(
    async (tplId: number): Promise<void> => {
      const body = edits[tplId]
      if (!body || !body.trim()) return
      try {
        await window.api.templates.update({ id: tplId, message_body: body.trim() })
        setDirtyIds((prev) => {
          const next = new Set(prev)
          next.delete(tplId)
          return next
        })
        await loadTemplates()
      } catch {
        // Silent — could add snackbar here
      }
    },
    [edits, loadTemplates]
  )

  const handleResetConfirm = useCallback(async (): Promise<void> => {
    if (!resetTarget) return
    try {
      await window.api.templates.resetDefaults({
        trigger_type: resetTarget.triggerType,
        language: resetTarget.language
      })
      setResetTarget(null)
      await loadTemplates()
    } catch {
      // Silent
    }
  }, [resetTarget, loadTemplates])

  return (
    <>
      <Dialog
        open={open}
        onClose={onClose}
        dir={isRtl ? 'rtl' : 'ltr'}
        maxWidth="md"
        fullWidth
        fullScreen={false}
        aria-labelledby="template-manager-title"
      >
        <DialogTitle id="template-manager-title">{t('settings.notificationTemplates')}</DialogTitle>

        <DialogContent dividers>
          {loading ? (
            <Typography color="text.secondary">{t('common.loading')}</Typography>
          ) : (
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
              {TRIGGER_TYPES.map((type) => {
                const langMap = grouped.get(type)
                const currentLang = activeLangTab[type]
                const tpl = langMap?.get(currentLang)
                return (
                  <NotificationTemplateAccordion
                    key={type}
                    type={type}
                    expanded={expandedType === type}
                    onToggle={(expanded) => setExpandedType(expanded ? type : null)}
                    currentLang={currentLang}
                    onLangChange={(lang) => setActiveLangTab((prev) => ({ ...prev, [type]: lang }))}
                    tpl={tpl}
                    effectiveBody={tpl ? getEffectiveBody(tpl) : ''}
                    isDirty={tpl ? dirtyIds.has(tpl.id) : false}
                    onBodyChange={handleBodyChange}
                    onSave={handleSave}
                    onReset={(triggerType, language) => setResetTarget({ triggerType, language })}
                  />
                )
              })}
            </Box>
          )}
        </DialogContent>

        <DialogActions sx={{ p: 2, gap: 1 }}>
          <Divider sx={{ width: '100%', mb: 1 }} />
          <Button onClick={onClose} variant="outlined">
            {t('common.close')}
          </Button>
        </DialogActions>
      </Dialog>

      {/* Reset confirmation */}
      <ConfirmDialog
        open={resetTarget !== null}
        title={t('settings.resetTemplate')}
        message={t('settings.resetTemplateConfirm')}
        confirmLabel={t('common.confirm')}
        onConfirm={handleResetConfirm}
        onCancel={() => setResetTarget(null)}
        severity="warning"
      />
    </>
  )
}
