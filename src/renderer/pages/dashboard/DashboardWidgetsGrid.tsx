import AutorenewIcon from '@mui/icons-material/Autorenew'
import ErrorOutlineIcon from '@mui/icons-material/ErrorOutlineOutlined'
import EventAvailableIcon from '@mui/icons-material/EventAvailable'
import WarningAmberIcon from '@mui/icons-material/WarningAmber'
import { Card, CardContent, Grid, Stack, Typography } from '@mui/material'
import type { TFunction } from 'i18next'
import type { ReactElement } from 'react'
import { TrendChart } from '../../components/dashboardCharts'
import DashboardWidget from '../../components/DashboardWidget'
import StandardTable from '../../components/StandardTable'
import type { SnackbarAction } from '../../hooks/useSnackbar'
import {
  docCols,
  overdueCols,
  recentActivityCols,
  recentExpenseCols,
  recentPaymentCols,
  recurringCols,
  upcomingDueCols
} from './dashboardColumns'
import type {
  ExpiringDocumentRow,
  OverdueRow,
  RecentExpenseRow,
  RecentPaymentRow,
  TrendsData,
  UpcomingDueRow,
  UpcomingRecurringRow
} from './dashboardTypes'

interface DashboardWidgetsGridProps {
  t: TFunction
  loading: boolean
  isHidden: (id: string) => boolean
  showInfoWithAction: (
    messageKey: string,
    action: SnackbarAction,
    params?: Record<string, unknown>,
    persistent?: boolean
  ) => void
  upcomingDue: UpcomingDueRow[]
  overdue: OverdueRow[]
  upcomingRecurring: UpcomingRecurringRow[]
  expiringDocs: ExpiringDocumentRow[]
  trends: TrendsData | null
  recentPayments: RecentPaymentRow[]
  recentExpenses: RecentExpenseRow[]
  recentActivities: Record<string, unknown>[]
}

/** Table and chart widget grids for the dashboard. */
export function DashboardWidgetsGrid({
  t,
  loading,
  isHidden,
  showInfoWithAction,
  upcomingDue,
  overdue,
  upcomingRecurring,
  expiringDocs,
  trends,
  recentPayments,
  recentExpenses,
  recentActivities
}: DashboardWidgetsGridProps): ReactElement {
  return (
    <>
      <Grid container spacing={3} sx={{ mb: 3 }}>
        {!isHidden('upcoming-due') && (
          <Grid size={{ xs: 12, md: 6 }}>
            <DashboardWidget widgetId="upcoming-due" showUndoSnackbar={showInfoWithAction}>
              <Stack direction="row" spacing={1} sx={{ mb: 1.5, alignItems: 'center' }}>
                <EventAvailableIcon color="primary" fontSize="small" />
                <Typography variant="h5" sx={{ fontWeight: 600 }}>
                  {t('dashboard.upcomingDue')}
                </Typography>
              </Stack>
              <StandardTable
                columns={upcomingDueCols(t)}
                rows={upcomingDue}
                loading={loading}
                emptyMessage={t('dashboard.noUpcomingDue')}
                pageSize={5}
                pageSizeOptions={[5]}
                tableId="dashboard-upcoming-due"
              />
            </DashboardWidget>
          </Grid>
        )}
        {!isHidden('overdue-payments') && (
          <Grid size={{ xs: 12, md: 6 }}>
            <DashboardWidget widgetId="overdue-payments" showUndoSnackbar={showInfoWithAction}>
              <Stack direction="row" spacing={1} sx={{ mb: 1.5, alignItems: 'center' }}>
                <ErrorOutlineIcon color="error" fontSize="small" />
                <Typography variant="h5" sx={{ fontWeight: 600 }}>
                  {t('dashboard.overdue')}
                </Typography>
              </Stack>
              <StandardTable
                columns={overdueCols(t)}
                rows={overdue}
                loading={loading}
                emptyMessage={t('dashboard.noOverdue')}
                pageSize={5}
                pageSizeOptions={[5]}
                tableId="dashboard-overdue"
              />
            </DashboardWidget>
          </Grid>
        )}
      </Grid>
      <Grid container spacing={3} sx={{ mb: 3 }}>
        {!isHidden('upcoming-recurring') && (
          <Grid size={{ xs: 12, md: 6 }}>
            <DashboardWidget widgetId="upcoming-recurring" showUndoSnackbar={showInfoWithAction}>
              <Stack direction="row" spacing={1} sx={{ mb: 1.5, alignItems: 'center' }}>
                <AutorenewIcon color="warning" fontSize="small" />
                <Typography variant="h5" sx={{ fontWeight: 600 }}>
                  {t('dashboard.upcomingRecurring')}
                </Typography>
              </Stack>
              <StandardTable
                columns={recurringCols(t)}
                rows={upcomingRecurring}
                loading={loading}
                emptyMessage={t('dashboard.noUpcomingRecurring')}
                pageSize={5}
                pageSizeOptions={[5]}
                tableId="dashboard-upcoming-recurring"
              />
            </DashboardWidget>
          </Grid>
        )}
        {!isHidden('expiring-documents') && (
          <Grid size={{ xs: 12, md: 6 }}>
            <DashboardWidget widgetId="expiring-documents" showUndoSnackbar={showInfoWithAction}>
              <Stack direction="row" spacing={1} sx={{ mb: 1.5, alignItems: 'center' }}>
                <WarningAmberIcon color="warning" fontSize="small" />
                <Typography variant="h5" sx={{ fontWeight: 600 }}>
                  {t('dashboard.expiringDocuments')}
                </Typography>
              </Stack>
              <StandardTable
                columns={docCols(t)}
                rows={expiringDocs}
                loading={loading}
                emptyMessage={t('dashboard.noExpiringDocuments')}
                pageSize={5}
                pageSizeOptions={[5]}
                tableId="dashboard-expiring-docs"
              />
            </DashboardWidget>
          </Grid>
        )}
      </Grid>
      <Grid container spacing={3}>
        {!isHidden('income-expense-trend') && (
          <Grid size={{ xs: 12, md: 6 }}>
            <DashboardWidget widgetId="income-expense-trend" showUndoSnackbar={showInfoWithAction}>
              <Typography variant="h5" sx={{ mb: 1, fontWeight: 600 }}>
                {t('dashboard.incomeExpenseTrend')}
              </Typography>
              <Card>
                <CardContent>
                  {loading ? (
                    <Typography variant="body2" color="text.secondary">
                      {t('common.loading')}
                    </Typography>
                  ) : trends ? (
                    <TrendChart trends={trends} t={t} />
                  ) : (
                    <Typography variant="body2" color="text.secondary">
                      {t('common.noData')}
                    </Typography>
                  )}
                </CardContent>
              </Card>
            </DashboardWidget>
          </Grid>
        )}
        {!isHidden('recent-payments') && (
          <Grid size={{ xs: 12, md: 6 }}>
            <DashboardWidget widgetId="recent-payments" showUndoSnackbar={showInfoWithAction}>
              <Typography variant="h5" sx={{ mb: 1, fontWeight: 600 }}>
                {t('dashboard.recentPayments')}
              </Typography>
              <StandardTable
                columns={recentPaymentCols(t)}
                rows={recentPayments}
                loading={loading}
                emptyMessage={t('dashboard.noPayments')}
                pageSize={5}
                pageSizeOptions={[5]}
                tableId="dashboard-recent-payments"
              />
            </DashboardWidget>
          </Grid>
        )}
      </Grid>
      <Grid container spacing={3} sx={{ mt: 0 }}>
        {!isHidden('recent-expenses') && (
          <Grid size={{ xs: 12, md: 6 }}>
            <DashboardWidget widgetId="recent-expenses" showUndoSnackbar={showInfoWithAction}>
              <Typography variant="h5" sx={{ mb: 1, fontWeight: 600 }}>
                {t('dashboard.recentExpenses')}
              </Typography>
              <StandardTable
                columns={recentExpenseCols(t)}
                rows={recentExpenses}
                loading={loading}
                emptyMessage={t('dashboard.noExpenses')}
                pageSize={5}
                pageSizeOptions={[5]}
                tableId="dashboard-recent-expenses"
              />
            </DashboardWidget>
          </Grid>
        )}
        {!isHidden('recent-activities') && (
          <Grid size={{ xs: 12, md: 6 }}>
            <DashboardWidget widgetId="recent-activities" showUndoSnackbar={showInfoWithAction}>
              <Typography variant="h5" sx={{ mb: 1, fontWeight: 600 }}>
                {t('dashboard.recentActivities')}
              </Typography>
              <StandardTable
                columns={recentActivityCols(t)}
                rows={recentActivities}
                loading={loading}
                emptyMessage={t('dashboard.noRecentActivities')}
                pageSize={5}
                pageSizeOptions={[5]}
                tableId="dashboard-recent-activities"
              />
            </DashboardWidget>
          </Grid>
        )}
      </Grid>
    </>
  )
}
