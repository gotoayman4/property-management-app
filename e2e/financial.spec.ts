/**
 * @file financial.spec.ts — Critical-flow E2E: property → tenant → payment → ledger.
 *
 * INTENT: Verify the core financial pipeline works end-to-end in both RTL (Arabic) and
 *         LTR (English). Creates the minimum data needed (one property, one tenant, one
 *         payment) then asserts the ledger reflects the recorded amount.
 *
 * CONSTRAINTS:
 *   - AGENTS.md: dual-direction coverage mandatory — both ar-rtl and en-ltr projects
 *     run the same test body.
 *   - Each test launches a fresh Electron instance (clean database), so no shared state.
 *   - Playwright auto-waits on role+name locators; no arbitrary sleeps.
 *
 * CAVEAT: The app must be built before running (`npm run build`). These tests exercise
 *         the full stack: renderer UI → IPC → SQLite → IPC → renderer update.
 */

import { test, expect, type ElectronApplication, type Page } from '@playwright/test'
import { launchApp, createProperty, createTenant, clickNav } from './helpers'

let app: ElectronApplication
let window: Page

test.beforeEach(async () => {
  ;({ app, window } = await launchApp())
})

test.afterEach(async () => {
  await app.close()
})

test('payment recorded from property creation flow appears in ledger', async () => {
  // ── Step 1 & 2: Create a property and a tenant ──
  await createProperty(window, 'Test Property', 1000)
  await createTenant(window, 'John Doe', '5551234567')

  // ── Step 3: Record a payment ──
  await clickNav(window, '/payments')
  await window
    .getByRole('button', { name: /record payment|تسجيل دفعة/i })
    .first()
    .click()
  const dialog = window.getByRole('dialog')
  await expect(dialog).toBeVisible({ timeout: 10_000 })

  // Select property from dropdown
  await dialog
    .getByLabel(/property$|العقار/i)
    .first()
    .click()
  await window.getByRole('option', { name: /test property/i }).click()

  // Select payment type — default may already be "Rent", but set it explicitly
  await dialog.getByLabel(/payment type|نوع الدفعة/i).click()
  await window
    .getByRole('option', { name: /^rent$|^إيجار$/i })
    .first()
    .click()

  // Set amount — CurrencyInput
  const amountField = dialog.getByLabel(/amount received|المبلغ المستلم/i)
  await amountField.click()
  await amountField.fill('500')

  // Save payment
  await dialog.getByRole('button', { name: /^save$|^حفظ$/i }).click()
  await expect(dialog).not.toBeVisible({ timeout: 10_000 })

  // ── Step 4: Verify payment appears in the payments table ──
  await expect(window.getByText(/500/).first()).toBeVisible({ timeout: 10_000 })

  // ── Step 5: Verify ledger reflects the payment ──
  await clickNav(window, '/ledger')
  await expect(window.getByRole('heading', { name: /ledger|الدفتر المالي/i })).toBeVisible({
    timeout: 10_000
  })

  // Select the property in the ledger filter
  await window
    .getByRole('combobox', { name: /property|العقار/i })
    .first()
    .click()
  await window.getByRole('option', { name: /test property/i }).click()

  // The ledger should show an entry for the payment
  await expect(window.getByText(/500/).first()).toBeVisible({ timeout: 10_000 })
})

test('payments page loads and record dialog opens correctly', async () => {
  await clickNav(window, '/payments')

  // Page heading is visible
  await expect(
    window.getByRole('heading', { name: /^payments & income$|^المدفوعات والإيرادات$/i })
  ).toBeVisible({ timeout: 10_000 })

  // "Record Payment" button is present
  const addBtn = window.getByRole('button', { name: /record payment|تسجيل دفعة/i }).first()
  await expect(addBtn).toBeVisible()

  // Clicking it opens the dialog
  await addBtn.click()
  const dialog = window.getByRole('dialog')
  await expect(dialog).toBeVisible({ timeout: 10_000 })

  // The dialog contains Save and Cancel buttons
  await expect(dialog.getByRole('button', { name: /^save$|^حفظ$/i })).toBeVisible()
  await expect(dialog.getByRole('button', { name: /^cancel$|^إلغاء$/i })).toBeVisible()

  // Cancel closes the dialog
  await dialog.getByRole('button', { name: /^cancel$|^إلغاء$/i }).click()
  await expect(dialog).not.toBeVisible({ timeout: 5_000 })
})

test('ledger page loads with filter controls', async () => {
  await clickNav(window, '/ledger')

  // Page heading visible
  await expect(window.getByRole('heading', { name: /ledger|الدفتر المالي/i })).toBeVisible({
    timeout: 10_000
  })

  // Property filter is present
  await expect(window.getByLabel(/property$|العقار/i).first()).toBeVisible()

  // Clear filters button is present
  await expect(window.getByRole('button', { name: /clear filter|مسح التصفية/i })).toBeVisible()
})
