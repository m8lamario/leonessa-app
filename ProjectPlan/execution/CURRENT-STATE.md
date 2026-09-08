# Current State

Last verified: 2026-09-08  
Allowed statuses: `COMPLETE`, `IN PROGRESS`, `BLOCKED`, `NOT STARTED`  
Policy: code existence is insufficient for COMPLETE; global Definition of Done and the owning execution plan must pass.

## Platform status

| Area | Status | Verified implementation | Remaining gate |
|---|---|---|---|
| Stack/foundation | IN PROGRESS | Next 16 App Router, React 19, TS strict, CSS Modules, Prisma/PostgreSQL, Auth.js, Capacitor, Sentry/Pino | clean runtime boundaries, integration/E2E coverage, deployment scheduler |
| Authentication | IN PROGRESS | Google/Credentials, bcrypt, JWT session, Prisma adapter, registration, onboarding, verification, password recovery/change | broad rate limiting, consistent errors, security/E2E audit |
| Roles | IN PROGRESS | multi-row UserRole, assignment/revocation timestamps, primary role | scoped assignments, SPONSOR, lifecycle consistency |
| Permissions/RBAC | NOT STARTED | direct active-role guards only | data-driven permissions, capabilities, resource policies |
| Active workspace | NOT STARTED | `isPrimary` only | context preference/resolver/switch UI/API |
| Navigation shell | IN PROGRESS | Logo+XP+LP+Avatar, account menu, 4-item bottom nav, safe areas | context switch, centralized permission-filtered workspace nav, duplicate Account cleanup |
| Design system | IN PROGRESS | tokens, shared primitives/states, typography, responsive CSS, haptics, reduced-motion global CSS | systematic reuse/a11y/visual audits |
| API architecture | IN PROGRESS | 71 Route Handlers, Zod in some boundaries, AppError type | consistent envelope/request id, validation, origin/CSRF, pagination/rate limits |
| Test platform | IN PROGRESS | 30 Vitest unit files | DB integration, components/E2E/mobile; CI currently omits test |
| Audit/logging | IN PROGRESS | Pino, Sentry, AuditLog writes in auth/economy/referral; SandboxAuditLog | one audit service/schema, wider coverage, viewer, retention/redaction |
| Deployment | IN PROGRESS | CI lint/typecheck/Prisma/build; Vercel/managed PostgreSQL docs; Capacitor remote server | CI test, scheduled jobs, backup/restore/runbook, clean Edge imports |

## Product/domain status

| Area | Status | Evidence/current behavior | Remaining gate |
|---|---|---|---|
| Consumer Dashboard | IN PROGRESS | real profile/Fanta/prediction/school/activity read model | final contextual UX, full states/E2E |
| Profile identity | IN PROGRESS | private account view, authenticated showcase route, comparison/follow/showcase | clarify `/profile` purpose, public-vs-authenticated routing, correct legacy XP-as-LP aliases, privacy/a11y/E2E |
| Account/settings | IN PROGRESS | password and settings pages/routes | preference/consent model and clear IA |
| Candidatures | IN PROGRESS | PLAYER/team STAFF submission and status | review/approval/withdraw workflow, role/membership creation |
| Users/social search | IN PROGRESS | server search, public profile, follow and comparison | privacy/rate-limit/pagination audit |
| Schools/Teams | IN PROGRESS | Prisma, ESL mapping, team page, roster/read API | scoped management and lifecycle |
| Players | IN PROGRESS | TeamMember model, Fanta stats, public player page | Player workspace, role consistency, private field policy |
| Representatives | NOT STARTED | SCHOOL_REP enum/display labels only | scope, permissions, workspace, workflows |
| Staff | NOT STARTED | Shift/Assignment/CheckIn schema only; feature index empty | full services/API/UI/security/rewards |
| Staff Manager | NOT STARTED | no capability model | capability bundle on STAFF |
| Sponsors/Partners | IN PROGRESS | Partner + SponsorLeague models/admin/user ranking | SPONSOR role/scope/workspace, published benefits/report privacy |
| Competitions | IN PROGRESS | Competition model and ESL upsert/status | Control Center lifecycle, multi-competition policies |
| Matches/events | IN PROGRESS | ESL sync, Match/MatchEvent, live/follow/prediction/Fanta hooks | approved-result revision/replay across ranking, predictions, Fanta and Economy |
| School ranking | IN PROGRESS | idempotent finished-match processing | hardcoded rule governance/correction/reconciliation |
| Missions | IN PROGRESS | schema and read UI; email verification mission integration | general creation/progress/claim engine and Economy adapter |
| Badges | IN PROGRESS | Badge/UserBadge and profile/UI | general award service, optional Economy/event integration |
| Referral | IN PROGRESS | code, attribution, device antifraud, completion, Economy awards, UI/tests | operational review/privacy/security/E2E |
| Predictions | IN PROGRESS | submit/cutoff/settlement/Economy/profile stats/tests | scheduler/reconciliation/concurrency integration test |
| Notifications inbox | IN PROGRESS | durable inbox, unread/read API/UI | preferences, admin composition, broader producers |
| Push notifications | IN PROGRESS | Capacitor device registration, FCM delivery/deep links/idempotency | Node/Edge import warning, retry/job model, device/E2E |
| Content/news | NOT STARTED | NewsArticle schema; Sandbox writes only | editorial service/API/UI/publication |
| Documents/media | NOT STARTED | ad hoc URL fields and Cloudinary env only | governed asset/document model and permissions |
| Accreditations | NOT STARTED | placeholder page with nonfunctional scanner | entitlement/token/scan/attendance workflow |

## Economy status

| Component | Status | Current state | Remaining gate |
|---|---|---|---|
| XP/LP ledger core | IN PROGRESS | PointTransaction, XP/LP balance projections, serializable award/spend, idempotency | operation grouping, retry/reconciliation, remove XP fallback |
| Reward Sources | IN PROGRESS | EconomyRewardConfig with XP/LP, enabled, limits/cooldowns/windows/conditions storage | typed condition evaluator, all feature adapters, remove runtime hardcoded defaults |
| Levels | IN PROGRESS | database levels, Control Center CRUD/cache, XP calculation | atomic set validation/publication, migration/user impact tests |
| Reward catalog | IN PROGRESS | model/admin/user catalog, windows/stock/limits | typed conditions/media, full lifecycle/audit |
| Redemption | IN PROGRESS | serializable LP debit, stock decrement, idempotency, snapshots | required client key, bounded retry, concurrency integration tests, cancellation/refund semantics |
| Admin adjustment | IN PROGRESS | XP/LP corrections, EconomyAdjustment/Audit/RewardEvent | stable idempotency/reference, exact applied delta, operation relation |
| Reward event UX | IN PROGRESS | global polling queue, XP/LP/level-up toast, reduced motion via CSS | badge/achievement kinds, acknowledge semantics, mobile/a11y tests |
| Fanta reward config | IN PROGRESS | rule model/admin CRUD, disabled default | finalized-result executor/idempotency/corrections |
| Economy Control Center | IN PROGRESS | Overview/Sources/Levels/Rewards/Fanta Rewards/Transactions/Adjustments | permissions, operation drilldown, draft/publish validation |

## Fanta status

| Component | Status | Current state | Remaining gate |
|---|---|---|---|
| Foundation/team | IN PROGRESS | team creation, roster, reserves, captain, ownership | integration/E2E and multi-season scope |
| Market/Budget | IN PROGRESS | transactional market, transfers, window, value history | Competition-scoped cutoff rechecked in transaction, Fanta Budget naming, retry/reconciliation |
| Scoring | BLOCKED | one pure scoring engine and unit tests exist, but production reads editable current roster and incomplete participation input | immutable lineup/participation/rule snapshots and versioned match facts |
| Matchdays/lineup | BLOCKED | confirmation stores timestamp but not immutable formation; vacancies/substitutions/close-day exist | snapshot formation valid at kickoff and prove delayed scoring determinism |
| Ranking/social/profile | IN PROGRESS | total points, social activity, player profiles, dashboard | privacy/performance/reconciliation |
| Fanta Control Center | BLOCKED | Sandbox management, inspectors, recalculation/reset exist, but some queries are global | enforce Sandbox dataset scope on every read/write; prove no production row can change |

## Known blockers and warnings

| Item | Status | Detail |
|---|---|---|
| Representative approval authority | BLOCKED | Product decision: direct approval vs recommendation materially changes membership workflow. Architecture supports either by permission. |
| Sponsor publication/analytics | BLOCKED | Contract/product policy is required before exposing sponsor writes or low-count analytics. |
| Accreditation rules | BLOCKED | Entitlement types, transferability, validity, and reward eligibility are not defined. |
| Production Fanta corrections | BLOCKED | Reversal/replay product and audit policy is not approved. |
| Fanta lineup determinism | BLOCKED | Production scoring can use `FantasyTeam.players` after kickoff because `FantasyLineupConfirmation` has no player snapshot. |
| Sandbox data isolation | BLOCKED | Sandbox market/inspector queries are not consistently competition-scoped and can reach non-Sandbox TeamMember rows. |
| Seed/runtime Cup slug drift | IN PROGRESS | Seed and runtime services use different Leonessa Cup slug conventions in some paths; assumptions must be reconciled before scoped migrations. |
| Public technical surfaces | IN PROGRESS | `/cup/dev` and Sentry example page/API are routable and require production environment gating/removal. |
| Build runtime warning | IN PROGRESS | Build succeeds but Edge instrumentation import traces include Node `crypto` from FCM and reward catalog modules. |
| Scheduler reliability | IN PROGRESS | instrumentation uses process-local `setInterval`, unsuitable as sole production scheduler on serverless/multi-instance deployments. |
| Prisma config deprecation | IN PROGRESS | Schema validation passes, but Prisma warns that `package.json#prisma` must move to `prisma.config.ts` before Prisma 7. |

## Verification baseline

Executed on 2026-09-08 after documentation changes:

- `npm run test`: 29 files passed, 1 skipped; 166 tests passed, 1 skipped.
- `npm run typecheck`: passed.
- `npm run prisma:validate`: passed with the documented Prisma configuration deprecation warning.
- `npm run build`: passed with the two documented Edge Runtime warnings.
- `npm run lint`: failed on the pre-existing `react-hooks/set-state-in-effect` error in `src/features/rewards/components/reward-events-provider.tsx`; four additional warnings remain in seed/Fanta files.

No application code was changed to hide or repair these findings in the architecture-only phase. Lint and warning cleanup remain release gates.

## Evidence index

- stack/scripts: `package.json`
- schema/current entities: `prisma/schema.prisma`, `prisma/migrations/*`
- auth: `src/lib/auth.ts`, `src/features/auth/server/*`
- current guards: `src/features/auth/server/guards.ts`
- navigation: `src/app/(authenticated)/layout.tsx`, `src/shared/components/navigation/*`
- Economy: `src/features/rewards/server/*`, `src/features/economy/*`, `src/app/admin/economy/*`
- Fanta: `src/features/fanta/*`, `src/app/api/fanta/*`, `src/app/api/admin/fanta/*`
- profiles/applications: `src/features/profile/*`, `src/features/team/*`
- notifications: `src/features/notifications/*`
- sponsor leagues: `src/features/leagues/*`
- CI/deployment: `.github/workflows/ci.yml`, `next.config.ts`, `capacitor.config.ts`, `src/instrumentation.ts`

## Update protocol

An agent starting work changes an item to IN PROGRESS and links its execution plan/change. It may mark COMPLETE only after acceptance criteria, tests, migration, authorization, states, mobile/desktop, accessibility, docs, and final UX review pass. A discovered contradiction or destructive dependency becomes BLOCKED with evidence and owner decision needed.
