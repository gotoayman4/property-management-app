# AI_ARCHITECTURE.md — Detailed Technical Reference (On Demand)

**Purpose:** Deep reference for all subsystems. Agents load sections of this file per task — it is NOT read whole every session (that is `docs/AI_CONTEXT.md`).

## Freshness

**Last Updated:** 2026-09-06 | **Commit:** 61b5d99 | **Change:** initial creation (central sync 2026-09-06)

> Agent MUST update this header + the affected table in the SAME iteration as the code change. Then report `Docs: updated docs/AI_ARCHITECTURE.md`.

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

## Maintenance

- Update in the SAME iteration as the code (Trigger table in `_guidelines/07-documentation/documentation-strategy.md`).
- New subsystem/channel/table = new row here + header bump, same commit.
- Non-trigger change: leave this file, report `Docs: N/A (<reason>)`.
