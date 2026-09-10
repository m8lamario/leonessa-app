# Leonessa Platform Master Plan

Status: canonical source of truth  
Baseline date: 2026-09-08  
Last critical review: 2026-09-10  
Scope: architecture and execution planning only; no application feature is implemented by this document set.

## 0. How to use this plan

Read in this order:

1. `MASTER-PLAN.md`
2. `execution/AGENT-INSTRUCTIONS.md` — how to execute plans (mandatory before application code)
3. `execution/DECISIONS.md`
4. `execution/CURRENT-STATE.md`
5. architecture document for the assigned area
6. relevant `plans/*.md`
7. current code, Prisma schema/migrations, and tests

The older numbered ProjectPlan files remain historical requirements and implementation records. Where they conflict with current code or this canonical set, current Prisma/code establishes present state and this set governs future architecture. Agents update CURRENT-STATE and DECISIONS with their work. How they work is defined in `execution/AGENT-INSTRUCTIONS.md`; this file does not repeat that procedure.

## 1. Executive architecture

Leonessa is a modular Next.js application with one account, several role assignments, and context-specific workspaces. It remains a modular monolith: App Router and Route Handlers at the edge, feature application services as use-case boundaries, Prisma transactions over PostgreSQL, and Capacitor as a remote hosted shell.

```text
Account / User
  ↓ chooses a server-validated active assignment
Workspace context
  ↓ resolves permissions and resource scope
Feature application service
  ↓ validates domain state and owns transaction
Prisma / PostgreSQL
  ↓ creates durable events/audit
Web + Capacitor UI
```

Do not create parallel auth, users, teams, Economy, notifications, Fanta scoring, or reward systems.

## 2. Verified current architecture and stack

- Next.js 16.3 App Router, React 19, TypeScript strict and typed routes.
- CSS Modules, shared custom components/tokens, Lucide, Framer Motion.
- Prisma 6.19/PostgreSQL with 63 models, 27 enums, and 24 migrations; the inspected local database had no datamodel drift.
- Auth.js/next-auth v4, Prisma adapter, JWT sessions, Google and Credentials.
- TanStack Query and Zustand available; server components/services currently dominate reads.
- Capacitor 7 Android/iOS using configured hosted URL; push, haptics, keyboard, deep links.
- Firebase Admin/FCM, Resend, Pino, Sentry, Zod, Vitest.
- GitHub CI currently runs lint, typecheck, Prisma validate, build; tests are not in CI.

Feature slices generally follow `src/features/<domain>/{components,lib,server,types}`. Some planned domains (`staff`, `competitions`, `community`, `teams`) are empty export placeholders; actual team/competition behavior currently lives in `team`, `cup`, dashboard, and route handlers.

## 3. Current product map

### Working foundations to preserve

- registration/onboarding/email verification/password recovery;
- multi-row roles and active-role database rechecks;
- consumer dashboard and responsive global shell;
- teams, matches, ESL sync, school ranking, live match/follow;
- Fanta team, reserves, lineup, market, scoring, values, profiles, social, Sandbox Control Center;
- XP/LP balances, ledger, configurable sources/levels, reward catalog/redemption/admin controls;
- referral antifraud/completion and predictions;
- profile showcase/public profile/search/follow/comparison;
- in-app notification inbox, push devices/delivery;
- Partner/SponsorLeague administration and league rankings.

### Partial or absent areas

- no permission/capability catalog or resource policy layer;
- no active workspace switch;
- no Representative, Player, Staff, or Sponsor operational workspace;
- no application review/membership provisioning;
- no staff services/API/UI despite complete base schema;
- no unified Control Center;
- no governed documents/media or accreditation persistence;
- content exists only as schema/Sandbox data;
- API/error/audit/rate-limit patterns are inconsistent;
- Fanta confirmation does not snapshot the lineup and production scoring can read a later editable roster;
- player participation and per-match Fanta facts are not complete/versioned;
- some Sandbox queries are global and do not prove isolation from production records;
- processed official result corrections do not reconcile ranking, predictions, Fanta, and Economy effects;
- production scheduling relies on process-local intervals;
- integration/E2E/mobile release coverage is missing.

Detailed status is in `execution/CURRENT-STATE.md`.

## 4. Duplication and overlap to resolve

1. `UserRole` vs TeamMember roles vs StaffRoleType: keep all, but define identity access, team duty, and shift duty separately.
2. STAFF vs STAFF_MANAGER: one STAFF role; manager is capabilities.
3. Partner vs Sponsor: Partner is organization; SPONSOR is scoped user access.
4. Notification vs RewardEvent: durable inbox/delivery vs ephemeral reward feedback; connect by reference, do not merge.
5. AuditLog vs SandboxAuditLog: converge writes on one audit service.
6. Economy XP/LP rows vs per-feature reward fields: Economy owns effects; feature fields are migrated or snapshots, not another ledger.
7. Fanta `budgetLp` vs LP: legacy name only; rename to Fanta Budget without changing mechanics.
8. Profile vs Account/Settings: separate identity, configuration, notifications, and applications.
9. Current feature stubs vs actual `cup`/`team` implementations: consolidate exports incrementally; do not fork new services.
10. Mock Cup fallback utilities vs real-data policy: production paths fail visibly; mock data remains test/dev-only.

## 5. Roles, permissions, workspaces

Canonical roles:

- USER
- PLAYER
- REPRESENTATIVE (`SCHOOL_REP` in schema)
- STAFF
- SPONSOR (planned)
- OPERATIONS (`ORGANIZER`)
- ADMIN

One user may have several assignments and scopes. STAFF_MANAGER is not a role. Active workspace references an eligible assignment and changes navigation/default scope without changing authentication.

Authorization order:

```text
session identity
→ active non-revoked assignment
→ role permission defaults
→ assignment capability overrides
→ resource scope
→ business invariant
```

STAFF_MANAGER is a capability bundle, never a `UserRoleType`. ORGANIZER is not a junior ADMIN: default operations grants exclude role/permission administration, secret/system settings, and Economy mutation (sources, levels, adjustments, Fanta reward rules). Switching among a user's own eligible assignments is not permission-gated (ADR-039).

See `ROLES.md` and `PERMISSIONS.md`.

## 6. Account and identity

`User` remains the person/account. Auth.js Account/Session/VerificationToken remain authentication persistence. JWT contains minimal identity/presentation claims; sensitive authorization rechecks Prisma.

Information architecture:

- Profile: public/private Leonessa identity, progression, achievements and real statistics.
- Account/Settings: credentials, privacy, consent and preferences.
- Notifications: durable activity history.
- Applications: opportunities, submissions and decisions.

Role-specific data is linked through assignments/memberships, not copied into User.

## 7. Navigation

Global top navigation remains Logo, XP, LP, Avatar with compact mobile formatting. Avatar includes profile, notifications, applications, settings, logout, and “Visualizza come”.

Consumer bottom navigation remains Home/Fanta/Ranking/LP **only while USER is the active workspace**. A Player, Representative, Staff, or Sponsor workspace **replaces** that bar with its task navigation. Do not render two bottom bars. Control Center keeps the existing `/admin` prefix and a dedicated shell with no consumer bottom nav.

`/u/[userId]` is the Leonessa identity profile and is currently authenticated. `/player/[teamMemberId]` is the public sporting/Fanta profile. The private Player workspace is `/player-workspace` and must not be mounted under `src/app/player/`.

See `NAVIGATION.md`.

## 8. Data architecture

Extend existing aggregates additively:

- `UserRole` gains explicit scope relations;
- Permission, RolePermission, assignment capabilities, context preference;
- EconomyOperation groups immutable XP/LP lines;
- governed MediaAsset/Document only when document flows start;
- Accreditation and immutable scans when product rules are approved;
- one richer AuditLog surface.

Use explicit FKs and CHECK constraints, soft delete for critical mutable aggregates, immutable records for financial/authorization/operational history, and expand/migrate/contract for destructive changes.

See `DATA-ARCHITECTURE.md`.

## 9. Backend architecture

Each feature owns:

```text
components/  presentation
lib/         pure domain logic
server/      application services, policies, Prisma transactions
types/       public contracts
index.ts     supported public exports
```

Route handlers parse/validate/translate HTTP. They do not contain domain transactions. Server Components compose read models. Cross-domain integration calls public application services or uses a transactional outbox when work cannot complete synchronously.

No microservices are planned. External boundaries (ESL, FCM, Resend, Cloudinary/storage) remain adapters.

## 10. API architecture

Route Handlers are the contract for web and Capacitor:

- resource-oriented reads and explicit command endpoints for state transitions;
- Zod validation at every external boundary;
- stable `{ data }` success where useful and `{ code, message, requestId }` errors;
- cursor pagination/filter bounds for lists;
- idempotency key for retriable commands;
- `401` authentication, `403` permission, privacy-safe `404`, `409` conflict;
- same-origin/CSRF protection for cookie-authenticated mutations;
- rate limits on authentication, public search, referral, redemption, check-in, and high-risk commands;
- OpenAPI generation is optional and must derive from maintained schemas, not drift-prone manual copies.

## 11. Authentication

Preserve current Google/Credentials/Auth.js flow, bcrypt hashes, onboarding, email verification and recovery. Harden:

- generic password-reset responses;
- session invalidation/security events where required;
- rate limiting beyond email resend;
- OAuth/onboarding consistency;
- secure cookie/origin configuration;
- optional step-up auth for high-risk Control Center actions.

Do not put active workspace authority solely in JWT.

## 12. Authorization and security

Implement Plan 01 before role workspaces. Resource scope is always derived from persisted relations. The frontend never declares its role, balance, Partner, school, team, or reward amount as authoritative.

Security minimum:

- least privilege/default deny;
- no secrets/PII in logs or client env;
- validated uploads and signed provider interactions;
- immutable audit/ledger;
- atomic guarded balance/stock/check-in operations;
- bounded serialization retry;
- opaque hashed QR/accreditation tokens;
- privacy classification for minors;
- retention/export/deletion policies before sponsor/document rollout;
- dependency and Sentry review in release phase.

## 13. Control Center

Target:

```text
Dashboard
People: Users, Teams, Players, Representatives, Staff, Sponsors
Competition: Competitions, Matches, Events
Engagement: Fanta, Economy, Rewards, Missions, Leagues
Operations: Accreditations, Notifications, Content
Governance: Roles, Permissions, Audit Log, System, Settings
```

Existing Economy, Fanta Sandbox, and Leagues panels migrate into this `/admin` shell. Each section delegates to its domain service and has its own permission. ORGANIZER receives scoped operational access; ADMIN is reserved for broader governance/security.

Do not expose Fanta Sandbox through the shared shell until Plan 01C has proven query-level isolation. Current code is inconsistent: `/admin/fanta` and `/api/admin/fanta/*` are ADMIN-only, while `/api/dev/*` sandbox guards and `/api/internal/fanta/scoring` allow ORGANIZER. Foundation must map each endpoint to an explicit permission rather than preserving that split accidentally.

## 14. Economy, LP, XP, levels, rewards

Economy rules:

- XP cumulative, levels configurable, not spendable.
- LP spendable with transaction history.
- reward sources configure XP and/or LP effect.
- catalog Rewards are independent LP spending offers.
- admin adjustments always produce operation, ledger, actor, reason, reference, audit.
- historical values never change when configuration changes.
- reward redemption is server-side, atomic, idempotent, balance/stock guarded.
- RewardEvent is a global accessible feedback outbox.

Current implementation is substantial but still relies on fallback constants, heuristic operation grouping, partial condition handling, and custom penalty logic. Harden rather than rebuild.

See `ECONOMY.md`.

## 15. Fanta

Fanta remains separate:

- Fanta Budget → market/roster;
- Fanta Points → performance/ranking.

Preserve the single scoring engine and all current game values, but do not treat current production persistence as complete. Scoring must use immutable lineup, participation, official-result, and rule versions valid at kickoff; per-match facts must make aggregates rebuildable. Every Sandbox query/write must be dataset-scoped and tested against production sentinels. Correct LP terminology without changing game values. Optional Fanta Economy rewards remain inactive until these integrity gates and finalized-result idempotency exist.

See `FANTA.md`.

## 16. Competition management

Official Competition/School/Team/Match/MatchEvent data remains canonical. ESL sync upserts external records, but a correction after processing currently alerts and overwrites source data without reconciling every derivative. Planned Control Center operations need explicit received/approved revisions, source provenance, optimistic concurrency, impact preview, audit, and replay across SchoolRanking, predictions, Fanta, notifications, and compensating Economy operations.

School ranking values are competition ranking points, not XP/LP. Existing hardcoded win/draw rules remain until a separate competition-rule decision; do not move them into Economy.

Process-local scheduled sync is not a reliable production scheduler. Move invocation to deployment-managed jobs with DB locking/idempotency.

## 17. Teams, players, representatives

- Team is scoped to Competition+School.
- TeamMember is membership and player/team-staff source.
- Player is not a new table.
- Representative manages only assigned school/team workflows.
- application decisions atomically provision membership/context and audit/notify.
- official results and broad role administration stay outside Representative/Player permissions.

## 18. Staff

Reuse Shift, ShiftAssignment, CheckIn. Base STAFF manages only own assignment actions; manager capabilities add shift/assignment/attendance operations. QR check-in is server-authorized, time-bound and replay-safe. Shift rewards go through Economy configuration, not direct legacy point fields.

## 19. Sponsors

Reuse Partner and SponsorLeague. Add SPONSOR access scoped to Partner. Sponsor reporting is aggregate and privacy-safe. Sponsor-funded rewards use the common Reward catalog with Partner provenance. Publication rights and analytics thresholds remain product gates.

## 20. Notifications and reward feedback

- Notification is inbox history.
- NotificationDelivery tracks channel attempts.
- RewardEvent drives ephemeral XP/LP/level/badge feedback.

Use canonical links, idempotent delivery, retry/backoff and post-display acknowledgement. Capacitor push failure must not remove in-app history. Notification preferences need a separate approved taxonomy.

## 21. Documents and media

Introduce governed metadata only with an approved workflow: MediaAsset stores provider metadata/checksum/status; Document stores type/version/visibility/owner and explicit role scope. Existing Cloudinary configuration remains the likely adapter. Never authorize from raw public URLs.

## 22. Accreditations

The current page is a placeholder and must not claim scans. Model entitlement and scan separately. A successful scan can atomically record EventAttendance and call Economy if configured. Staff CheckIn remains a different aggregate while sharing QR utilities.

## 23. Social/public profiles

Preserve public profile/showcase/search/follow/comparison. Public projections expose only approved identity and real statistics. Profile is not a social feed or account settings page. Rate-limit search/follow and review minor privacy before expansion.

## 24. Mobile/Capacitor

Continue remote hosted Next.js origin. Respect safe areas, keyboard behavior, deep links, push, haptics and 320 px layouts. No success is shown for offline mutations before server confirmation. Critical flows receive Android/iOS smoke tests; context links must restore an authorized workspace after cold start.

## 25. Design system

Preserve CSS Modules, tokens, shared primitives, Lucide, Framer Motion, Leonessa visual identity and reduced-motion support. No heavy UI library. Consumer is mobile-first; Control Center is desktop-primary and mobile-usable. Every page has one purpose and complete loading/empty/error states.

See `DESIGN-SYSTEM.md`.

## 26. Testing strategy

Testing pyramid:

1. pure Vitest domain tests;
2. PostgreSQL integration tests for policies, transactions, idempotency/concurrency and migrations;
3. Route Handler contract tests;
4. component accessibility/state tests;
5. focused E2E for auth, context switching, applications, Economy redemption, staff check-in, sponsor isolation, Fanta;
6. Capacitor/deep-link/push smoke tests;
7. reconciliation and backup/restore tests.

CI must include `npm test`. No feature is COMPLETE with only mocked unit tests for a transactional invariant.

## 27. Audit and observability

Central AuditLog captures actor, active assignment/context, action, target, scope, reason, sanitized before/after, request id, timestamp. Pino handles operational logs; Sentry handles errors/performance. Correlation ids connect API request, domain operation, ledger, notification/reward event and audit. Never log tokens, credentials, cookies or unnecessary personal data.

## 28. Deployment

Preserve Vercel-compatible Next deployment, managed PostgreSQL and Capacitor builds. Required:

- deployment-managed scheduled jobs;
- separate production/Sandbox gates;
- query-level Sandbox isolation with production sentinel tests;
- migration preflight, backup, restore, rollback;
- environment validation and secret ownership;
- health/readiness for database/external adapters;
- zero unresolved Edge Runtime Node-module warnings;
- no generated `.next` artifacts committed.

## 29. Global Definition of Done

A feature is COMPLETE only when applicable items pass:

- implementation and owner service;
- reviewed migration/backfill/rollback;
- API validation and stable errors;
- server authorization and resource scope;
- idempotency/concurrency/audit;
- loading, empty, error, success states;
- mobile and desktop;
- accessibility basics/reduced motion;
- unit and database integration tests;
- E2E for critical journeys;
- typecheck, lint, test, Prisma validate, build;
- observability and operational notes;
- CURRENT-STATE/DECISIONS update;
- final UX review against one page/one purpose.

## 30. Multi-agent operating contract

The full procedure is `execution/AGENT-INSTRUCTIONS.md`. Summary:

1. reads canonical documents and current state;
2. verifies dependency status and current code;
3. marks owned item IN PROGRESS;
4. works only within scope and calls existing domain services;
5. owns its migration order/shared-file coordination;
6. runs required tests and acceptance criteria;
7. updates CURRENT-STATE and records architecture conflicts/decisions;
8. marks COMPLETE only after DoD.

Agents autonomously make normal reversible technical/UX choices. They stop/escalate for fundamental architecture conflicts, contradictory product semantics, destructive migrations, security/privacy issues, or changes that materially alter game/economy behavior.

## 31. Execution roadmap

Dependency order:

1. baseline/safety, including Cup slug inventory and `requireRole`/`requireAnyRole` inventory;
2. Foundation permissions/workspace (owns the first authorization schema migration);
3. Representative, Economy hardening, and Fanta integrity — design may overlap, Prisma landings are sequential (ADR-037);
4. Player after Representative membership lifecycle;
5. Staff after Foundation **and** Economy hardening;
6. Sponsor after Foundation; Control Center shell after Foundation, Fanta Sandbox slice after 01C;
7. cross-role integration for enabled domains only;
8. security/QA/UX/release.

Optional Fanta → Economy rewards stay disabled until 01B and 01C are COMPLETE. Accreditation and governed documents stay out of execution until their product gates unblock; Plan 07 must not invent them.

The precise parallelization and exit gates are in `execution/ROADMAP.md`; executable scopes are in `plans/01-foundation.md`, `plans/01b-economy-hardening.md`, `plans/01c-fanta-integrity.md`, and `plans/02-representative.md` through `plans/08-final-qa.md`.

## 32. Final consistency checklist

- Roles are assignment context; permissions and resource scope authorize.
- STAFF_MANAGER is capabilities; Representative maps to SCHOOL_REP; Partner is not Sponsor user identity.
- Navigation reflects active context but never grants access.
- Profile/account/notifications/applications are separate.
- XP, LP, Fanta Points, Fanta Budget are never conflated.
- Economy owns XP/LP; Fanta owns game score/budget.
- reward sources and catalog rewards remain separate.
- official ranking points are not Economy or Fanta points.
- documents/accreditations extend existing attendance/storage boundaries without parallel systems.
- every plan has Context, Goal, Dependencies, Current State, Scope, Out of Scope, Architecture, Database/API/UI changes, Permissions, Implementation tasks, Acceptance criteria, Test requirements, Verification, Definition of Done, and Risks.
- Ranking surfaces stay distinct: user ranking = XP; school ranking = competition points; Fanta ranking = Fanta Points; SponsorLeague ranking = LP earned in-window (a projection of the LP ledger, not a fifth currency).
- Own-context switching is not a permission; ORGANIZER is not seeded as ADMIN.
