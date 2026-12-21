import Database from 'better-sqlite3'
import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import {
  getDashboardSummary,
  getRecentPayments,
  getRecentExpenses,
  getRecentActivities,
  getUpcomingDue,
  getOverduePayments,
  getUpcomingRecurring,
  getExpiringDocuments,
  getFinancialTrends
} from '../dashboardRepository'
import { runMigrations } from '../migrations'

describe('dashboardRepository', () => {
  let db: Database.Database

  beforeEach(() => {
    db = new Database(':memory:')
    runMigrations(db)
    db.prepare(
      "INSERT OR IGNORE INTO countries (code, name, default_currency, is_active) VALUES ('US', 'United States', 'USD', 1), ('TR', 'Turkey', 'TRY', 1)"
    ).run()
  })

  afterEach(() => {
    db.close()
  })

  it('returns zeroed summary for empty database', () => {
    const summary = getDashboardSummary(db)
    expect(summary.totalProperties).toBe(0)
    expect(summary.rentedProperties).toBe(0)
    expect(summary.totalTenants).toBe(0)
    expect(summary.activeContracts).toBe(0)
    expect(summary.consolidatedSummary.total_income).toBe(0)
    expect(summary.consolidatedSummary.total_expenses).toBe(0)
  })

  it('calculates counts correctly when records exist', () => {
    db.prepare(
      "INSERT INTO properties (code, name, address, currency, status, type, country) VALUES ('P1', 'Prop 1', 'Addr', 'USD', 'rented', 'apartment', 'US')"
    ).run()
    db.prepare(
      "INSERT INTO properties (code, name, address, currency, status, type, country) VALUES ('P2', 'Prop 2', 'Addr', 'USD', 'vacant', 'apartment', 'US')"
    ).run()
    db.prepare(
      "INSERT INTO tenants (code, fullname, phone, is_active) VALUES ('T1', 'Tenant 1', '123', 1)"
    ).run()

    const summary = getDashboardSummary(db)
    expect(summary.totalProperties).toBe(2)
    expect(summary.rentedProperties).toBe(1)
    expect(summary.totalTenants).toBe(1)
  })

  it('filters metrics by country correctly', () => {
    db.prepare(
      "INSERT INTO properties (code, name, address, currency, country, status, type) VALUES ('P1', 'US Prop', 'Addr', 'USD', 'US', 'rented', 'apartment')"
    ).run()
    db.prepare(
      "INSERT INTO properties (code, name, address, currency, country, status, type) VALUES ('P2', 'TR Prop', 'Addr', 'TRY', 'TR', 'rented', 'apartment')"
    ).run()

    const usSummary = getDashboardSummary(db, 'US')
    expect(usSummary.totalProperties).toBe(1)

    const trSummary = getDashboardSummary(db, 'TR')
    expect(trSummary.totalProperties).toBe(1)
  })

  it('returns recent payments and expenses arrays', () => {
    expect(getRecentPayments(db)).toBeInstanceOf(Array)
    expect(getRecentExpenses(db)).toBeInstanceOf(Array)
    expect(getUpcomingDue(db)).toBeInstanceOf(Array)
    expect(getOverduePayments(db)).toBeInstanceOf(Array)
    expect(getUpcomingRecurring(db)).toBeInstanceOf(Array)
    expect(getExpiringDocuments(db)).toBeInstanceOf(Array)
  })

  it('returns 12-month financial trend structure', () => {
    const trends = getFinancialTrends(db)
    expect(trends.income).toBeInstanceOf(Array)
    expect(trends.expense).toBeInstanceOf(Array)
    expect(trends.startDate).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    expect(trends.endDate).toMatch(/^\d{4}-\d{2}-\d{2}$/)
  })

  it('summary aggregates only current-month payments and expenses', () => {
    const pad = (n: number): string => String(n).padStart(2, '0')
    const fmt = (d: Date): string =>
      `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
    const now = new Date()
    const currentStart = fmt(new Date(now.getFullYear(), now.getMonth(), 1))
    const nextStart = fmt(new Date(now.getFullYear(), now.getMonth() + 1, 1))
    const previousMonth = fmt(new Date(now.getFullYear(), now.getMonth(), 0))

    const usProp = db
      .prepare(
        "INSERT INTO properties (code, name, address, currency, status, type, country) VALUES ('P1', 'US Prop', 'Addr', 'USD', 'rented', 'apartment', 'US')"
      )
      .run().lastInsertRowid
    const trProp = db
      .prepare(
        "INSERT INTO properties (code, name, address, currency, status, type, country) VALUES ('P2', 'TR Prop', 'Addr', 'TRY', 'rented', 'apartment', 'TR')"
      )
      .run().lastInsertRowid

    const insertPayment = db.prepare(
      `INSERT INTO payments (property_id, payment_type, payment_date, amount, currency, receipt_number, is_voided)
       VALUES (?, 'rent', ?, ?, ?, ?, ?)`
    )
    insertPayment.run(usProp, previousMonth, 1000, 'USD', 'R-PREV', 0)
    insertPayment.run(usProp, currentStart, 40, 'USD', 'R-CUR', 0)
    insertPayment.run(usProp, nextStart, 700, 'USD', 'R-NEXT', 0)
    insertPayment.run(usProp, currentStart, 999, 'USD', 'R-VOID', 1)
    insertPayment.run(trProp, currentStart, 200, 'TRY', 'R-TR', 0)

    const categoryId = (
      db.prepare('SELECT id FROM expense_categories ORDER BY id LIMIT 1').get() as { id: number }
    ).id
    const insertExpense = db.prepare(
      `INSERT INTO expenses (property_id, category_id, expense_date, amount, currency, is_voided)
       VALUES (?, ?, ?, ?, ?, ?)`
    )
    insertExpense.run(usProp, categoryId, previousMonth, 500, 'USD', 0)
    insertExpense.run(usProp, categoryId, currentStart, 15, 'USD', 0)
    insertExpense.run(usProp, categoryId, nextStart, 300, 'USD', 0)

    const all = getDashboardSummary(db)
    const usd = all.financialSummary.find((row) => row.currency === 'USD')
    expect(usd).toMatchObject({ income: 40, expenses: 15, netProfit: 25 })
    expect(all.consolidatedSummary.total_income).toBe(240)
    expect(all.consolidatedSummary.total_expenses).toBe(15)
    expect(all.consolidatedSummary.total_net_profit).toBe(225)

    const usOnly = getDashboardSummary(db, 'US')
    const usUsd = usOnly.financialSummary.find((row) => row.currency === 'USD')
    expect(usUsd).toMatchObject({ income: 40, expenses: 15, netProfit: 25 })
    expect(usOnly.financialSummary.find((row) => row.currency === 'TRY')).toBeUndefined()
  })

  it('recent activities merges the newest 10 rows across sources in descending order', () => {
    const propId = db
      .prepare(
        "INSERT INTO properties (code, name, address, currency, status, type, country, created_at) VALUES ('P1', 'Prop', 'Addr', 'USD', 'rented', 'apartment', 'US', '2026-01-01 00:00:00')"
      )
      .run().lastInsertRowid
    const tenantId = db
      .prepare(
        "INSERT INTO tenants (code, fullname, phone, is_active, created_at) VALUES ('T1', 'Tenant', '123', 1, '2026-01-02 00:00:00')"
      )
      .run().lastInsertRowid
    db.prepare(
      `INSERT INTO contracts (contract_number, property_id, tenant_id, start_date, end_date, rent_amount, currency, created_at)
       VALUES ('C1', ?, ?, '2026-01-01', '2026-12-31', 500, 'USD', '2026-01-03 00:00:00')`
    ).run(propId, tenantId)

    const paymentIds: number[] = []
    const insertPayment = db.prepare(
      `INSERT INTO payments (property_id, payment_type, payment_date, amount, currency, receipt_number, is_voided, created_at)
       VALUES (?, 'rent', '2026-02-01', 10, 'USD', ?, 0, ?)`
    )
    for (let i = 0; i < 12; i++) {
      const stamp = `2026-02-01 00:00:${String(i).padStart(2, '0')}`
      const info = insertPayment.run(propId, `R-${i}`, stamp)
      paymentIds.push(Number(info.lastInsertRowid))
    }

    const categoryId = (
      db.prepare('SELECT id FROM expense_categories ORDER BY id LIMIT 1').get() as { id: number }
    ).id
    const insertExpense = db.prepare(
      `INSERT INTO expenses (property_id, category_id, expense_date, amount, currency, is_voided, created_at)
       VALUES (?, ?, '2026-02-01', 5, 'USD', 0, ?)`
    )
    insertExpense.run(propId, categoryId, '2026-02-01 00:00:20')
    insertExpense.run(propId, categoryId, '2026-02-01 00:00:21')

    const rows = getRecentActivities(db) as Array<{
      id: number
      entity_type: string
      created_at: string
    }>
    expect(rows).toHaveLength(10)
    expect(rows.map((r) => r.entity_type)).toEqual([
      'expense',
      'expense',
      'payment',
      'payment',
      'payment',
      'payment',
      'payment',
      'payment',
      'payment',
      'payment'
    ])
    expect(rows.map((r) => r.created_at)).toEqual([
      '2026-02-01 00:00:21',
      '2026-02-01 00:00:20',
      '2026-02-01 00:00:11',
      '2026-02-01 00:00:10',
      '2026-02-01 00:00:09',
      '2026-02-01 00:00:08',
      '2026-02-01 00:00:07',
      '2026-02-01 00:00:06',
      '2026-02-01 00:00:05',
      '2026-02-01 00:00:04'
    ])
    const returnedIds = new Set(rows.filter((r) => r.entity_type === 'payment').map((r) => r.id))
    for (const oldId of paymentIds.slice(0, 4)) {
      expect(returnedIds.has(oldId)).toBe(false)
    }
  })
})
