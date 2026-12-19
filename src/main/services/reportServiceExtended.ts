/**
 * @file reportServiceExtended — Registry of additional report builders (SRS §5.7, §14.4–§14.11).
 * INTENT: Maps extended report types to their builders while keeping each builder module small.
 */
import { Database } from 'better-sqlite3'
import type { ReportData } from './exportService/exportUtils'
import {
  buildOutstandingBalancesReport,
  buildPropertyProfitabilityReport,
  buildTenantPaymentHistoryReport
} from './reportExtendedFinancial'
import {
  buildContractExpiryReport,
  buildDocumentExpiryReport,
  buildDuesScheduleReport,
  buildRecurringScheduleReport
} from './reportExtendedOperations'
import type { ReportFilters } from './reportQueries'

export const extendedBuilders: Record<
  string,
  (db: Database, filters: ReportFilters) => ReportData
> = {
  property_profitability: buildPropertyProfitabilityReport,
  tenant_payment_history: buildTenantPaymentHistoryReport,
  outstanding_balances: buildOutstandingBalancesReport,
  contract_expiry: buildContractExpiryReport,
  recurring_schedule: buildRecurringScheduleReport,
  document_expiry: buildDocumentExpiryReport,
  dues_schedule: buildDuesScheduleReport
}
