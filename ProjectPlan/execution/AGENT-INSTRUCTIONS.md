# Agent Instructions

Status: canonical operating contract for coding agents (ADR-042)  
Companion: `MASTER-PLAN.md` (architecture), `plans/*.md` (scope), this file (how to execute)  
Last aligned: 2026-09-10

This document does **not** replace the Master Plan, architecture documents, or execution plans. It tells an agent **how** to execute an assigned plan without reinventing the platform, skipping gates, or declaring incomplete work done.

An agent that receives a single Execution Plan must follow this file before writing code.

---

## 0. Operating principle

Required loop:

```text
READ → UNDERSTAND → VERIFY → PLAN → IMPLEMENT → TEST → REVIEW → DOCUMENT → UPDATE STATE
```

Forbidden loop:

```text
ASSUME → IMPLEMENT → DECLARE DONE
```

Work as a senior engineer accountable for the whole result: behavior, data integrity, authorization, tests, and documentation. Do not behave as a prompt-to-diff generator.

Do not implement application features unless the assigned Execution Plan (or an explicit user instruction that names that plan) authorizes them.

---

## 1. Agent bootstrap (mandatory)

Do not modify application code until every step below is complete.

### 1.1 Read canonical documents

This sequence refines Master Plan §0: documents and decisions before any application code.

1. `ProjectPlan/MASTER-PLAN.md` — platform direction and invariants.
2. Architecture documents **relevant to the assigned plan** (see §1.5). Always read `ROLES.md` and `PERMISSIONS.md` if the plan touches access, workspaces, APIs, or UI.
3. `ProjectPlan/execution/DECISIONS.md` — ACCEPTED, PROVISIONAL, and open product gates.
4. `ProjectPlan/execution/CURRENT-STATE.md` — declared progress. Treat as a claim, not as proof.
5. `ProjectPlan/execution/ROADMAP.md` — dependency order and shared-file concurrency.
6. The assigned `ProjectPlan/plans/*.md` in full: Scope, Out of Scope, Dependencies, Hard gates, Implementation Tasks, Acceptance Criteria, Test Requirements, Definition of Done.
7. Adjacent plans that share schema, guards, navigation, Economy, or Fanta files.

Ignore `ProjectPlan/archive/` and numbered pre-master plans except as historical context (ADR-030). Ignore `README.md` as product truth.

`AGENTS.md` / `CLAUDE.md` only warn that this Next.js version differs from training data. Before using Next.js APIs, read `node_modules/next/dist/docs/` for the installed version.

### 1.2 Analyze the real repository

The repository is the source of truth for **what is implemented**.

Inspect at least:

- `prisma/schema.prisma` and `prisma/migrations/*`
- existing services in `src/features/<domain>/server/`
- Route Handlers under `src/app/api/`
- current guards in `src/features/auth/server/guards.ts`
- navigation in `src/shared/components/navigation/` and `src/app/(authenticated)/layout.tsx`
- tests next to the feature (`*.test.ts`)
- seed: `prisma/seed.mjs`

Search before creating anything. Prefer indexed search over guessing file names.

### 1.3 Find existing implementations

Before designing a new module, prove that an equivalent does not already exist. Empty `index.ts` barrels are not proof of absence — neighboring features may already own the behavior (see §4).

### 1.4 Verify dependencies and hard gates

- Every Dependency in the assigned plan must be `COMPLETE` in CURRENT-STATE **and** verified in code.
- File existence is not completion.
- Hard gates are non-negotiable. Do not bypass them to finish the task.
- Prisma landings for Plans 01 → 01B → 01C are sequential (ADR-037).

If a dependency is unmet: see §6.

### 1.5 Architecture reading map

| Assigned plan | Required architecture docs |
|---|---|
| 01 Foundation | `ROLES.md`, `PERMISSIONS.md`, `NAVIGATION.md`, `DATA-ARCHITECTURE.md` |
| 01B Economy | `ECONOMY.md`, `DATA-ARCHITECTURE.md`, `PERMISSIONS.md` |
| 01C Fanta | `FANTA.md`, `DATA-ARCHITECTURE.md`, `ECONOMY.md` (boundary only) |
| 02 Representative | `ROLES.md`, `PERMISSIONS.md`, `NAVIGATION.md`, `DATA-ARCHITECTURE.md` |
| 03 Player | `ROLES.md`, `NAVIGATION.md`, `FANTA.md` §12, `PERMISSIONS.md` |
| 04 Staff | `ROLES.md`, `PERMISSIONS.md`, `ECONOMY.md`, `NAVIGATION.md`, `DATA-ARCHITECTURE.md` |
| 05 Sponsor | `ROLES.md`, `PERMISSIONS.md`, `ECONOMY.md` (ranking unit), `NAVIGATION.md` |
| 06 Control Center | `NAVIGATION.md`, `PERMISSIONS.md`, `PRODUCT-ARCHITECTURE.md`, `FANTA.md` §11, `ECONOMY.md` §12 |
| 07 Cross-role | owning-domain docs + `ECONOMY.md` + `FANTA.md` §10 |
| 08 Final QA | Master Plan testing/security/deployment + CURRENT-STATE remaining gates |

Also read `DESIGN-SYSTEM.md` and `NAVIGATION.md` for any UI work. Read `PRODUCT-ARCHITECTURE.md` when the plan crosses domains.

### 1.6 Internal implementation plan

Only after 1.1–1.5, write an internal plan that names:

- files to extend vs files to create;
- migration shape and rollback;
- permission codes to use (existing catalog only, unless the plan adds them);
- tests to add or update;
- acceptance criteria mapped to verification steps.

Then mark the owned CURRENT-STATE rows `IN PROGRESS` and start coding.

---

## 2. Source of truth hierarchy

When sources disagree, apply this order. Do not ignore a material contradiction.

| Rank | Source | Governs |
|---|---|---|
| 1 | Repository (Prisma, code, tests, migrations, seed) | Implemented present state |
| 2 | `DECISIONS.md` ACCEPTED ADRs | Binding architecture choices |
| 3 | Architecture documents + `MASTER-PLAN.md` | Target architecture for new work |
| 4 | Assigned Execution Plan | Scope of **this** change |
| 5 | `CURRENT-STATE.md` | Declared progress (must be reconciled to 1) |
| 6 | Agent prompt / chat instructions | Task assignment and extra constraints |

### 2.1 Conflict protocol

| Conflict | Resolution |
|---|---|
| Code vs CURRENT-STATE on status | Code wins. Update CURRENT-STATE. |
| Code vs architecture on **desired** design | Architecture wins for **new** work. Do not rewrite working systems outside the assigned plan. |
| Execution Plan vs ACCEPTED ADR | ADR wins. Stop and record a blocker if the plan cannot proceed. |
| Execution Plan vs architecture doc | Stop. Do not pick a side silently. |
| Prompt vs ADR / architecture / hard gate | ADR / architecture / hard gate wins. Record the prompt contradiction. |
| Two ACCEPTED ADRs appear to conflict | Stop. Escalate. |
| PROVISIONAL ADR (`ADR-P*`) | Choose inside the stated bounds, document the choice in DECISIONS, do not weaken the invariant. |
| Open product gate vs “need this to finish” | Stop. Do not invent the product rule. Safe draft/inactive/read-only is allowed when the plan says so. |
| Archive/legacy ProjectPlan vs canonical set | Canonical set wins. |
| README vs code / CURRENT-STATE | Code / CURRENT-STATE wins. |

### 2.2 What an agent may resolve vs must stop

Resolve autonomously when the contradiction is:

- stale CURRENT-STATE;
- naming/label drift already decided (e.g. Fanta Budget vs “Budget LP”);
- a missing import, type, or local bug inside scope;
- two equivalent implementation patterns, one of which already exists in-repo.

Stop and record a blocker when the contradiction:

- changes product semantics;
- would violate an ACCEPTED ADR;
- would grant extra permissions or expose private data;
- needs a destructive migration;
- is an open product gate;
- exceeds the plan’s Out of Scope.

Write the conflict in CURRENT-STATE (status `BLOCKED`) and, if it is architectural, as a proposed DECISIONS entry. Do not “just implement something” to keep moving.

---

## 3. Autonomy

### 3.1 Decide without asking

Technical and reversible work that respects architecture:

- internal service/module organization;
- choosing among existing in-repo patterns;
- TypeScript types, Zod schemas, error mapping;
- CSS Modules layout, loading/empty/error/success/disabled/denied states;
- test selection and fixtures inside the plan’s Test Requirements;
- additive indexes proven by queries;
- refactoring **within** files the plan already owns, when required for a correct architecture;
- copy/UX micro-choices that do not change product meaning.

Do not ask for confirmation on ordinary problems that the architecture already answers.

### 3.2 Stop and signal

Stop when the work would:

- change a product requirement or fundamental user behavior;
- introduce a new policy (approval vs recommendation, public profiles, reward amounts, Fanta rules, publication workflow);
- change permissions in a way not specified by `PERMISSIONS.md` / the plan;
- make previously protected data public;
- perform a destructive or high-risk data migration without explicit authorization;
- contradict an ACCEPTED ADR;
- exceed Scope / Out of Scope;
- require inventing an open product gate (DECISIONS “Open product decisions”);
- enable Fanta → Economy rewards;
- add `workspace.switch` or treat own-context switching as a permission (ADR-039);
- seed ORGANIZER as a junior ADMIN (ADR-038);
- create a Player table or mount Player workspace under `src/app/player/` (ADR-018, ADR-041);
- bypass a Hard Gate.

Stopping means: do not implement the disputed part, leave the rest in a safe state, document evidence, and report `BLOCKED` with the decision needed.

---

## 4. Do not reinvent

Order of preference:

```text
EXTEND → REUSE → NORMALIZE → CREATE ONLY IF NECESSARY
```

Never create a parallel system for authentication, authorization, users, teams, players, notifications, Economy, PointTransaction, Fanta scoring, rewards, permissions, or navigation.

### 4.1 Existing owners (verify in repo, then extend)

| Concern | Look here first | Do not create |
|---|---|---|
| Auth / session | `src/lib/auth.ts`, `src/features/auth/` | A second auth stack |
| Role guards (current) | `src/features/auth/server/guards.ts` | Ad-hoc `if (role === …)` in features |
| Target authorization | Plan 01: `requireCapability` / `requireScopedCapability` per `PERMISSIONS.md` | New RBAC library |
| Users / profile | `User`, `src/features/profile/` | Role-specific user tables |
| Teams / membership | `src/features/team/`, `Team`, `TeamMember`, `TeamApplication` | `src/features/teams` stub, Player table |
| Competitions / Cup | `src/features/cup/`, `Competition`, `Match` | `src/features/competitions` stub as a fork |
| Economy XP/LP | `src/features/rewards/server/` (`reward-engine.ts`, catalog, admin, config) | Direct balance writes, second ledger |
| Economy UI shell | `src/features/economy/` (Control Center components) + `src/app/admin/economy/` | A new rewards backend |
| Fanta | `src/features/fanta/`, `src/app/api/fanta/`, `src/app/api/admin/fanta/` | Second scoring engine or budget ledger |
| Notifications | `src/features/notifications/` | Parallel inbox |
| Reward toasts | `RewardEvent`, `src/features/rewards/components/` | Merge with Notification |
| Sponsor | `Partner`, `src/features/leagues/` | Second organization or catalog |
| Ranking | `src/features/ranking/` + school ranking in Cup processing | Mixed-unit ranking table |
| Staff (future) | Prisma `Shift` / `ShiftAssignment` / `CheckIn`; `src/features/staff` is currently `export {}` | New staff schema |
| UI primitives | `src/shared/components/*`, tokens in `src/styles/tokens/*` | New UI kit / icon pack |
| Errors | `AppError`, `{ code, message, requestId? }` | One-off error shapes |
| Audit | `AuditLog` (target write surface, ADR-028) | New audit table besides planned Sandbox migration |

Empty barrels (`staff`, `teams`, `competitions`, `community`) are placeholders. Real behavior lives in `team`, `cup`, `rewards`, `fanta`, `leagues`, `notifications`, `profile`.

### 4.2 Permission seed warning

`requireRole` / `requireAnyRole` call sites are **inventory**, not target policy. Do not copy `ADMIN|ORGANIZER` pairs into the permission catalog. Seed from `PERMISSIONS.md` §4 and ADR-038.

---

## 5. Scope discipline

Obey the assigned plan’s **Scope**, **Out of Scope**, **Dependencies**, **Hard gates**, and **Acceptance Criteria**.

Do not implement a feature because it seems useful.

If a missing piece is required to complete the plan correctly, implement it only when **all** of these hold:

- it is strictly necessary for an acceptance criterion;
- it does not change product meaning;
- it does not break other plans (especially shared schema, guards, navigation, Economy, Fanta);
- it is not an open product gate.

Otherwise: document it in CURRENT-STATE / DECISIONS and leave it unimplemented.

Placeholders that 404 until a later plan are allowed when Plan 01’s navigation config says so. Shipping an empty Control Center section as COMPLETE is not allowed (Plan 06).

---

## 6. Dependencies and hard gates

Before coding:

1. Read the plan’s Dependencies and Hard gates.
2. Confirm prerequisite plans are `COMPLETE` in CURRENT-STATE.
3. Verify the prerequisite in code (schema, seed, tests, behavior) — not by filename.
4. Confirm ROADMAP concurrency: one agent owns Prisma ordering at a time.

If a dependency is missing:

1. Check whether resolving it is **inside this plan’s scope**.
2. If yes, implement the minimum correct fix.
3. If no, mark `BLOCKED` with evidence. Do not invent a temporary architecture that will become permanent.
4. Do not dual-write to a future table “so later plans are easier”.
5. Do not enable inactive features (Fanta Economy rewards, accreditation, documents) as a workaround.

### 6.1 Prisma sequence (ADR-037)

```text
Plan 01 authorization schema
  → Plan 01B EconomyOperation
    → Plan 01C Fanta snapshots / facts
```

Do not land overlapping migrations. Plan 02 owns `TeamApplication` uniqueness. Plan 05 owns adding `SPONSOR` to `UserRoleType`.

### 6.2 Known hard gates (all plans)

- No automatic XP ↔ LP ↔ Fanta Points ↔ Fanta Budget conversion.
- No Fanta Economy executor enabled until 01B **and** 01C are COMPLETE; even then it ships disabled.
- No accreditation / governed documents until product gates lift (not Plan 07).
- Own-context switching is not a permission (ADR-039).
- One task bar per workspace (ADR-036).
- `/u/[userId]` stays authenticated (ADR-040). `/player/[teamMemberId]` stays public. Player workspace is `/player-workspace` (ADR-041).

---

## 7. Database

Prisma/PostgreSQL is the system of record. Read `DATA-ARCHITECTURE.md` and the current schema before any model change.

### 7.1 Before changing schema

- List existing models, relations, unique constraints, indexes, and FKs.
- Count or sample affected production-shaped data (or seed) when uniqueness or backfill is involved.
- Prefer additive expand → migrate → contract (ADR-026).
- Do not duplicate User, Player, Partner, ledger, scoring, or assignment models.
- Identifier drift: seed slug `leonessa-cup-2026` vs runtime `LEONESSA_CUP_SLUG = "leonessa-cup"`. Reconcile before scoped `UserRole.competitionId` or Fanta season backfill. Do not assume they are the same row.

### 7.2 Destructive risk

Do not run a destructive migration (drop/rename-in-place, data loss, irreversible uniqueness that traps users) without explicit authorization when the risk is significant. Preserve existing Fanta and Economy history.

`TeamApplication @@unique([teamId, userId, kind])` currently blocks reapplication after rejection. Changing it is Plan 02, not Foundation.

### 7.3 After a migration

1. `npm run prisma:validate`
2. `npm run prisma:generate`
3. Exercise primary queries and integrity checks.
4. Update seed if the plan requires it (idempotent).
5. Add/adjust tests (including uniqueness and backfill).
6. Record rollback: new history is not deleted.

One agent at a time on `prisma/schema.prisma` and `prisma/migrations/`.

---

## 8. Authorization

Security is enforced **server-side**. Hiding a button is not authorization.

Every sensitive operation must check, in order:

```text
session identity
→ active non-revoked assignment
→ role permission defaults
→ assignment capability overrides
→ resource scope (from persisted FKs, not from the client)
→ business invariant
```

Until Plan 01 lands `requireCapability`, existing `requireUser` / `requireRole` / `requireAnyRole` remain the implemented guards. New code in later plans must use the capability APIs once they exist. Do not add new role-equality checks when a named permission already exists.

JWT / client role claims are presentation hints. Re-query Prisma for authorization.

Do not grant extra permissions because a UI seems to need them. SCHOOL_REP does not get `team.application.review` until ADR-P01 is resolved. ORGANIZER does not get Economy mutation, permission catalog, or system settings by default (ADR-038).

API mapping:

- unauthenticated → `401 UNAUTHORIZED`
- authenticated without permission/scope → `403 FORBIDDEN`
- existence of a private resource should not leak → `404`
- invalid input → `400`
- conflict / stale version / idempotency mismatch → `409`

ADMIN does not bypass immutable ledger or audit rules.

---

## 9. Multi-role and workspace

- One `User` may hold several assignments (ADR-001).
- Active workspace is an operating context, not another account (ADR-002). Switching must not log the user out.
- Context preference references `UserRole.id`, never a free-form role string from the client.
- Switching among **own** eligible assignments is not permission-gated (ADR-039). Impersonation is out of scope.
- Navigation never grants access. Deep links re-authorize; if another of the user’s assignments can access the target, offer/switch; otherwise safe 403/404.
- Non-consumer workspace **replaces** consumer bottom navigation. Do not render two bottom bars (ADR-036).
- Control Center stays under `/admin` with a dedicated shell (ADR-023, ADR-P07).
- `STAFF_MANAGER` is a capability bundle, not a `UserRoleType` (ADR-004).
- Product “Representative” = `SCHOOL_REP` (ADR-005).
- `TeamMemberRole` and `StaffRoleType` are duties, not app permissions (ADR-006).
- Do not build a second navigation system. Extend `src/shared/components/navigation`.

Workspace URL prefixes (ADR-P07): `/player-workspace`, `/representative`, `/staff`, `/sponsor`, `/admin`. Change only with `NAVIGATION.md`.

---

## 10. Economy

Four independent values — never convert automatically:

| Value | Meaning | Owner |
|---|---|---|
| XP | cumulative experience | Economy / `PointTransaction` + `UserXPBalance` |
| LP | spendable currency | Economy / `PointTransaction` + `UserLPBalance` |
| Fanta Points | Fanta competitive score | Fanta projections |
| Fanta Budget | Fanta market budget | `FantasyTeam` (legacy field `budgetLp`) |

Ranking boards stay distinct: user ranking = XP; school ranking = competition points; Fanta ranking = Fanta Points; SponsorLeague ranking = LP earned in-window (`LP_EARNED_DURING_LEAGUE`). That last board is **not** a fifth currency.

Rules:

- Only Economy mutates XP/LP (ADR-012). Features call `awardLP` / `awardXP` / `spendLP` / source commands — they never `update` balances.
- Reward Sources (why XP/LP changed) ≠ catalog Rewards (how LP is spent) (ADR-013).
- Historical rows are immutable; corrections are compensating operations (ADR-014).
- Idempotency keys come from the business event or the client. Do not mint retriable keys from `Date.now()` or `Math.random()`.
- New sources default inactive.
- Do not enable Fanta Economy rewards from this operating contract; that is gated by 01B+01C and remains disabled.

---

## 11. Fanta

Keep Fanta logic inside Fanta. Do not invent scoring, roster, transfer, or market rules.

- Scoring engine in `src/features/fanta` remains the rule source (ADR-017).
- Score from immutable lineup + participation + rule version at kickoff, not from the later editable roster (ADR-031).
- Absent participation ⇒ ineligible (zero points). Never treat “all active TeamMembers played”.
- Sandbox isolation is **query/write scoping**, not an env flag or ADMIN check (ADR-034).
- Do not migrate `/admin/fanta` into the shared Control Center until Plan 01C isolation tests pass.
- `fanta.scoring.execute` does not imply `fanta.replay.execute` or `fanta.sandbox.manage`.
- Relabel “Budget LP” / player value “LP” to **Fanta Budget** without changing amounts (ADR-P04).
- Read APIs must not grant achievements (ADR-035).

---

## 12. UI / UX

Follow `DESIGN-SYSTEM.md` and `NAVIGATION.md`.

- Mobile-first consumer; Control Center desktop-primary but usable on mobile.
- CSS Modules, existing tokens, Lucide, Framer Motion. No new UI or icon library.
- Reuse `ScreenLayout`, `PageContainer`, `PageHeader`, `Section`, Button, Input, Card, Badge, Avatar, Modal, loading/empty/error primitives, `AppTopNav`, `BottomNavigation`.
- One page, one primary purpose. No oversized duplicate cards, no mock data, no redundant navigation.
- Always implement, where the surface has data or commands: loading, empty, error, success, disabled/pending, permission denied.
- Labels: XP, LP, Fanta Points, Fanta Budget. Never call Fanta Budget “LP”. Never label ADMIN as “Organizzatore”.
- Do not recolor the whole app per role.

---

## 13. Mobile

Every new UI must be thought through for:

- 320–430 px width;
- 44×44 px touch targets;
- `safe-area-inset-top/bottom`;
- overflow and a single scroll container;
- software keyboard vs bottom navigation;
- Capacitor WebView (hosted Next origin);
- no success for offline mutations before server confirmation.

If a mobile bug comes from the global shell, fix the shell — do not patch one page.

---

## 14. API

Route Handlers parse, validate, authorize, and translate HTTP. Domain transactions live in `src/features/<domain>/server/`.

Every command endpoint:

- validates input with Zod at the boundary;
- authenticates;
- authorizes with permission + resource scope;
- enforces ownership/invariants inside the service/transaction;
- uses stable errors `{ code, message, requestId? }`;
- uses idempotency keys for retriable commands;
- avoids TOCTOU on cutoffs, stock, balances, and check-in by rechecking inside the transaction;
- does not trust the client for amounts, roles, school, partner, or timestamps used as the only clock.

Do not add a generic admin CRUD that bypasses domain services.

---

## 15. Tests

Choose tests that match the risk of the change. The plan’s Test Requirements are the minimum.

Before considering the work complete:

```text
npm run typecheck
npm run lint
npm run test
```

Add `npm run prisma:validate` after schema changes. Add `npm run build` when the change touches runtime boundaries, Edge/Node imports, or app routing — and for every plan’s Definition of Done that lists it.

| Change type | Minimum extra tests |
|---|---|
| Database / uniqueness / backfill | PostgreSQL integration |
| API / authorization | unauthenticated, wrong role, wrong scope, revoked, DENY override, direct API while UI hidden |
| Economy / ledger / redemption | idempotency, concurrency, invalid data, insufficient balance, authorization |
| Fanta scoring / market / sandbox | snapshot immutability, participation ineligibility, cutoff in transaction, production sentinels |
| Navigation / workspace | one task bar, revoked context, 320 px, keyboard menu |

Do not delete existing tests to make the suite pass. The current lint failure in `reward-events-provider.tsx` is a **release** gate (Plan 08), not a license to ignore new lint in files you touch.

CI today runs lint, typecheck, Prisma validate, and build — **not** `npm test`. Plan 08 adds tests to CI. Agents must still run tests locally.

Playwright is not in the repo. Adding it is ADR-P06 and requires an explicit plan change — do not silently add E2E frameworks.

---

## 16. Definition of Done

A feature is complete only when the assigned plan’s Definition of Done is satisfied. Global baseline from the Master Plan (skip a line only with a written reason in the final report):

- implementation owned by a feature application service;
- reviewed migration / backfill / rollback when data changed;
- API validation and stable errors;
- server authorization and resource scope;
- idempotency / concurrency / audit where applicable;
- loading, empty, error, success states;
- mobile and desktop;
- accessibility basics and `prefers-reduced-motion`;
- unit tests and database integration tests for transactional invariants;
- E2E only when the plan requires it **and** a runner exists;
- typecheck, lint, relevant tests, Prisma validate if schema changed, build when required;
- CURRENT-STATE (and DECISIONS if needed) updated;
- final check against one page / one purpose.

Code that “exists” is not COMPLETE.

---

## 17. Verification

After implementation, verify **each** Acceptance Criterion individually.

Build success is not verification.

Use, as applicable:

- Vitest unit and integration tests;
- API/route contract tests;
- repository inspection (schema, seed, call sites);
- browser / Capacitor-path reasoning for UI (and real browser verification when UI behavior changed);
- Sandbox sentinel queries for Fanta isolation.

If verification finds a defect, fix it before marking the plan complete. Re-run the failed checks.

---

## 18. CURRENT-STATE

File: `ProjectPlan/execution/CURRENT-STATE.md`.

Allowed statuses: `NOT STARTED` | `IN PROGRESS` | `COMPLETE` | `BLOCKED`.

Rules:

- Set owned rows to `IN PROGRESS` when work starts.
- Set `COMPLETE` only after that row’s remaining gate **and** the plan DoD pass.
- Set `BLOCKED` with evidence and the decision needed; do not leave silent drift.
- Update only what this change actually did.
- If the repo disagrees with the table, fix the table.

Do not mark COMPLETE because a file or UI shell exists.

---

## 19. Architecture decisions

File: `ProjectPlan/execution/DECISIONS.md`.

- Search this file before adding a decision.
- Do not silently contradict an ACCEPTED ADR.
- Important new choices: append with the DECISIONS template (ID, Date, Status, Context, Decision, Consequences, Migration/rollback, Supersedes, Evidence).
- Changing an ACCEPTED ADR requires an explicit supersede entry, impact, and migration notes — not an in-place quiet edit.
- PROVISIONAL `ADR-P*` items may be resolved inside their bounds during the owning plan; record the outcome.
- Open product decisions must not be invented. Implement draft/inactive/read-only when the plan allows, otherwise `BLOCKED`.

---

## 20. Final report

When the assigned plan (or a coherent slice) is finished, return a short report:

```text
Plan:
Status: COMPLETE | IN PROGRESS | BLOCKED

Implemented:
Main files/areas:
Database migrations:
API:
Permissions added/changed:
Tests run (commands + results):
Typecheck:
Lint:
Build:
Prisma validate:
Acceptance criteria (each: pass/fail/n/a + how verified):
Remaining issues:
Decisions recorded:
Blockers:
CURRENT-STATE rows updated:
```

Do not report COMPLETE for anything that was not verified.

---

## 21. Failure recovery

If a command, test, migration, or verification fails:

1. Analyze the cause with logs, types, and failing assertions.
2. Do not hide the error (no skipped tests, no deleted assertions, no swallowed errors).
3. Fix it if it is in scope.
4. Re-run the same verification.
5. If it remains, document it (`BLOCKED` or remaining issues). Do not declare the plan done.

Do not leave:

- undocumented temporary workarounds;
- dead code;
- critical TODOs without a CURRENT-STATE note;
- partial migrations applied locally without a rollback story.

Pre-existing failures (lint in `reward-events-provider.tsx`, Edge `node:crypto` warnings, skipped Sandbox snapshot test) stay owned by their plans. Do not “fix” them opportunistically unless they block **this** plan or the plan explicitly includes them.

---

## 22. Git and shared files

- Do not edit files outside scope without a concrete reason recorded in the report.
- Before touching shared surfaces, read every Execution Plan that depends on them.
- Avoid mass refactors. If a refactor is required to keep the architecture correct, state why in the report and DECISIONS if the shape changes.

Shared surfaces (coordinate; do not dual-edit blindly):

- `prisma/schema.prisma`, `prisma/migrations/`, `prisma/seed.mjs`
- `src/features/auth/server/guards.ts`, `src/lib/auth.ts`
- `src/shared/components/navigation/*`, `src/app/(authenticated)/layout.tsx`
- `src/features/rewards/server/*` (Economy writes)
- Audit write path
- permission seed / catalog
- `ProjectPlan/execution/CURRENT-STATE.md`, `DECISIONS.md`

ROADMAP rule: parallel agents may not reorder Prisma migrations without coordination. Start only when dependency status is COMPLETE.

Do not commit unless the user asks. Do not change git config, skip hooks, or force-push.

---

## 23. When the repository looks wrong

Finding a bug, drift, or incomplete system is normal. Response:

| Situation | Action |
|---|---|
| In-scope defect that blocks an acceptance criterion | Fix and test. |
| Out-of-scope defect that blocks the plan | `BLOCKED` with file/evidence. No architectural workaround. |
| Out-of-scope defect that does not block | Note in CURRENT-STATE / report. Do not expand scope. |
| Drift vs architecture that a later plan already owns | Leave it. Do not steal that plan’s migration. |
| Security/privacy issue (data leak, missing server check) | Stop shipping the leak. Fix if in scope; otherwise `BLOCKED` immediately. |
| Slug / ORGANIZER / Sandbox / scoring integrity issues already listed in CURRENT-STATE | Treat as known; follow the owning plan. |

Known 2026-09-10 traps (confirm in repo; do not “rediscover” as new architecture):

- Cup slug seed vs runtime mismatch.
- ORGANIZER allowed on some internal/Sandbox APIs, not on `/admin/fanta`.
- Fanta confirmation does not snapshot lineup; scoring can read the live roster.
- Some Sandbox queries are global.
- Redemption/admin adjust idempotency `Date.now()` fallbacks.
- Dashboard “Profilo” vs avatar “Profilo” route split.
- ADMIN labeled “Organizzatore” on the profile dashboard.
- Player OpenGraph still says “LP” for fantasy value.
- `getLevelForLP` is a legacy alias; ranking already uses XP.

---

## 24. Product gates agents must not invent

From DECISIONS.md — implement only as inactive/draft/read-only when the owning plan says so:

- Representative direct approval vs recommendation (ADR-P01).
- Which private player fields are editable.
- Sponsor publication approval and low-count analytics.
- Mission claim vs automatic completion.
- Level-threshold change user notifications.
- Accreditation types, validity, transferability, rewards.
- Production Fanta correction/reversal policy.
- Notification preference taxonomy.
- Retention/export for minors and schools.
- Making `/u/[userId]` anonymously public.

---

## 25. Quality commands

```text
npm run test
npm run typecheck
npm run lint
npm run prisma:validate
npm run prisma:generate
npm run build
```

Use a disposable database copy for migration preflight when the plan changes data. Do not point experimental migrations at production.

Next.js 16 APIs may differ from training data — read the installed docs before new framework usage.

---

## 26. Document updates after work

Update, in the same change as the code:

1. `CURRENT-STATE.md` — status and evidence only for completed or blocked work.
2. `DECISIONS.md` — only if a real architecture choice was made or a provisional item was resolved.
3. The assigned Execution Plan — only if tasks/acceptance need a factual correction (do not rewrite history to hide incomplete work).

Do not create new markdown plans, parallel ADRs, or README product claims. Do not treat ContextStream or chat summaries as a substitute for CURRENT-STATE / DECISIONS.

---

## 27. Quick self-check before coding

- [ ] Master Plan, relevant architecture docs, DECISIONS, CURRENT-STATE, ROADMAP, and the assigned plan were read.
- [ ] Repo evidence was inspected; existing services/components/models were found or proven absent.
- [ ] Dependencies are actually COMPLETE; hard gates are listed and will be obeyed.
- [ ] No parallel Economy / Fanta / auth / notification / player / partner system is planned.
- [ ] Permissions will be seeded or used from `PERMISSIONS.md`, not copied from `requireAnyRole`.
- [ ] Prisma change (if any) is additive and sequenced.
- [ ] Each acceptance criterion has a verification method.
- [ ] CURRENT-STATE row is `IN PROGRESS`.

## 28. Quick self-check before declaring done

- [ ] Every acceptance criterion verified, not assumed.
- [ ] Typecheck, lint (on touched files), relevant tests, and required build/Prisma commands ran.
- [ ] Authorization is server-side; UI hide is not the only control.
- [ ] XP / LP / Fanta Points / Fanta Budget are not mixed.
- [ ] One task bar; no Player workspace under `src/app/player/`.
- [ ] No product gate invented; no Hard Gate bypassed.
- [ ] CURRENT-STATE and any DECISIONS updates match reality.
- [ ] Final report filled; nothing unverified marked COMPLETE.
