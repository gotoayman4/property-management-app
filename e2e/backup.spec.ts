/**
 * @file backup.spec.ts — Critical-flow E2E: backup creation and restore.
 *
 * INTENT: Verify the backup/restore pipeline works end-to-end in both RTL (Arabic) and
 *         LTR (English). Creates a backup, confirms it appears in the backup list, then
 *         initiates restore via the UI (two-step confirmation per FR-BAK-05).
 *
 * CONSTRAINTS:
 *   - AGENTS.md: dual-direction coverage mandatory — both ar-rtl and en-ltr projects
 *     run the same test body.
 *   - Each test launches a fresh Electron instance (clean database).
 *   - Backup lives under Settings › Backup & Data.
 *   - Restore restarts the app — the test handles the new window.
 *   - Playwright auto-waits on role+name locators; no arbitrary sleeps.
 *
 * CAVEAT: The app must be built before running (`npm run build`). These tests exercise
 *         the full stack: renderer UI → IPC → SQLite/filesystem → IPC → renderer update.
 */

import { test, expect, type ElectronApplication, type Page } from '@playwright/test'
import { launchApp, clickNav } from './helpers'

let app: ElectronApplication
let window: Page

test.beforeEach(async () => {
  ;({ app, window } = await launchApp())
})

test.afterEach(async () => {
  await app.close()
})

/** Open Settings › Backup & Data and wait for the Backup & Restore page. */
async function openBackupPage(win: Page): Promise<void> {
  await clickNav(win, '/settings')
  await win.getByRole('button', { name: /backup & data|النسخ الاحتياطي والبيانات/i }).click()
  await expect(
    win.getByRole('heading', { name: /^backup & restore$|^النسخ الاحتياطي والاستعادة$/i })
  ).toBeVisible({ timeout: 10_000 })
}

const successRow = (win: Page): ReturnType<Page['locator']> =>
  win
    .locator('[role="row"]')
    .filter({ hasText: /success|ناجح/i })
    .first()

test('creating a backup shows it in the backup list', async () => {
  await openBackupPage(window)

  // Click "Backup Now"
  const backupBtn = window.getByRole('button', { name: /backup now|نسخ احتياطي الآن/i }).first()
  await expect(backupBtn).toBeVisible()
  await backupBtn.click()

  // Backup completes and its row shows Success
  await expect(successRow(window)).toBeVisible({ timeout: 15_000 })
})

test('backup restore flow — two-step confirmation', async () => {
  await openBackupPage(window)

  // Step 1: Create a backup first so there's something to restore
  await window
    .getByRole('button', { name: /backup now|نسخ احتياطي الآن/i })
    .first()
    .click()
  await expect(successRow(window)).toBeVisible({ timeout: 15_000 })

  // Step 2: Open header Restore → choose backup from history
  await window
    .getByRole('button', { name: /^restore$|^استعادة$/i })
    .first()
    .click()
  const selectDialog = window.getByRole('dialog')
  await expect(selectDialog).toBeVisible({ timeout: 10_000 })

  await selectDialog.getByLabel(/select backup file|اختر ملف النسخة الاحتياطية/i).click()
  // Option 0 is the placeholder; option 1 is the first real backup
  await window.getByRole('option').nth(1).click()
  await selectDialog.getByRole('button', { name: /^next$|^التالي$/i }).click()

  // Restore confirmation dialog — type "confirm" to proceed (FR-BAK-05)
  const confirmField = window.getByLabel(/type.*confirm|اكتب.*confirm/i)
  await expect(confirmField).toBeVisible({ timeout: 10_000 })
  await confirmField.fill('confirm')

  await window
    .getByRole('dialog')
    .getByRole('button', { name: /^restore$|^استعادة$/i })
    .click()

  // Post-restore restart dialog appears
  await expect(
    window.getByRole('heading', { name: /restart required|مطلوب إعادة التشغيل/i })
  ).toBeVisible({ timeout: 15_000 })

  // Click "Later" to avoid restarting during the test
  await window.getByRole('button', { name: /^later$|لاحقاً/i }).click()
})

test('backup page loads with all action buttons', async () => {
  await openBackupPage(window)

  await expect(
    window.getByRole('button', { name: /backup now|نسخ احتياطي الآن/i }).first()
  ).toBeVisible()
  await expect(
    window.getByRole('button', { name: /quick backup|نسخة سريعة/i }).first()
  ).toBeVisible()
  await expect(window.getByRole('button', { name: /^restore$|^استعادة$/i }).first()).toBeVisible()
})
