import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import {
  _electron as electron,
  expect,
  type ElectronApplication,
  type Locator,
  type Page
} from '@playwright/test'

/**
 * INTENT: Shared Electron launch + critical-flow helpers for E2E tests.
 * CONSTRAINT: The app must be built first (`npm run build`) — Playwright launches
 *             the compiled main-process entry at out/main/index.js.
 */

const MAIN_ENTRY = resolve(__dirname, '..', 'out', 'main', 'index.js')
const NAV = /navigation drawer/i
const SAVE = /^save$|^حفظ$/i
const CLOSE = /^close$|^إغلاق$/i

/**
 * Launch the built Electron app and return the app handle plus its first window.
 * Throws if no window appears within the default timeout.
 */
export async function launchApp(): Promise<{ app: ElectronApplication; window: Page }> {
  // Isolate each test in its own throwaway database so runs never touch the developer's
  // root database.db or leak rows between tests.
  const tempDir = mkdtempSync(join(tmpdir(), 'propmanager-e2e-'))
  const dbPath = join(tempDir, 'database.db')
  // Pass the built main-process entry as the arg; Playwright supplies its own
  // Electron runtime (no executablePath needed for local app launches).
  const app = await electron.launch({
    args: [MAIN_ENTRY],
    env: { ...process.env, PROPMANAGER_E2E_DB_PATH: dbPath }
  })
  app.on('close', () => {
    rmSync(tempDir, { recursive: true, force: true })
  })
  const window = await app.firstWindow()
  await window.waitForLoadState('domcontentloaded')
  return { app, window }
}

/** Click a sidebar navigation link by its language-independent hash route. */
export async function clickNav(win: Page, route: string): Promise<void> {
  const nav = win.getByRole('navigation', { name: NAV })
  await expect(nav).toBeVisible({ timeout: 20_000 })
  await nav.locator(`a[href="#${route}"]`).click()
}

/**
 * Dismiss a create dialog that stays open after save to surface the Documents tab.
 * Waits for the Save action to be replaced by the footer Close button — the title-bar
 * Close icon has the same accessible name and would trigger the dirty-form guard.
 */
export async function closeSavedDialog(dialog: Locator): Promise<void> {
  await expect(dialog.getByRole('button', { name: SAVE })).toHaveCount(0, { timeout: 10_000 })
  const closeButton = dialog.locator('button.MuiButton-root').filter({ hasText: CLOSE }).last()
  await expect(closeButton).toBeVisible({ timeout: 10_000 })
  await closeButton.click()
  await expect(dialog).not.toBeVisible({ timeout: 10_000 })
}

/** Create a property through the UI (select country → auto code/currency → name + rent → save). */
export async function createProperty(win: Page, name: string, monthlyRent: number): Promise<void> {
  await clickNav(win, '/properties')
  await win
    .getByRole('button', { name: /add.*property|إضافة.*عقار/i })
    .first()
    .click()
  const dialog = win.getByRole('dialog')
  await expect(dialog).toBeVisible({ timeout: 10_000 })

  await dialog.getByLabel(/property name|اسم العقار/i).fill(name)
  await dialog.getByLabel(/^country$|^البلد$/i).click()
  await win.getByRole('option').first().click()
  await expect(dialog.getByLabel(/property code|رمز العقار/i)).not.toHaveValue('')

  const rentField = dialog.getByLabel(/default monthly rent|الإيجار الشهري/i)
  await rentField.click()
  await rentField.fill(String(monthlyRent))

  await dialog.getByRole('button', { name: SAVE }).click()
  await closeSavedDialog(dialog)
}

/** Create a tenant through the UI (name + phone; code auto-generates on open). */
export async function createTenant(win: Page, fullName: string, phone: string): Promise<void> {
  await clickNav(win, '/tenants')
  await win
    .getByRole('button', { name: /add.*tenant|إضافة.*مستأجر/i })
    .first()
    .click()
  const dialog = win.getByRole('dialog')
  await expect(dialog).toBeVisible({ timeout: 10_000 })
  await expect(dialog.getByLabel(/tenant code|رمز المستأجر/i)).not.toHaveValue('')

  await dialog.getByLabel(/full name|الاسم الكامل/i).fill(fullName)
  await dialog.getByLabel(/phone number|رقم الهاتف/i).fill(phone)

  await dialog.getByRole('button', { name: SAVE }).click()
  await closeSavedDialog(dialog)
}
