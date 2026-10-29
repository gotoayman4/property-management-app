# AGENTS.md — Project Constitution

**Purpose:** The always-loaded rules for this project, self-contained. Deeper guidance lives in the `_guidelines/` mirror and is read only when a task needs it.

**Guideline source:** `D:\WebApps\global-guidelines-for-a-vibe-coder`
**Rule precedence:** Security rules override all others. When two rules conflict, the more restrictive wins. When a rule is ambiguous, ask the user — never guess.

## Speed Mode (Declared in WORLD.md)

- **Mode Scales Ceremony, Never Security.** `mode: vibe | standard | guarded` in WORLD.md (undeclared = `standard`) scales the read budget before the first edit (≤40K / ≤90K / ≤160K tokens), planning depth (vibe: 3-bullet intent, no plan gate) and the per-push gate. Never scaled: security, honest evidence, reverting broken output, the ship boundary (critical flows LTR+RTL, full pipeline green). Auth, payments, schema and destructive data changes are planned in every mode. Detail: `_guidelines/01-workflow-methodology/speed-tiered-workflow.md`.
  → Source: `01-workflow-methodology/speed-tiered-workflow.md`
- **Mode Scales Ceremony, Never Security — project amendment.** The mode scales what a session reads (≤40K / ≤90K / ≤160K tokens before the first edit) and what the per-push gate runs — here the gate is the remote `.github/workflows/ci.yml` (i18n parity, lint, typecheck, suite on every push), because this project carries no local pre-push hook by owner decision; `npm run guard:mode` names that gap on every run.

## Security (Always Load — DO NOT REMOVE)

- **SQL Injection Prevention.** ALL database queries MUST use parameterized statements. NEVER concatenate strings into SQL.
  → Source: `02-engineering-practices/security-engineering.md`
- **Secrets Management.** NEVER hardcode secrets, tokens, API keys, or credentials in source files. Environment variables only. Pre-commit hooks MUST scan for secret patterns.
  → Source: `03-git-and-ci/environment-management.md`
- **Input Validation.** ALL user input MUST be validated at system boundaries (API controllers, DTOs). Trust no client-side validation.
  → Source: `02-engineering-practices/error-handling-philosophy.md`
- **Authentication Code Review.** Auth code gets the highest scrutiny in EVERY mode: AI self-review, an automated auth-flow test at each milestone, and an independent fresh-session AI review before shipping any auth change. No human reviewer is required.
  → Source: `02-engineering-practices/security-engineering.md`
- **Dependency Audit and Version Pinning.** Before installing any NEW dependency or major bump, verify the latest stable version via web/npm — AI-suggested names and versions are unverified. Pin older majors only with an ADR.
  → Source: `00-ai-fundamentals/ai-security-governance.md`
- **CORS.** NEVER use `origin: '*'`. Configure an explicit CORS whitelist from day one.
- **Security Headers.** CSP, HSTS and X-Frame-Options MUST be configured — mandatory, not optional.
  → Source: `02-engineering-practices/security-engineering.md`
- **File Upload MIME Validation (Magic-Byte).** ALL upload endpoints MUST detect MIME type from the file's magic bytes (`file-type`, pinned), never from the client `Content-Type`; reject types not on the allowlist.
  → Source: `02-engineering-practices/file-upload-security.md`

## Testing (Always Load — depth by mode)

- **Mode Sets Test Depth.** vibe: smoke-run each iteration; a regression test when the same path breaks twice or at a milestone. standard: behavioral tests on critical/high-risk code, a regression test with every fix, integration at boundaries. guarded: full pyramid + critical-flow E2E before ship. Ship boundary in ALL modes: login, payments, permissions and persistence verified by automated E2E against the deployed target, LTR and RTL.
  → Source: `02-engineering-practices/testing-philosophy.md`
- **Behavioral Tests Only.** Tests assert inputs → outputs — never internals, spies, or call counts. standard/guarded: tests first for critical features, same iteration otherwise. Review AI-written assertions; plausible tests can miss wrong logic.
  → Source: `02-engineering-practices/testing-philosophy.md`
- **Evidence Before "Done".** A change is unverified until exercised — "it compiled" is false. NEVER claim a check passed without running it. Report WHAT ran, the RESULT, and anything NOT verified. The project's `type-check` is the type verdict, not an editor diagnostic. Detail: `agent-verification-loop.md`.
  → Source: `02-engineering-practices/agent-verification-loop.md`
- **Pre-Commit + Pre-Push Gates.** Hooks (husky + lint-staged) lint, type-check and format on every commit. Every mode's pre-push gate also runs the `always` guard tier, the dependency-audit wrapper and the content-based clean-tree check. The mode sets the rest: `gate:fast` in vibe; lint + type-check + the full suite in standard, which defers the build to the ship boundary; that chain plus the build and path-aware extras in guarded — no local pre-push hook exists here by owner decision (see the amendment below; the remote `ci.yml` is the push gate). A required step whose script is missing FAILS the gate — never skipped as green. `--no-verify` is forbidden; hooks MUST NOT need real secrets. A release exit runs the full gate via the release override and writes one receipt to `docs/gate-receipts/<UTC-stamp>.md`. Detail: `local-ci-strategy.md`.
  → Source: `03-git-and-ci/local-ci-strategy.md`
- **Mode Sets Test Depth — project amendment.** Full matrix: `_guidelines/01-workflow-methodology/speed-tiered-workflow.md`.
- **Evidence Before "Done" — project amendment.** Verification is RATIONED BY COST: Tier 1 (default, every change) = Vitest unit/integration tests, type-check, lint, i18n parity. Tier 2 (slice/milestone completions) = Playwright E2E asserting DOM/data/DB — no screenshots, no vision.
- **Pre-Commit + Pre-Push Gates — project amendment.** CI runs locally and remotely: `.github/workflows/ci.yml` (lint, typecheck, tests) is the push gate for every push and PR, and `git push --no-verify` is forbidden in every mode. **Two loops, not one:** the edit loop is `npm run lint` + `npm run typecheck` + the affected Vitest files; the push gate is the full CI set (`npm run lint`, `npm run typecheck`, `npm test`). A full-gate result cited at a milestone belongs in an artifact under `docs/gate-receipts/<UTC-stamp>.md`, cited by path — a hand-copied number decays silently. **Disclosed gap: no dependency audit runs in that CI set.** `npm run audit:gate` audits both npm roots (`.` and `propmanager-website/`) through the fail-closed wrapper, but the wrapper lives in the gitignored `_guidelines/` mirror and the central guidelines repo is private, so a fresh CI checkout cannot reach it — the choice to vendor a committed copy or restore the mirror in CI with a token is an owner decision, not something to paper over with a step that cannot pass. Until it is made, every session MUST run `npm run audit:gate` before a release or milestone exit and cite the verdict in the gate receipt. A bare `npm audit` is not a substitute: an unreachable registry prints nothing and exits 0, which reads as a pass.

## Git (Load for All Code Changes)

- **Commit Every Working Increment; Never Broken Code.** Granular commits = cheap rollbacks — stash/WIP for unfinished work; never end a session uncommitted (vibe MAY batch micro-edits). Conventional format with type+scope; if the commit cannot be summarised in one sentence, split it. Session scratch (probes, logs, patches) lives in the gitignored `scratch/`; stage by path, never `git add -A`. Checkpoint-commit before multi-file AI operations. Revert a wrong approach and regenerate with better constraints; stop after two failed fixes.
- **No Branch Mandate; Protect Main.** Single-agent work stays on the current branch (parallel agents get their own; merge sequentially). Main MUST stay deployable: branch protection, no force-push, green local gate before merge. `.env` gitignored, `.env.example` committed.

## Architecture (Load for New Features)

- **File Size Limit.** Files SHOULD NOT exceed 400 lines — plan for ~300. At 400, record as debt and split before the NEXT feature touches the file; do not stall the current change.
  → Source: `02-engineering-practices/file-organization.md`
- **Layer Separation.** NEVER put business logic in UI components — API calls, transforms, and state live in services/hooks layers.
  → Source: `04-architecture/backend-architecture.md`
- **Pagination for Lists.** Every list endpoint MUST support pagination — no exceptions past 50 items.
  → Source: `04-architecture/api-design-standards.md`
- **Comments Add Context, Not Narration.** Headers and JSDoc only where purpose, constraints, or a public contract are not inferable from the name or signature. NEVER restate what the code does.
  → Source: `02-engineering-practices/ai-code-documentation.md`
- **One Source of Truth Per State Type.** Server state in the data-fetching library (React Query / SWR), form state in the form library — NEVER duplicated across stores. Query keys are raw tuples `['entity', params] as const`; centralize key constants. Cap concurrent page fetches at 4.
  → Source: `04-architecture/state-management.md`
- **Error Responses with Machine-Readable Codes.** Responses MUST include a machine-readable `code` field. NEVER expose stack traces in API responses.
  → Source: `04-architecture/api-design-standards.md`
- **Vertical Slice Development.** Build one complete feature UI → API → Database before starting the next; never by horizontal layers.
  → Source: `01-workflow-methodology/development-workflow.md`
- **Stack Conventions (React).** Data router API only — `createBrowserRouter`, never `<BrowserRouter>`; native `useBlocker`, no custom nav-blocking. Detail: `_guidelines/04-architecture/router-architecture.md`.
  → Source: `04-architecture/router-architecture.md`
- **Code Duplication Detection.** Same mapping/validation/transformation in 2+ files → extract to a shared utility in the same iteration.
  → Source: `02-engineering-practices/code-duplication-prevention.md`
- **AI-Readable Code Documentation (ICDC) — project amendment.** (when behavior may surprise) File headers and JSDoc/TSDoc are required only where purpose, constraints, or a public contract are not inferable from the name or signature.
- **Stack Conventions (React) — project amendment.** When fetching paginated data across multiple pages concurrently, cap parallelism at 4 simultaneous requests — never fire unbounded concurrent requests; extract a shared utility (e.g., `fetchAllPages<T>()`) for reuse.

## Design & UX (Load for UI Work)

- **Heuristics + Four States + Tokens.** Every UI follows Nielsen's 10 heuristics (visible feedback, error prevention, escape hatch, user's language — no jargon or error codes in UI). Every data-dependent component handles loading, error, empty, success. Design tokens only, lint-enforced. Shared components (StandardTable, PageHeader, StandardDialog) over raw primitives. Detail: `_guidelines/02-engineering-practices/ux-design-principles.md`.
  → Source: `02-engineering-practices/ux-design-principles.md`
- **Incremental Adoption.** Design-system adoption MUST NOT block feature work: new features use shared components exclusively; existing code migrates when touched (Strangler Fig).
  → Source: `08-governance/design-system-governance.md`
- **Heuristics + Four States + Tokens — project amendment.** All styling MUST use design tokens (`theme.palette` or CSS custom properties); never raw hex colors, pixel values, or font families in components — enforce via linting.

## AI Collaboration (Load for Every Session)

- **AI Output is Draft, Not Final.** Iterate when the first output misses the acceptance criteria.
  → Source: `00-ai-fundamentals/ai-collaboration-mindset.md`
- **Acceptance Criteria + Pattern References.** Every prompt states "correct when [verifiable conditions]" (vibe MAY compress to 3 bullets). Point at existing files as patterns when the convention is not obvious from the tree.
  → Source: `00-ai-fundamentals/ai-collaboration-mindset.md`
- **Fresh Session Per Feature.** Long threads produce constraint-violating output. Transfer via a 3-sentence handoff, not chat history.
  → Source: `00-ai-fundamentals/context-management-strategy.md`
- **AI Has No Concept of Correctness.** Verify every claim, especially APIs and versions. After 2 failed attempts, STOP and search the web.
  → Source: `00-ai-fundamentals/ai-collaboration-mindset.md`
- **No Silent TODOs or Placeholders.** NEVER generate TODO/FIXME/HACK/placeholder comments without explicit permission — state gaps in the response.
  → Source: `00-ai-fundamentals/ai-collaboration-mindset.md`
- **Output Efficiency.** Report WHAT changed (1–2 sentences) and WHERE (path + lines); no code blocks unless asked.
  → Source: `00-ai-fundamentals/ai-collaboration-mindset.md`
- **Docs Change on Triggers Only.** A trigger-table match (`documentation-strategy.md`) updates the fact's one home in the same iteration and reports `Docs: updated <file>`; a non-trigger writes nothing. Irreversible decisions (auth, schema, pins, scope reversals) get an ADR; the commit message records everything else.
  → Source: `07-documentation/documentation-strategy.md`
- **One Home Per Fact.** The doc set is `AGENTS.md` + `WORLD.md` + `README.md` (+ `docs/AI_ARCHITECTURE.md` on demand) — never an "AI context" copy; a new doc retires one. Each canonical list lives in one file; others link (`npm run docs:census` fails a restated fact). History lives in `docs/changelog/<YYYY>-Q<n>.md`, not in always-read files.
  → Source: `07-documentation/documentation-strategy.md`
- **Output Efficiency — project amendment.** Describe WHAT changed in plain language (1–2 sentences) and WHERE (file path + line range); translate technical errors into plain language and compare before/after behavior, not before/after code.
- **Docs Change on Triggers Only — project amendment.** A trigger-table match (new endpoint, table, env var, dependency, auth/RBAC, shared component, convention, guardrail) means update the steering docs in the same iteration and report `Docs: updated <files>`. No trigger means NO Docs line — a padded `N/A` is ceremony.

## Skills

<!-- BEGIN generated:skills-block — written by sync-guidelines.ps1, do not edit inside -->

**Skills are task-activated.** Scan the `Load when` column when a task starts; when a row
matches, open `_skills/<name>/SKILL.md` and follow it. A skill never outranks `AGENTS.md`, and a
row whose `Applies to` does not cover this stack is not applicable — skip it. `_skills/` is the
synced, stack-filtered copy of the central corpus (absent until the first sync); do not keep a
hand-maintained copy of a delivered skill in a native store (`.qoder/skills/`, `.claude/skills/`,
…) — it shadows `_skills/` and cannot follow upstream.

| Skill                                                                     | Load when                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | Applies to | Status   |
| ------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- | -------- |
| [arabic-rtl-pdf-export](_skills/arabic-rtl-pdf-export/SKILL.md)           | Arabic/RTL PDF export through a Chromium print pipeline. Activate when asked to export, print, archive or email a PDF containing Arabic, when Arabic appears as disconnected letters, boxes, reversed digits or misplaced punctuation in a PDF, or when choosing a PDF engine for an Arabic app. Triggers on "Arabic PDF", "RTL PDF", "PDF export", "printToPDF", "Electron PDF", "Arabic invoice PDF".                                                                                                                                                 | —          | Advisory |
| [architect](_skills/architect/SKILL.md)                                   | Architecture and system-design review. Use when designing a system, challenging an existing architecture, resolving ambiguous or conflicting requirements, or producing an implementation-ready design spec. Triggers on "design a system", "architect this", "review my design", "stress-test this architecture".                                                                                                                                                                                                                                      | —          | Advisory |
| [code-review](_skills/code-review/SKILL.md)                               | AI code review for correctness, security, consistency, simplicity and maintainability. Use when reviewing a diff or a PR, or when assessing code quality. Triggers on "review this code", "code review", "check this PR".                                                                                                                                                                                                                                                                                                                               | —          | Advisory |
| [debug-without-code](_skills/debug-without-code/SKILL.md)                 | Behavioural debugging for people who cannot read code. Use when something is visually broken or misbehaving and the user needs a plain-language diagnosis from screenshots and DevTools Console errors. Triggers on "something's broken", "it's not working", "help me debug".                                                                                                                                                                                                                                                                          | —          | Advisory |
| [deploy-production](_skills/deploy-production/SKILL.md)                   | Production deployment to free-tier hosting (Vercel, Netlify, Cloudflare Pages). Use when shipping, releasing or going live, including the pre-deploy checklist and the post-deploy smoke test. Triggers on "deploy", "ship to production", "go live", "publish".                                                                                                                                                                                                                                                                                        | —          | Advisory |
| [electron-auto-update](_skills/electron-auto-update/SKILL.md)             | Electron auto-update and desktop release. Activate when an Electron app must update itself from GitHub Releases or Netlify, when the source repository must stay private while installers are public, when old release assets must be pruned, when a tag-driven release workflow or release-notes feed must be built, or when update notes show HTML, wrong language, or unbilled full-installer downloads. Triggers on "electron auto-update", "electron-updater", "latest.yml", "update feed", "release notes", "code signing", "prune old releases". | `electron` | Advisory |
| [first-project-setup](_skills/first-project-setup/SKILL.md)               | Zero-to-running project bootstrap for a first-time vibecoder. Use when starting a new project from scratch or when the user asks how to begin. Covers scaffolding, Git, the constitution files, the local CI hooks, and the first feature.                                                                                                                                                                                                                                                                                                              | —          | Advisory |
| [implementation-plan](_skills/implementation-plan/SKILL.md)               | Execution-optimised implementation plans for an AI agent — vertical slices, ordered tasks, per-task validation and a completion checklist. Use when a feature, PRD or spec needs a step-by-step execution plan. Triggers on "create a plan", "break this down into tasks", "implementation plan".                                                                                                                                                                                                                                                       | —          | Advisory |
| [mui-design-system](_skills/mui-design-system/SKILL.md)                   | MUI v7+ design-system standards for bilingual (RTL/LTR) applications — shared components over raw primitives, design tokens, portal and aria rules, dialog focus restoration, dark mode and WCAG 2.1 AA. Use in any project whose stack is MUI.                                                                                                                                                                                                                                                                                                         | `mui`      | Advisory |
| [performance-audit](_skills/performance-audit/SKILL.md)                   | Performance audit and profiling — Core Web Vitals, bundle size, render counts, and API/database latency measured against explicit budgets. Use when something is slow, before optimising, or when reviewing a PR for performance regressions. Triggers on "this is slow", "optimize this", "performance review".                                                                                                                                                                                                                                        | —          | Advisory |
| [refactoring](_skills/refactoring/SKILL.md)                               | Safe, incremental refactoring that never changes behaviour. Use when restructuring, cleaning up or simplifying existing code, with tests as the contract that must keep passing. Triggers on "refactor this", "clean up this code", "improve this structure".                                                                                                                                                                                                                                                                                           | —          | Advisory |
| [security-audit](_skills/security-audit/SKILL.md)                         | Security audit against the OWASP Top 10 — attack-surface inventory, authentication and authorisation review, dependency audit and secrets check. Use when reviewing code for vulnerabilities, after writing auth code, or before a production deploy. Triggers on "security review", "check for vulnerabilities".                                                                                                                                                                                                                                       | —          | Advisory |
| [test-generation](_skills/test-generation/SKILL.md)                       | Behavioural test generation — happy path, edge cases, error cases and auth boundaries, using the project's existing test framework. Use when code needs tests or coverage. Triggers on "write tests for this", "add test coverage", "generate tests".                                                                                                                                                                                                                                                                                                   | —          | Advisory |
| [unsaved-changes-protection](_skills/unsaved-changes-protection/SKILL.md) | Unsaved-changes protection for forms — dirty-state tracking, route blockers, dialog close guards and multi-tab aggregation. Use when generating or modifying any form that can lose unsaved work. Triggers on "unsaved changes", "dirty state", "prevent accidental navigation".                                                                                                                                                                                                                                                                        | —          | Advisory |

<!-- END generated:skills-block -->

## RTL & Arabic (Always Active — All Projects Are Bilingual)

- **Arabic-First Architecture.** Design every component for bidirectional text from day one — direction handled at shell, document, paragraph and inline-span levels. Arabic support is architectural, not a localization afterthought.
  → Source: `05-stack-guides/rtl-tech-stack.md`
- **Logical CSS in UI Chrome.** Use logical properties (`ms-*`/`me-*`/`ps-*`/`pe-*`/`start-*`/`end-*`/`text-start`; `marginInlineStart`). Physical properties are forbidden except in explicit LTR contexts (code, math, URLs, emails). Lint-enforced.
  → Source: `02-engineering-practices/bidirectional-design-principles.md`
- **Portal `dir` + i18n Keys + Dual-Direction Test.** Portals inherit `direction` from `<html>` — set explicit `dir` only where direction differs. All user-facing strings use i18n keys. vibe: one direction per iteration, both at milestone; standard/guarded: dual-direction E2E before commit. Typography + numerals: `_guidelines/05-stack-guides/rtl-tech-stack.md`.
  → Source: `05-stack-guides/rtl-tech-stack.md`
- **Portal `dir` + i18n Keys + Dual-Direction Test — project amendment.** Every portal-based component MUST receive an explicit `dir` prop — the #1 RTL regression source.

**All projects in this organization are bilingual (English + Arabic) by default. These rules always apply.**

## Performance (Load for Performance-Sensitive Features)

- **Profile Before Optimizing.** NEVER optimize without measurement — only measured bottlenecks. Work → Clean → Fast; never premature.
  → Source: `02-engineering-practices/performance-optimization.md`
- **Budgets at Review Time.** Enforce at PR/milestone (not every edit): LCP < 2.5s, bundle < 200KB gz, API p95 < 500ms; reject PRs growing bundle >10%.
  → Source: `02-engineering-practices/performance-optimization.md`
- **Budgets at Review Time — project amendment.** Set and enforce budgets at PR/milestone review time (not every edit): LCP < 2.5s, bundle < 200KB gzipped, API p95 < 500ms.

## Reference & Project Setup

### Session Bootstrap

Read `AGENTS.md` and `WORLD.md` (intent + `mode`) — always; `README.md` when the project is new to you. Then load only task-relevant files on demand. `_guidelines/_index/MASTER_INDEX.md` is a lookup for a file you cannot name, not a required read. UI work also loads `_guidelines/02-engineering-practices/bidirectional-design-principles.md`.

### Stack (Pin exact versions — do NOT use ranges)

Verified on npm 2026-07-16.

| Layer                | Technology                         | Version           |
| -------------------- | ---------------------------------- | ----------------- |
| Desktop shell        | Electron                           | 43.1.1            |
| Frontend framework   | React                              | 19.x              |
| Language             | TypeScript                         | 5.x (strict mode) |
| Build tool           | electron-vite                      | 5.0.0             |
| UI component library | MUI Core + MUI X                   | 9.x               |
| RTL CSS flipping     | stylis-plugin-rtl + @emotion/cache | latest            |
| Forms                | React Hook Form                    | 7.81.0            |
| Validation           | Zod                                | 4.4.3             |
| i18n                 | react-i18next + i18next            | 26.x              |
| Database             | better-sqlite3                     | 12.11.1           |
| Router               | React Router (createBrowserRouter) | 7.x               |
| State (UI only)      | Zustand                            | latest            |
| Testing (unit)       | Vitest + React Testing Library     | latest            |
| Testing (E2E)        | Playwright                         | latest            |
| File MIME validation | file-type                          | 16.5.4 (CommonJS) |
| Excel export         | exceljs                            | 4.x               |
| Auth (local)         | bcrypt                             | latest            |
| Pre-commit hooks     | husky + lint-staged                | latest            |

Versions may be pinned to older major releases only when documented in an ADR (RTL regression, breaking change without migration guide, ecosystem lag).

### Forbidden Patterns and Dependencies

**Cloud / network:**

- No Firebase, Supabase, AWS Amplify, or any cloud database
- No NestJS, Express, Fastify, or any HTTP server
- No WebSockets, Socket.io, or real-time sync libraries
- No REST/GraphQL API clients (axios, fetch to external URLs, Apollo)
- No cloud storage SDKs (AWS S3, Azure Blob, Google Cloud Storage)

**Wrong desktop shell:**

- No Tauri, NW.js, Neutralino, or any alternative to Electron

**Wrong UI library:**

- No Tailwind CSS, shadcn/ui, Bootstrap, Ant Design, or Chakra UI
- No raw MUI `<Table>`, `<TableHead>`, `<TableBody>` — use `StandardTable`
- No raw hex colors, pixel values, or font families in component files — use `theme.palette.*`

**Wrong form patterns:**

- No `useState` per form field — use React Hook Form
- No custom validation functions — use Zod schemas
- No `<TextField type="number">` with spinner — use MUI v9 `NumberField`

**Wrong state:**

- No Redux, no MobX, no Recoil
- No SWR, no React Query (no network state — SQLite is local)
- No `[dir="rtl"]` CSS overrides — use logical CSS properties

**Wrong architecture:**

- No business logic in React components — belongs in service layer (`src/services/`)
- No direct SQLite calls from the renderer — all DB access goes through typed IPC handlers
- No `nodeIntegration: true`, no disabled context isolation
- No `better-sqlite3` calls in the renderer process — main process only

### Project-Specific Mandates

### Shared Components

- **Tables:** Use `StandardTable` for ALL list pages (property list, tenant list, payment history, ledger, recurring expenses). Never use raw MUI `<Table>`. `StandardTable` handles loading/empty/error/filtered-empty states and RTL automatically.
- **Dialogs:** Use `StandardDialog` for ALL modals. It enforces focus restoration, `disableEscapeKeyDown={isDirty}`, and unsaved-changes protection per `_guidelines/06-frontend-patterns/dialog-patterns.md`.
- **Page headers:** Use `PageHeader` component for all list and detail pages — consistent icon + title + subtitle + action button layout.
- **Notifications:** Use `useSnackbar()` hook + `GlobalSnackbar` component for ALL user feedback. Never use `alert()` or raw MUI `Snackbar`. Message strings are always i18n keys, never hardcoded.
- **Currency input:** Use `CurrencyInput` for all monetary fields — includes the "Convert" read-only display button for multi-currency view.
- **Numeric fields:** Use MUI v9 `NumberField` (not `<TextField type="number">`) for all quantities, amounts, and rates.

### IPC (Electron Main ↔ Renderer)

- All database reads and writes happen in the **main process** via `better-sqlite3`.
- Renderer calls `window.api.invoke('channel:action', payload)` — never imports `better-sqlite3` directly.
- IPC channel naming: `domain:verb` format (e.g., `tenants:getAll`, `payments:record`, `contracts:create`).
- All IPC handlers validate input with Zod before touching the database.
- All IPC handlers that perform multi-table writes use `db.transaction()` for atomicity.

### Financial Ledger Rules (Non-Negotiable)

- Ledger entries are **immutable** once written — no UPDATE or DELETE on ledger rows.
- Corrections MUST use reversal entries (a matching negative entry + a new correct entry).
- All financial writes (payment recording, rent posting, deposit movement) MUST be wrapped in `db.transaction()` — they are atomic or they fail entirely.
- Currency conversion is **display-only** — the ledger always records amounts in the base currency configured in Settings.

### Design System Tokens

- Use `theme.palette.*` for ALL colors — never raw hex, never rgba with opacity on Arabic text.
- Use `theme.spacing()` for ALL spacing (8px base grid).
- Font stacks: Arabic direction → `'Tajawal', 'Cairo', system-ui`; English direction → `'Inter', system-ui`.
- Dark mode: lighter surface colors for elevated elements (MUI Paper elevation) — no box-shadows in dark mode.

### i18n Rules

- ALL user-visible strings use `t('namespace.key')` — never hardcoded Arabic or English text in JSX.
- Translation files: `src/locales/ar.json` (Arabic, primary) and `src/locales/en.json` (English).
- Direction toggle: changes `document.documentElement.dir`, `theme.direction`, `i18n.changeLanguage()`, and the Emotion RTL cache atomically.
- First-paint flicker prevention: inline `<script>` in `index.html` sets `dir` from `localStorage` before React mounts.

### Document Upload Security

- ALL file uploads MUST be validated via `file-type@16.5.4` magic-byte inspection in the **main process**.
- Allowed MIME types: `image/jpeg`, `image/png`, `application/pdf`.
- Reject any file whose detected MIME type does not match the whitelist — regardless of file extension.

### Build & Validation Commands

```bash
npm run dev           # Start Electron + Vite dev server (hot reload)
npm run build         # Production build (i18n gate + typecheck + electron-vite)
npm run build:unpack  # Build + electron-builder --dir (dist/win-unpacked)
npm run build:installer # Compile the Inno Setup installer from dist/win-unpacked
npm run dist:win      # Full chain: build:unpack + build:installer
npm run lint          # ESLint (TypeScript rules)
npm run typecheck     # tsc --noEmit (strict mode, node + web projects)
npm test              # Vitest unit tests
npm run test:e2e      # Playwright E2E tests (both RTL and LTR)
npm run audit:gate    # dependency audit, fail-closed wrapper, BOTH npm roots (`.` + propmanager-website/)
npm run audit:gate:website # the Astro marketing site alone — its own lockfile, deployed to Netlify
npm run start         # Preview the built app locally (electron-vite preview)
npm run docs:census   # one home per fact across the mandated doc set (milestone exit)
npm run guard:tiers   # every guard declares its own @tier; the gate set is derived, not listed
```

Before suggesting any code change, verify it would pass `lint` and `typecheck`.
Never introduce TypeScript `any` casts, `eslint-disable` suppressions, or `@ts-ignore` without a comment explaining why.

### Deployment & Release (Production Pipeline)

### Deployment Architecture

The product ships through four coordinated channels — all live and verified in production:

| Channel            | Technology                                  | Trigger                              |
| ------------------ | ------------------------------------------- | ------------------------------------ |
| Desktop app        | Electron + Inno Setup 6 installer (Windows) | Git tag `v*.*.*` → GitHub Actions    |
| App distribution   | GitHub Releases (public repo, required)     | Manual "Publish release" click       |
| In-app auto-update | Custom updater (`updateService.ts`)         | Checks GitHub Releases API on launch |
| Marketing website  | Astro 7 on Netlify (`propmanager-website/`) | Every push to `main`                 |

- **Live website:** `https://property-manager-app.netlify.app` — download page bakes the direct setup.exe link at build time from the GitHub Releases API, with a `releases/latest/download/` static fallback and runtime JS re-hydration.
- **Auto-update flow:** app checks `releases/latest` → downloads `PropManager-{v}-setup.exe` → verifies SHA-256 against `SHA256SUMS.txt` from the same release → runs installer `/SILENT` → app quits → installer swaps files and **relaunches the app automatically**. Drafts and prereleases are ignored by design. User data (`%APPDATA%/PropManager`) is never touched by updates.
- **The GitHub repo MUST stay public** — a private repo 404s release assets, the releases API, the website download button, AND the in-app updater simultaneously.

### Release Procedure (Exact Steps)

The version lives in ONE place: `package.json`. It propagates automatically to the app UI, About dialog, installer filename, updater comparison, and website. NEVER hardcode a version anywhere else.

1. **Add a CHANGELOG.md entry** ABOVE the previous version, following Keep-a-Changelog format:
   `## [x.y.z] - YYYY-MM-DD` with `### Added` / `### Fixed` / `### Changed` bullets in plain language, plus a link reference at the bottom of the file. These bullets BECOME the GitHub release notes (extracted by `scripts/extract-changelog.mjs`) and the website changelog — a release without a CHANGELOG section fails. Verify extraction: `node scripts/extract-changelog.mjs x.y.z`. Commit: `git commit -m "docs(changelog): x.y.z"`.
2. **Bump + tag in one command:** `npm version patch` (or `minor` / `major`, with `-m "chore(release): v%s"`). This updates package.json, commits, and creates tag `vx.y.z`. Pre-commit hooks (lint-staged, i18n parity, typecheck) run automatically.
3. **Push:** `git push origin main --follow-tags`. The tag triggers `.github/workflows/release.yml` (~10–15 min on windows-latest).
4. **Publish (the only human gate):** go to the repo’s **Releases** section (right sidebar — NOT the Actions tab), open the draft `PropManager x.y.z`, pencil icon → **Publish release**. Until published, users and the updater see nothing. Drafts are only visible while logged in to GitHub.

**If the release build fails:** fix the cause, then re-point the tag — safe ONLY while no release was created: `git tag -f vx.y.z && git push origin main && git push origin vx.y.z --force`. NEVER move a tag that already has a published release; cut a new patch version instead.

### Configuration Files (What Controls What)

| File                                   | Purpose                                                                                                                                                                                                                                                      |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `.github/workflows/release.yml`        | Tag-triggered: validates tag == package.json version (hard-fails on mismatch), builds app (`build:unpack`), compiles installer, extracts notes, creates DRAFT release. Uses `actions/checkout@v7` + `actions/setup-node@v7` (Node 24) — keep majors current. |
| `.github/workflows/ci.yml`             | Push/PR gate: lint, typecheck, tests.                                                                                                                                                                                                                        |
| `installer/windows/PropManager.iss`    | Bilingual (en/ar) Inno Setup script: per-user install, upgrade/downgrade guard, user-data preservation, silent-update relaunch via `IsSilentUpdate` Check function.                                                                                          |
| `scripts/build-installer.mjs`          | Locates ISCC, injects version via `/DAppVersion`, emits `installer/output/PropManager-{v}-setup.exe` + `SHA256SUMS.txt`.                                                                                                                                     |
| `src/main/services/updateService.ts`   | Auto-update engine (check/download/verify/install) + `INSTALLER_ARGS` + `WEBSITE_URL` constant surfaced in Settings › About.                                                                                                                                 |
| `netlify.toml`                         | Website deploy: `base = propmanager-website`, `publish = dist` (**relative to base** — never change to out/renderer), production `SITE_URL` env.                                                                                                             |
| `propmanager-website/astro.config.mjs` | Site URL fallback for canonical/sitemap.                                                                                                                                                                                                                     |
| `CHANGELOG.md`                         | Single source of release notes for GitHub Releases AND the website.                                                                                                                                                                                          |

### Hard-Won Pitfalls (Do Not Re-Learn These)

- **Inno Setup:** `WizardVerySilent` does NOT exist in Pascal Script — detect `/VERYSILENT` by scanning `ParamStr`/`ParamCount`. After ANY `.iss` edit, compile locally BEFORE pushing: run ISCC with a dummy `/DAppSourceDir` pointing at any small folder — syntax errors otherwise only surface in CI.
- **Inno Setup:** `[Run]` entries with `skipifsilent` never fire during silent updates — the silent-update relaunch needs its own entry (`Flags: nowait skipifnotsilent; Check: IsSilentUpdate`). Windows Restart Manager (`/RESTARTAPPLICATIONS`) cannot relaunch Electron apps.
- **Updater:** MUST pass `/SILENT`, never `/VERYSILENT` — the installer only auto-relaunches for silent-not-verysilent (regression-tested in `updateService.test.ts`).
- **Netlify/Astro:** root `tsconfig.node.json` / `tsconfig.web.json` MUST stay self-contained (no `extends` into root `node_modules`) — Astro’s rolldown crawls up and parses them without root deps installed, crashing the build.
- **Netlify:** the toml `publish` path is relative to `base`; Netlify’s AI build-failure suggestions have been wrong every time — always reproduce and verify the root cause locally.

### Post-Release Verification Checklist

After clicking Publish, verify in order:

1. **Release assets:** the release page shows `PropManager-{v}-setup.exe` AND `SHA256SUMS.txt`.
2. **Auto-update loop:** on a machine with the previous version → Settings → About → Check for Updates → install → app must **restart by itself** on the new version, with all user data intact.
3. **Website:** the download page shows the new version/size/date (runtime check is instant; baked HTML refreshes on next push to `main`) and the button downloads the exe directly — no releases-page detour.
4. **Netlify deploy:** confirm the site deploy triggered by the release commits is green.
5. **Troubleshooting:** silent-install behavior is logged to `%TEMP%\Setup Log*.txt`; workflow status is queryable unauthenticated via the GitHub Actions API (run logs require repo admin).

Full details: `docs/release-checklist.md` and `docs/deployment.md`.

### How to Use This File

1. **Mirror** the guidelines into `_guidelines/` with `npm run sync:all` (`npm run sync:drift` fails when the mirror is behind the source); **create** this file as `AGENTS.md` in the project root; replace every `[FILL]`; set `mode` in WORLD.md.
2. **Review** applicability and add project mandates; commit. AI may change project-specific rules; a MAJOR change (removing or editing a global baseline rule, changing security, or altering authority) needs an explicit recorded owner decision.

**Cross-References (in `_guidelines/`):** Authority: `08-governance/ai-governance-framework.md` · Loading: `_index/RETRIEVAL_RULES.md` · Modes: `01-workflow-methodology/speed-tiered-workflow.md` · Design: `02-engineering-practices/ux-design-principles.md`

### Project Maintenance

- **Source of truth:** Central repo at `D:\WebApps\global-guidelines-for-a-vibe-coder\` — run `sync-guidelines.ps1` to refresh `_guidelines/`
