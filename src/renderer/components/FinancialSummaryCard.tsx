import { AccountBalanceWallet, Payments, ReceiptLong } from '@mui/icons-material'
import { Card, CardContent, Grid, Stack, Typography, Chip } from '@mui/material'
import React from 'react'
import { useTranslation } from 'react-i18next'
import type { CurrencyFinancialRow, ConsolidatedSummary } from '../pages/dashboard/dashboardTypes'
import { getNumberLocale } from '../utils/formatUtils'

interface FinancialSummaryCardProps {
  loading: boolean
  financialSummary: CurrencyFinancialRow[]
  consolidatedSummary?: ConsolidatedSummary | null
  t?: ReturnType<typeof useTranslation>['t']
  i18n?: ReturnType<typeof useTranslation>['i18n']
}

export default function FinancialSummaryCard({
  loading,
  financialSummary,
  consolidatedSummary,
  t: propT,
  i18n: propI18n
}: FinancialSummaryCardProps): React.JSX.Element | null {
  const { t: hookT, i18n: hookI18n } = useTranslation()
  const t = propT || hookT
  const i18n = propI18n || hookI18n
  const locale = getNumberLocale(i18n.language)
  const fmt = (v: number): string => v.toLocaleString(locale)
  const fmtNet = (v: number): string =>
    v > 0 ? `+${v.toLocaleString(locale)}` : v.toLocaleString(locale)

  if (loading) {
    return (
      <Grid size={{ xs: 12 }}>
        <Typography variant="body2" color="text.secondary">
          {t('common.loading')}
        </Typography>
      </Grid>
    )
  }

  const renderConsolidated = (): React.ReactNode => {
    if (!consolidatedSummary) return null

    const currency = consolidatedSummary.reporting_currency

    return (
      <Grid size={{ xs: 12, sm: 6, md: 4 }}>
        <Card
          sx={{
            border: '2px solid',
            borderColor: 'primary.main',
            height: '100%',
            position: 'relative',
            overflow: 'hidden'
          }}
        >
          <CardContent>
            <Stack
              direction="row"
              sx={{ justifyContent: 'space-between', alignItems: 'center', mb: 1 }}
            >
              <Typography
                variant="overline"
                color="primary"
                sx={{ fontWeight: 700, letterSpacing: 1.2 }}
              >
                {t('dashboard.consolidated')} ({currency})
              </Typography>
              <Chip
                label={t('dashboard.consolidated')}
                size="small"
                color="primary"
                variant="outlined"
              />
            </Stack>

            <Stack spacing={0.5} sx={{ mt: 1 }}>
              <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center' }}>
                <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center' }}>
                  <Payments sx={{ fontSize: 15, color: 'success.main' }} />
                  <Typography variant="body2" color="text.secondary">
                    {t('dashboard.incomeLabel')}
                  </Typography>
                </Stack>
                <Typography variant="body2" sx={{ fontWeight: 600, color: 'success.main' }}>
                  {fmt(consolidatedSummary.total_income)}
                </Typography>
              </Stack>
              <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center' }}>
                <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center' }}>
                  <ReceiptLong sx={{ fontSize: 15, color: 'error.main' }} />
                  <Typography variant="body2" color="text.secondary">
                    {t('dashboard.expensesLabel')}
                  </Typography>
                </Stack>
                <Typography variant="body2" sx={{ fontWeight: 600, color: 'error.main' }}>
                  {fmt(consolidatedSummary.total_expenses)}
                </Typography>
              </Stack>
              <Stack
                direction="row"
                sx={{
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  pt: 0.5,
                  borderTop: '1px solid',
                  borderColor: 'divider'
                }}
              >
                <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center' }}>
                  <AccountBalanceWallet
                    sx={{
                      fontSize: 15,
                      color:
                        consolidatedSummary.total_net_profit >= 0 ? 'success.main' : 'error.main'
                    }}
                  />
                  <Typography variant="body2" color="text.secondary">
                    {t('dashboard.netBalance')}
                  </Typography>
                </Stack>
                <Typography
                  variant="body2"
                  sx={{
                    fontWeight: 700,
                    color: consolidatedSummary.total_net_profit >= 0 ? 'success.main' : 'error.main'
                  }}
                >
                  {fmtNet(consolidatedSummary.total_net_profit)}
                </Typography>
              </Stack>
            </Stack>
          </CardContent>
        </Card>
      </Grid>
    )
  }

  return (
    <>
      {financialSummary.map((row) => (
        <Grid key={row.currency} size={{ xs: 12, sm: 6, md: 4 }}>
          <Card sx={{ height: '100%' }}>
            <CardContent>
              <Typography
                variant="overline"
                color="text.secondary"
                sx={{ fontWeight: 700, letterSpacing: 1.2 }}
              >
                {row.currency} &mdash; {t('dashboard.currentMonth')}
              </Typography>
              <Stack spacing={0.5} sx={{ mt: 1 }}>
                <Stack
                  direction="row"
                  sx={{ justifyContent: 'space-between', alignItems: 'center' }}
                >
                  <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center' }}>
                    <Payments sx={{ fontSize: 15, color: 'success.main' }} />
                    <Typography variant="body2" color="text.secondary">
                      {t('dashboard.incomeLabel')}
                    </Typography>
                  </Stack>
                  <Typography variant="body2" sx={{ fontWeight: 600, color: 'success.main' }}>
                    {fmt(row.income)}
                  </Typography>
                </Stack>
                <Stack
                  direction="row"
                  sx={{ justifyContent: 'space-between', alignItems: 'center' }}
                >
                  <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center' }}>
                    <ReceiptLong sx={{ fontSize: 15, color: 'error.main' }} />
                    <Typography variant="body2" color="text.secondary">
                      {t('dashboard.expensesLabel')}
                    </Typography>
                  </Stack>
                  <Typography variant="body2" sx={{ fontWeight: 600, color: 'error.main' }}>
                    {fmt(row.expenses)}
                  </Typography>
                </Stack>
                <Stack
                  direction="row"
                  sx={{
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    pt: 0.5,
                    borderTop: '1px solid',
                    borderColor: 'divider'
                  }}
                >
                  <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center' }}>
                    <AccountBalanceWallet
                      sx={{
                        fontSize: 15,
                        color: row.netProfit >= 0 ? 'success.main' : 'error.main'
                      }}
                    />
                    <Typography variant="body2" color="text.secondary">
                      {t('dashboard.netBalance')}
                    </Typography>
                  </Stack>
                  <Typography
                    variant="body2"
                    sx={{
                      fontWeight: 700,
                      color: row.netProfit >= 0 ? 'success.main' : 'error.main'
                    }}
                  >
                    {fmtNet(row.netProfit)}
                  </Typography>
                </Stack>
              </Stack>
            </CardContent>
          </Card>
        </Grid>
      ))}
      {renderConsolidated()}
    </>
  )
}
