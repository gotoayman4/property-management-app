# AI_CONTEXT.md — Compressed AI Onboarding (Always Loaded)

**Purpose:** High-signal overview a brand-new AI agent reads at session start. Compressed companion to `docs/AI_ARCHITECTURE.md` (detailed reference).

## Freshness

**Last Updated:** 2026-09-06 | **Commit:** 61b5d99 | **Change:** initial creation (central sync 2026-09-06)

> Agent MUST update this header + the affected row/table in the SAME iteration as the code change. Then report `Docs: updated docs/AI_CONTEXT.md`.

## What This Is

Property Management App — **local-first Electron desktop app** (Arabic + English) for properties, tenants, contracts, payments, and an immutable financial ledger. Ships via GitHub Releases + in-app auto-updater + Astro marketing site. **No cloud, no network, no server — ever** (explicit non-goal).

## Stack (Pinned — Do NOT Use Ranges)

| Layer           | Technology                                  | Version                          |
| --------------- | ------------------------------------------- | -------------------------------- |
| Desktop shell   | Electron                                    | 43.1.1                           |
| Frontend        | React + electron-vite + TypeScript (strict) | 19 / 5 / 5.x                     |
| UI library      | MUI Core + MUI X                            | 9.x                              |
| Forms           | React Hook Form + Zod                       | 7.81 / 4.4.3                     |
| i18n            | react-i18next                               | 26.x                             |
| Database        | better-sqlite3 (main process ONLY)          | 12.11.1                          |
| Router          | React Router data router                    | 7.x (`createBrowserRouter` only) |
| State (UI only) | Zustand                                     | latest                           |
| Installer       | Inno Setup 6 (bilingual en/ar)              | 6                                |

## Structure

```text
src/main/           ← Electron main: db/ (better-sqlite3), ipc/ (domain:verb handlers), services/, index.ts
src/preload/        ← contextBridge typed facade (renderer NEVER imports better-sqlite3)
src/renderer/       ← React: pages/, components/ (StandardTable StandardDialog PageHeader …),
                      stores/ (Zustand), locales/ (ar.json + en.json), theme/, hooks/, utils/
installer/          ← PropManager.iss (Inno Setup script)
scripts/            ← build-installer.mjs, extract-changelog.mjs
propmanager-website/← Astro 7 marketing site (Netlify; separate deploy)
docs/               ← release-checklist.md, deployment.md, ADRs
```

## Critical Constraints (MUST NOT Violate)

- NO cloud/network code: no Firebase/Supabase/axios-to-URLs/WebSocket/HTTP server — SQLite is local.
- NO direct SQLite from renderer — all DB via typed IPC `window.api.invoke('domain:verb', payload)` with Zod validation main-side.
- Ledger rows are IMMUTABLE — corrections via reversal entries only; financial writes inside `db.transaction()`.
- Tables → StandardTable, modals → StandardDialog, headers → PageHeader, feedback → `useSnackbar` (never `alert()`).
- Forms → React Hook Form + Zod; numeric fields → MUI v9 `NumberField` (never `<TextField type="number">`).
- ALL UI strings via `t('namespace.key')`; logical CSS only; portals get explicit `dir`.
- Version lives ONLY in `package.json` — never hardcode elsewhere. GitHub repo MUST stay public (updater + website depend on it).

## How to Change Safely

- **New list page:** read `docs/AI_ARCHITECTURE.md` §Renderer + copy an existing page + StandardTable + its IPC channel pair.
- **New IPC endpoint:** read §IPC + add `domain:verb` handler (Zod-validated, transactional if multi-table) + preload facade + renderer hook.
- **Money logic:** read §Ledger first — immutability + reversal pattern are non-negotiable.

## Commands

```bash
npm run dev           # Electron + Vite dev (hot reload)
npm run lint          # ESLint
npm run typecheck     # tsc --noEmit (strict)
npm test              # Vitest unit
npm run test:e2e      # Playwright E2E (RTL + LTR)
npm run dist:win      # build:unpack + Inno installer
```

## Detailed Refs (Load On Demand)

- Architecture: `docs/AI_ARCHITECTURE.md`
- Index: `ARCHITECTURE_INDEX.md`
- Release pipeline: `docs/release-checklist.md`, `docs/deployment.md`
- Guardrails: `WORLD.md`

## Maintenance

- Update in the SAME iteration as the code (Trigger table in `_guidelines/07-documentation/documentation-strategy.md`).
- Non-trigger change: leave this file, report `Docs: N/A (<reason>)`.
