# AI_ARCHITECTURE.md — Detailed Technical Reference (On Demand)

**Purpose:** Deep reference for all subsystems. Agents load sections of this file per task — it is NOT read whole every session (onboarding is `README.md`).

## Subsystems

| Subsystem      | Location                             | Responsibility                                                           | MUST NOT                                                                |
| -------------- | ------------------------------------ | ------------------------------------------------------------------------ | ----------------------------------------------------------------------- |
| Main process   | `src/main/`                          | `db/` (SQLite), `ipc/` handlers, `services/`, app lifecycle              | `nodeIntegration:true`; disabled context isolation                      |
| IPC bridge     | `src/preload/`                       | Typed `window.api.invoke` facade                                         | Raw `ipcRenderer` in renderer; unvalidated payloads                     |
| Renderer pages | `src/renderer/pages/`                | List/detail pages on StandardTable + PageHeader                          | Business logic in components (belongs in `services/`)                   |
| Shared UI      | `src/renderer/components/`           | StandardTable, StandardDialog, PageHeader, CurrencyInput, GlobalSnackbar | Raw MUI tables/dialogs; raw hex; hardcoded strings                      |
| State/i18n     | `src/renderer/stores/` + `locales/`  | Zustand UI-only state; `ar.json` + `en.json` parity                      | Server state (none exists — SQLite is local, no SWR/React Query)        |
| Installer      | `installer/PropManager.iss`          | Bilingual per-user install, upgrade guard, silent-update relaunch        | `/VERYSILENT` for updater path (must be `/SILENT` — regression-tested)  |
| Updater        | `src/main/services/updateService.ts` | Check/download/SHA-verify/install from GitHub Releases                   | Touch user data dir (`%APPDATA%/PropManager`) during update             |
| Website        | `propmanager-website/`               | Astro marketing + download page (Netlify, per-push deploy)               | Absolute `publish` paths in `netlify.toml`; framework JS on static site |

## Data Flow

- Renderer → `window.api.invoke('tenants:getAll', payload)` → preload → main IPC handler → Zod validate → `better-sqlite3` (transactional for multi-table writes) → rows → renderer hook → Zustand/UI.
- Financial write: validate → `db.transaction()` → ledger INSERT (never UPDATE/DELETE) → snackbar confirmation with Undo where applicable.
- Currency conversion is display-only — ledger stores base currency (Settings) only.
- Release: `CHANGELOG.md` entry → `npm version patch` → push tag → CI builds installer → draft release → human clicks Publish → updater + website pick it up.

## API Registry (IPC — channels are `domain:verb`; verify in `src/main/ipc/`)

| Channel pattern                 | Validation                                   | Request            | Response                 | Errors                                          |
| ------------------------------- | -------------------------------------------- | ------------------ | ------------------------ | ----------------------------------------------- |
| `tenants:*` (getAll, create, …) | Zod main-side                                | Filter/payload DTO | Rows / created row       | Validation error; transaction rollback          |
| `payments:record`               | Zod + `db.transaction()`                     | Payment payload    | Ledger entry pair        | Atomic fail — no partial writes                 |
| `contracts:*`                   | Zod                                          | Contract payload   | Rows                     | Overlap/validity codes                          |
| File uploads                    | `file-type@16.5.4` magic bytes, main process | Buffer             | Stored path or rejection | Reject on MIME mismatch regardless of extension |

## Data & Migrations

- **Schema:** local SQLite (`database.db`); ledger table immutable by convention + review (no UPDATE/DELETE on ledger rows — reversal entries only).
- **Migrations:** versioned SQL in main-process `db/` layer; applied at startup (check `src/main/db/` for current runner before changing schema).
- **Seed/demo data:** local dev database; staging concepts do not apply (no backend, no environments).

## Cross-Cutting Rules

- **Auth/RBAC:** local bcrypt (no network auth). Sensitive ops validated main-side; destructive ops confirm + undo snackbar.
- **i18n/RTL:** `t('namespace.key')` everywhere; `dir` toggles document + theme + Emotion cache atomically; inline first-paint script (no flicker); Tajawal/Cairo (AR) + Inter (EN); dual-direction E2E mandatory.
- **Cache:** no server cache (local DB reads are cheap); Zustand holds UI state only.
- **Testing:** Vitest unit + Playwright E2E (RTL+LTR); regression test per bug fix; push gate = lint + typecheck + tests (CI `ci.yml` + local hooks).

## Decisions (ADRs)

| ADR                   | Decision                                   | Consequence for Agents                                            |
| --------------------- | ------------------------------------------ | ----------------------------------------------------------------- |
| Local-first Electron  | better-sqlite3 + typed IPC, no server      | Reject any cloud/backend proposal without a new ADR               |
| Immutable ledger      | Reversal entries, transactional writes     | Never UPDATE/DELETE ledger rows                                   |
| Public GitHub repo    | Updater + website depend on release assets | Never privatize; never move tags with published releases          |
| Single version source | `package.json` only                        | Never hardcode versions (UI, installer, updater, website read it) |

## Module Map (SRS §5 — Functional Requirements)

The SRS planned 17 modules against a `src/services/<module>Service.ts` layout that was never built; business logic landed in `src/main/ipc/` (channel + Zod schema) and `src/main/services/` (logic). This map is the SRS ↔ code trace.

| Module                        | SRS § | Where it lives                                                                                                          | Status          |
| ----------------------------- | ----- | ----------------------------------------------------------------------------------------------------------------------- | --------------- |
| M-01 Property & Unit          | §5.1  | `pages/properties/` · `properties:*` + `countries:*` in `ipc/propertyIpc.ts`                                            | Implemented     |
| M-02 Tenant & Owner           | §5.2  | `pages/tenants/` · `ipc/tenantIpc.ts`                                                                                   | Implemented     |
| M-03 Contract                 | §5.3  | `pages/contracts/` · `contracts:*` + `dues:*` · `services/autoRenewalService.ts`                                        | Implemented     |
| M-04 Financial Ledger         | §5.4  | `pages/ledger/` + `pages/payments/` · `ledger:*`, `payments:*`                                                          | Implemented     |
| M-05 Recurring Expense        | §5.5  | `pages/expenses/` · `expenses:*`, `expenseCategories:*`, `recurringExpenses:*` · `services/recurringEvaluator.ts`       | Implemented     |
| M-06 Security Deposit         | §5.6  | No dedicated screen; deposit balances surface through `services/reportQueries.ts`                                       | Partial         |
| M-07 Maintenance Request      | §5.7  | —                                                                                                                       | Not implemented |
| M-08 Invoice Generation       | §5.8  | —                                                                                                                       | Not implemented |
| M-09 Currency & Exchange Rate | §5.9  | `pages/currency/` · `exchangeRates:*`                                                                                   | Implemented     |
| M-10 Reporting & Analytics    | §5.10 | `pages/reports/` · `services/reportService*.ts`, `reportQueries.ts`, `exportService/`                                   | Implemented     |
| M-11 Document Management      | §5.11 | `documents:*` in `ipc/documentIpc.ts` · `services/fileDialogService.ts`; no page of its own                             | Partial         |
| M-12 Notifications & Alerts   | §5.12 | `pages/notifications/` · `notifications:*`, `templates:*` · `services/notificationEvaluator.ts`, `escalationService.ts` | Implemented     |
| M-13 Backup & Restore         | §5.13 | `pages/backup/` · `backup:*` · `services/backupService.ts`, `backupScheduler.ts`                                        | Implemented     |
| M-14 Audit Trail              | §5.14 | Written by the main-process services; no query screen                                                                   | Partial         |
| M-15 User Authentication      | §5.15 | `pages/auth/` · `auth:*` in `ipc/authIpc.ts`                                                                            | Implemented     |
| M-16 Settings & Configuration | §5.16 | `pages/settings/Settings.tsx` · `settings:*` (handler lives in `ipc/propertyIpc.ts`)                                    | Implemented     |
| M-17 Dashboard & KPIs         | §5.17 | `pages/dashboard/` · `dashboard:*`                                                                                      | Implemented     |

Channels shipped beyond the SRS list: `data:*` (import/export), `dialog:*` (native file dialogs), `search:*` (global search), `update:*` (auto-updater), `app:*` (relaunch). Full channel reference: `docs/IPC.md`.

## How to Change Safely

- **New UI list page:** read `_guidelines/06-frontend-patterns/table-patterns.md` + copy an existing page under `src/renderer/pages/`. Use `StandardTable`, never a raw MUI `<Table>`.
- **New form / create flow:** read `form-patterns.md` + `dialog-patterns.md`. Use `StandardDialog` + React Hook Form + a Zod schema, and wire the unsaved-changes protection.
- **Financial logic (ledger, payments, deposits):** read SRS §5.4 first. Wrap every write in `db.transaction()`; never UPDATE or DELETE a ledger row — corrections are reversal entries.
- **New IPC channel:** define the Zod schema first (co-located `*Schemas.ts`), then the handler in `src/main/ipc/` using `domain:verb` naming, then expose it through the typed `contextBridge` facade in preload, then add the renderer hook.
- **RTL / LTR behaviour:** read `_guidelines/05-stack-guides/rtl-tech-stack.md` + `mui/mui-rtl-bidirectional.md`. Change theme direction and the Emotion cache together with `i18n.changeLanguage()`, and test both directions before committing.
- **New document attachment type:** read `_guidelines/02-engineering-practices/file-upload-security.md`. Add the MIME type to the main-process upload whitelist and validate magic bytes with `file-type@16.5.4`.
- **New report:** read SRS §5.10. Reports export to both Excel (`exceljs`) and HTML; the HTML uses `theme.palette.*` tokens, never raw hex.
- **Database schema change:** add a new migration under the main-process `db/` layer (check `src/main/db/` for the current runner first). Never mutate a committed migration, and test it on a copy of a real database.
- **Backup / restore:** read SRS §5.13. Backup stays both user-triggered and scheduled; restore verifies database integrity before replacing the live file.
- **Release / auto-update:** read `docs/release-checklist.md`, `docs/deployment.md` and the AGENTS.md §Release Procedure. The GitHub repo must stay public — the updater and the marketing site both read its release assets.

Task-to-guideline routing for anything not listed here: `_guidelines/_index/MASTER_INDEX.md`.

## Maintenance

- Update in the SAME iteration as the code (Trigger table in `_guidelines/07-documentation/documentation-strategy.md`).
- New subsystem/channel/table = a new row here, same commit.
- Non-trigger change: leave this file, report `Docs: N/A (<reason>)`.
