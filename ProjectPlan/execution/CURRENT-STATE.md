# Current State

Last verified: 2026-12-30 (Blocco 5 PR A LCS sports/privacy, flag spenti; #50 PR B card/OG sponsor; #50 PR A presenza sponsor; #46 PR B console staff; #46 PR A ruoli; #43 PR2 gol della settimana; #37 follow-up instrumentation/build; PR 2 gioco fan; PR 1 fondamenta fan; Fase 1 chiusura #23/#24/#25; Plan 01 still IN PROGRESS)  
Allowed statuses: `COMPLETE`, `IN PROGRESS`, `BLOCKED`, `NOT STARTED`  
Policy: code existence is insufficient for COMPLETE; global Definition of Done and the owning execution plan must pass.

## Platform status

| Area | Status | Verified implementation | Remaining gate |
|---|---|---|---|
| Stack/foundation | IN PROGRESS | Next 16 App Router, React 19, TS strict, CSS Modules, Prisma/PostgreSQL, Auth.js, Capacitor, Sentry/Pino | clean runtime boundaries, integration/E2E coverage, deployment scheduler |
| Authentication | IN PROGRESS | Google/Credentials, bcrypt, JWT session, Prisma adapter, registration, onboarding, fan onboarding (`/onboarding/fan`, skippable), verification, password recovery/change | broad rate limiting, consistent errors, security/E2E audit |
| Roles | IN PROGRESS | multi-row UserRole; `/admin/ruoli` assign/revoke (admin: ORGANIZER/STAFF/SCHOOL_REP + ADMIN; organizer: STAFF/SCHOOL_REP of `leonessa-cup` via `role.assignment.scoped`); PLAYER only from verification | SPONSOR role, CHECK constraints after data validation |
| Permissions/RBAC | IN PROGRESS | Catalog + DENY/scope/revocation Postgres tests; route/page guard inventory + allowlist; `guardAdminSandbox` authz before sandbox-off; ORGANIZER exclusions include reward catalog/redemption, `partner.manage`, and `communication.global.publish`. HTTP matrix is local-only (`scripts/dev/authz-matrix.mjs`). ORGANIZER `/admin` lands on the hub (`competition.manage`), not `/admin/leghe`. | Control Center permission admin UI; no mass migrate of consumer `requireUser` |
| Active workspace | IN PROGRESS | Preference → primary → USER fallback unit-tested; HTTP matrix checks `dev-multi` (PLAYER+STAFF) and `dev-revoked` (USER only). One task bar: existing `workspace-nav.config.test.ts` (file frozen) | deep-link auto-switch UX; device-specific preference excluded by ADR-P02 |
| Navigation shell | IN PROGRESS | Logo+XP+LP+Avatar, account menu with context switch, permission-filtered task bar (one bar per workspace), `/fanta/team` hide, duplicate Account item removed, Dashboard identity/Profilo uses `/u/[userId]` | remaining workspace pages (later plans), Control Center dedicated shell (Plan 06) |
| Design system | IN PROGRESS | tokens, shared primitives/states, typography, responsive CSS, haptics, reduced-motion global CSS | systematic reuse/a11y/visual audits |
| API architecture | IN PROGRESS | 71 Route Handlers, Zod in some boundaries, AppError type | consistent envelope/request id, validation, origin/CSRF, pagination/rate limits |
| Test platform | IN PROGRESS | Vitest unit + Postgres integration (CI migrate deploy + test; slug/authz/social/sandbox snapshot). Local `db:verify` + optional `authz-matrix.mjs` | components/E2E/mobile; HTTP matrix not in CI |
| Audit/logging | IN PROGRESS | Pino, Sentry, AuditLog writes in auth/economy/referral; SandboxAuditLog | one audit service/schema, wider coverage, viewer, retention/redaction |
| Deployment | IN PROGRESS | CI lint/typecheck/Prisma/build/migrate/test; Vercel/managed PostgreSQL docs; Capacitor remote server; da 2027-01-01 cron fan-tick in pausa (costi Neon): `vercel.json` `crons` vuoto, GET `/api/cron/fan-tick` solo manuale con `CRON_SECRET`; ripristinare `*/2 * * * *` prima di launch/torneo (in pausa: niente notifiche live, lock/settle pronostici, poll MVP, round settimanali, sync Fanta); `npm run build` → `scripts/vercel-build.mjs` (`prisma generate`, `migrate deploy` only if `VERCEL_ENV=production` using first of `DATABASE_URL_UNPOOLED` / `DIRECT_URL` / `POSTGRES_URL_NON_POOLING` else `DATABASE_URL`, stripping `-pooler` from hostname, `next build`) | backup/restore/runbook |

## Product/domain status

| Area | Status | Evidence/current behavior | Remaining gate |
|---|---|---|---|
| Consumer Dashboard | IN PROGRESS | real profile/Fanta/prediction/school/activity read model | final contextual UX, full states/E2E |
| Profile identity | IN PROGRESS | `/u/[userId]` showcase behind authenticated layout; `/player/[teamMemberId]` autenticata (ADR-040/#43) con chip weekly-player; comparison/follow; ADMIN no longer labeled Organizzatore | legacy fantasy-value “LP” in player OpenGraph; consenso media `mediaConsentAt` futuro |
| Account/settings | IN PROGRESS | password and settings pages/routes; `/profile/impostazioni/notifiche` with 5 push toggles | consent model and remaining IA |
| Candidatures | IN PROGRESS | PLAYER/team STAFF submission; REJECTED→PENDING; organizer/admin review on `/admin/verifiche` (atomic TeamMember + UserRole PLAYER, `isVerifiedPlayer`); school-rep collega placeholder = TeamApplication PENDING | withdraw |
| Users/social search | IN PROGRESS | server search, public profile, follow and comparison | privacy/rate-limit/pagination audit |
| Schools/Teams | IN PROGRESS | Prisma, ESL mapping, team page, roster/read API | scoped management and lifecycle |
| Players | IN PROGRESS | TeamMember model, Fanta stats, public player page, `/player-workspace` (squadra, partite, gol ufficiali, verifica) | private field policy, editor anagrafico |
| Representatives | IN PROGRESS | `/representative` rosa (placeholder, link = TeamApplication PENDING, `leftAt`); niente review. A `LCS_ROSTER_S2S_ENABLED` e squadra mappata: sola lettura add/remove (API 403) | comunicazioni, candidature UI, withdraw |
| Staff | IN PROGRESS | Console `/staff` tabellino ufficiale (`managedBy`, version, finestra 5 min). A `LCS_STAFF_LIVE_S2S_ENABLED` + `LCS_LIVE_COMMANDS_ENABLED`: controlli live su partite `managedBy=LCS` (senza takeover); a flag spenti sola lettura, etichetta LegaCalcioStudenti. Shift/CheckIn schema only | turni, check-in, bundle manager, reward turno |
| Staff Manager | NOT STARTED | no capability model | capability bundle on STAFF |
| Sponsors/Partners | IN PROGRESS | Partner + SponsorLeague; presenza Coppa PR A (`SponsorPlacement`, tab Presenza, striscia live/scuole, `/altro/partner`, credito MVP/POTW autenticato). PR B: footer SHARE_CARD su PNG `/api/share/card` e OG `/condividi` (match/MVP/week-player; fallback solo-nome). Pubblicazione solo ADMIN (ADR-050). | SPONSOR role/workspace; premi `Reward.partnerId` e misure impression/click (Blocco 3b) |
| Competitions | IN PROGRESS | Distinct edition slugs, no alias/merge (ADR-044). Edizione di aprile = `leonessa-cup` per seed, rose e ruoli (Mario 12/12/2026); `leonessa-cup-2026` resta | Archive UI (#32); Control Center lifecycle |
| Matches/events | IN PROGRESS | ESL sync con guardia `managedBy=STAFF`; console staff; a flag LCS: proiezione partite `managedBy=LCS` (rosa prima degli eventi), webhook re-read (GET live; 404 → soft-delete o ignore; flag spento → 200 ignored), comandi live inoltrati senza fallback locale. File ESL intatti; cutover opzione B in `fan-tick`/`scoring-sync` | approved-result revision/replay (ADR-033); mapping `externalCompetitionId` prima dell'accensione |
| School ranking | IN PROGRESS | idempotent finished-match processing | hardcoded rule governance/correction/reconciliation |
| Missions | IN PROGRESS | schema and read UI; email verification mission integration; daily challenges (`daily.checkin` / `daily.prediction`, default disabled, cap 15 LP / 25 XP) | general creation/progress/claim engine and Economy adapter; enable daily keys from Control Center |
| Badges | IN PROGRESS | Badge/UserBadge and profile/UI | general award service, optional Economy/event integration |
| Referral | IN PROGRESS | code, attribution, device antifraud, completion, Economy awards, UI/tests | operational review/privacy/security/E2E |
| Predictions | IN PROGRESS | transactional cutoff at `startAt`, OPEN→LOCKED in fan-tick, draw VOID from now on (ADR-045), `/pronostici` + classifiche, ±5 LP unchanged | historical SETTLED_WRONG draws not replayed |
| Fan extra | IN PROGRESS | Settimana/MVP/sostegno invariati a flag spenti. A `LCS_ROSTER_S2S_ENABLED`: etichette da helper visibilità LCS (TTL, iniziali persistite); card/OG/pagine `/condividi` col nome risolto se consenso fresco, senza footer sponsor. Revoca profilo senza `erasedAt`. Sync rose da Lega, non ESL | Accendere `weekly.vote`; testo legale piattaforma-lcs prima dei flag rose/Fantasy |
| Notifications inbox | IN PROGRESS | durable inbox, unread/read API/UI; NotificationPreference 1:1; producers kickoff/gol/risultato/mercato/scadenza pronostico | admin composition |
| Push notifications | IN PROGRESS | Capacitor device + Android channel `match_updates` from JS; FCM; web push VAPID (dry-run without keys); delivery PENDING→SENT/FAILED, retry 1/5/15, quiet hours 22–08 Europe/Rome, 6/user/hour | device/E2E, production VAPID/CRON_SECRET |
| Content/news | NOT STARTED | NewsArticle schema; Sandbox writes only | editorial service/API/UI/publication |
| Documents/media | IN PROGRESS | Cloudinary goal clips: signed browser upload (`node:crypto` SHA-1), no SDK, env optional, `/admin/gol` + playback autenticato | governed asset/document model and permissions; type=authenticated delivery |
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
| Ranking/social/profile | IN PROGRESS | `getSocialDashboard` / GET `/fanta/social` are read-only; KING/COMPETITIVE/TOP10/TALENT_SCOUT/TRADER grant on scoring/market writes (FOUNDER on team create) | privacy/performance/reconciliation |
| Fanta Control Center | IN PROGRESS | Matchday list/count only rows with sandbox user scores or lineup selections; recalc snapshot test is self-fixture; seed news delete scoped to sandbox competition | `FantasyMatchday` still globally unique (no `competitionId`); remaining global reads |

## Known blockers and warnings

| Item | Status | Detail |
|---|---|---|
| Representative approval authority | IN PROGRESS | Decisione Mario 12/12/2026: il rappresentante richiede la verifica; approvano organizer/admin. `SCHOOL_REP` ha `team.roster.manage`, non `team.application.review`. |
| Sponsor publication/analytics | IN PROGRESS | Publication presenza Coppa: solo ADMIN (`partner.manage`, ADR-050). Analytics impression/click e scritture dello sponsor restano fuori (Blocco 3b). |
| Accreditation rules | BLOCKED | Entitlement types, transferability, validity, and reward eligibility are not defined. |
| Production Fanta corrections | BLOCKED | Reversal/replay product and audit policy is not approved. |
| Fanta lineup determinism | BLOCKED | Production scoring can use `FantasyTeam.players` after kickoff because `FantasyLineupConfirmation` has no player snapshot. |
| Sandbox data isolation | IN PROGRESS | Write paths scoped to `sandbox-` + `@leonessacup.test` and competition `leonessa-cup-sandbox`; production `processMatch` default unchanged. Snapshot recalc test no longer needs `sandbox:seed`. Seed news delete uses slug + sandbox competition. Isolation of `FantasyMatchday` remains approximate until a later additive schema change. |
| Seed/runtime Cup slug drift | IN PROGRESS | ADR-044: two edition rows, no alias/merge. Mario 12/12/2026: edizione di aprile = `leonessa-cup` per tutto (seed squadre/rose e ruoli dev). `leonessa-cup-2026` non si cancella. Archive (#32) resta backlog. |
| ORGANIZER vs ADMIN call sites | IN PROGRESS | Catalog + Postgres + local HTTP matrix: ORGANIZER denied economy mutation/sandbox/scoring/leghe/`partner.manage`/`communication.global.publish` (ADMIN only; kickoff via fan-tick). `guardAdminSandbox` returns 401/403 before sandbox-off. Optional ORGANIZER grants via assignment overrides. `/admin` no longer bounces ORGANIZER via `/admin/leghe` to `/dashboard`. |
| Public technical surfaces | IN PROGRESS | `/cup/dev` and `src/app/sentry-example-page` are routable; `/api/dev/*` exists (most gated by sandbox+ADMIN\|ORGANIZER). Production gating is Plan 08. |
| Build runtime warning | IN PROGRESS | `next build` (Turbopack) no longer emits the two Edge instrumentation `node:crypto` warnings from `fcm.ts` and `reward-catalog-service.ts` after moving Node startup to `instrumentation-node.ts`. |
| Scheduler reliability | IN PROGRESS | Da 2027-01-01 schedule Vercel in pausa (costi Neon): `vercel.json` senza entry fan-tick; ripristinare `*/2 * * * *` prima di launch/torneo. Con cron attivo: GET `/api/cron/fan-tick` con lease `CronLease` `fan-tick` (110s); nel tick Fanta (`syncFantasyScoring`) al massimo ogni 30 min via `fanta-sync`; sync ESL live saltato nel tick del sync Fanta. In pausa non girano notifiche live, lock/settle pronostici, poll MVP, round settimanali né sync Fanta. `setInterval` in-process rimosso da instrumentation. |
| Prisma config deprecation | IN PROGRESS | Schema validation passes, but Prisma warns that `package.json#prisma` must move to `prisma.config.ts` before Prisma 7. |

## Verification baseline

Executed on 2026-12-08 after Fase 1 chiusura (#23/#24/#25): unit + integration tests, `prisma:validate`, `db:verify` (one Competition row per known slug), local HTTP matrix script present but not in CI. Plan 01 remains IN PROGRESS.

Executed on 2026-09-15 after Foundation (Plan 01):

- `npm run test`: 37 files passed, 1 skipped; 191 tests passed, 1 skipped (pre-existing Sandbox snapshot skip). New coverage includes permission matrix, ORGANIZER exclusions, context fallback, nav filter, CSRF origin, Postgres authorization/integration (seed idempotency, revoked/wrong-scope, parallel switch).
- `npm run typecheck`: passed.
- `npm run prisma:validate`: passed with the documented Prisma configuration deprecation warning.
- `npm run prisma:generate`: passed.
- `npx prisma migrate deploy`: applied `20260915100000_add_authorization_foundation`.
- `npm run build`: passed (Edge Runtime warnings unchanged).
- `npm run lint`: failed on the pre-existing `react-hooks/set-state-in-effect` error in `src/features/rewards/components/reward-events-provider.tsx`; no new lint errors in Foundation files.

Historical 2026-09-08 documentation-only baseline (superseded by the 2026-09-15 Foundation run above): 29 files / 166 tests passed; typecheck and Prisma validate passed; lint failed on `reward-events-provider.tsx` (still a Plan 08 release gate).

## Critical review notes (2026-09-10)

Verified against the working tree; no application code was changed.

- `APPLICATION_ROLES` matches Prisma `UserRoleType` (no SPONSOR yet).
- Avatar menu: Profilo `/u/[userId]`, Notifiche, Account `/profile`, Candidature, Impostazioni, Esci — no Visualizza come.
- TeamApplication still `@@unique([teamId, userId, kind])` — Plan 02 owns the uniqueness change.
- Redemption/admin-adjust idempotency still uses `Date.now()` fallbacks — Plan 01B.
- `src/features/staff/index.ts` is `export {}`.
- README still claims the repo is “infrastructure only”; canonical product truth is this `ProjectPlan/` set, not README.
- User ranking already uses XP (`getLevelForXP`); SponsorLeague scoring rule in code is `LP_EARNED_DURING_LEAGUE`.

## Foundation (Plan 01) — 2026-09-15

Implemented:

- Additive authorization schema: Permission, RolePermission, UserRolePermission, ActiveContextPreference, UserRole scope FKs. Migration `20260915100000_add_authorization_foundation`. CHECK constraints intentionally not applied yet.
- Idempotent permission seed from PERMISSIONS.md §4 / ADR-038 (ORGANIZER excluded from economy mutation, sandbox manage, role/permission catalog, system settings). SCHOOL_REP does not receive `team.application.review`.
- Server principal resolver, `can`, `requireCapability`, `requireScopedCapability`. JWT remains a hint.
- Context API `GET /api/account/contexts`, `POST /api/account/context` (assignment id + same-origin CSRF). Fallback: preference → primary → USER.
- AccountMenu Visualizza come; one task bar per workspace; duplicate Account menu item removed; ADMIN label is Amministratore.
- Inventoried `requireRole`/`requireAnyRole` call sites migrated to named capabilities. Wrappers retained.

Deferred: Player/Staff/Representative/Sponsor pages (nav placeholders 404), CHECK/partial-unique enforcement, SPONSOR enum, Control Center shell (Plan 06), EconomyOperation (01B), Fanta snapshots (01C).

Plan 01 remains **IN PROGRESS**. DoD not met: keyboard/320px/focus UI (navigation owned by another worker); CHECK constraints not applied; Control Center role/permission admin UI absent; deep-link auto-switch absent; per-device preference excluded by ADR-P02; `FantasyMatchday` still globally unique; `cup/dev`, cup APIs, school ranking API, sentry examples stay public until a product decision.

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

2026-12-07 — Fase 0 sul server (issues chiuse, prodotto invariato): #3 stack
dev, #7 regole in `AGENTS.md`, #8 file ContextStream/MCP rimossi, #9 lint e
test in CI, #4 migrazioni e seed. Restano aperte #5, #6, #10. Le tabelle
prodotto sopra non sono state rivedute; corretti solo i riferimenti CI/lint
superati da #9.

2026-12-07 — Fase 1 #22 (slice A isolamento sandbox): `Sandbox data isolation` e
`Fanta Control Center` da BLOCKED a IN PROGRESS. Scritture sandbox scoped lato
servizio; `processMatch` di produzione invariato. Non COMPLETE: restano FA4
(test snapshot recalc), letture `FantasyMatchday` senza `competitionId`, e il
delete news dello seed per solo slug.

2026-12-08 — Fase 1 chiusura (#23/#24/#25). Prove: resolver edizioni (unit +
Postgres upsert due slug → due id); inventario guard/allowlist; catalogo
ORGANIZER; DENY/scope/revoca Postgres; snapshot recalc autosufficiente;
social GET senza INSERT; matchday produzione escluso dal Control Center;
`db:verify` una riga Competition per slug; script `authz-matrix.mjs` (non CI).
Non provato in questo branch: UI tastiera/320px/focus (nav congelata); CHECK
di scope; UI admin ruoli/permessi; deep-link auto-switch; quale slug sia
l’edizione passata. Plan 01 resta IN PROGRESS.

2026-12-09 — #37 PR 2 gioco fan: cutoff pronostici in transazione, LOCKED a
kickoff, pareggio VOID (ADR-045), `/pronostici` e classifiche, card PNG/OG,
`DailyChallengeClaim` e chiavi `daily.*` spente, PostHog no-op. Condivisione
senza XP/LP. Storico pronostici già liquidati non ricalcolato.

2026-12-10 — #43 PR1 Fan extra (scope aggiornato): niente sync rose ESL
(API in cambiamento). Candidati da `CandidateSource` (MatchEvent collegati
oppure pannello admin). `finishedAt` nel fan-tick. `/player` autenticata.
Pagine autenticate: nome e cognome; `/condividi` e push: solo iniziali.
Seed `npm run dev:fan-extra` (voto OPEN; `--reveal` per la rivelazione).
ADR-046.

2026-12-10 — #43 PR2 Gol della settimana: GoalClip/GoalClipVote/GoalClipRound,
upload firmato browser→Cloudinary, `/admin/gol` (`content.publish`), voto
durante W+1 come FanWeek, destroy best-effort dei non vincenti nel fan-tick.
Senza env la sezione fan è nascosta. ADR-047 (URL Cloudinary pubbliche di
natura; niente OG/share).

2026-12-10 — #37 follow-up: rimossi `setInterval` kickoff e sync Fanta da
`instrumentation.ts` (resta cron `fan-tick`); codice Node (env, Sentry server,
log FCM) in `instrumentation-node.ts`. Build Vercel: `scripts/vercel-build.mjs`
applica `migrate deploy` solo con `VERCEL_ENV=production`. Sync Fanta ogni 30
min ripristinato nel cron fan-tick (`CronLease` `fanta-sync`). `migrate deploy`
sceglie un URL diretto (`DATABASE_URL_UNPOOLED` / `DIRECT_URL` /
`POSTGRES_URL_NON_POOLING`, altrimenti `DATABASE_URL` senza `-pooler`).

2026-12-12 — #46 PR A ruoli e permessi: catalogo `role.assignment.scoped` (ORGANIZER),
STAFF +`match.event.manage`/`match.official.update`, ORGANIZER +`match.official.update`/
`team.application.review`, SCHOOL_REP +`team.roster.manage` (non review). ORGANIZER
senza `partner.manage` né `communication.global.publish` (seed cancella i grant in
eccesso). Seed
`RolePermission` additivo e idempotente via `seedPermissionCatalog` (runtime su
`resolvePrincipal`: upsert + insert missing + delete extra rispetto al catalogo).
`/admin/ruoli`, `/admin/verifiche`, `TeamApplication.reviewedById`, PLAYER idoneo
solo con TeamMember verificato. Squadre/rose/ruoli dev su `leonessa-cup`.
Console staff e aree workspace restano PR B.

2026-12-12 — #46 PR B console staff: `Match.managedBy`/`version`, `MatchEvent` source/void/teamSide, `OfficialMatchMutation` idempotente, `TeamMember.userId` nullable + placeholder. Guardia sync ESL `updateMany` condizionale. Finestra di grazia 5 min dal fan-tick (ranking/pronostici/Fanta/push risultato). `/staff`, `/representative`, `/player-workspace`. ADR-049.

2026-12-12 — #46 PR B follow-up: minuto gol da `liveSince` (obbligatorio 1..130); POTW/freezeWeek con finestra 5 min STAFF (freeze rimandato se in grazia); rosa per email esatta senza elenco scuola (stessa risposta, rate limit, email mascherata); banner conflitto unico e countdown Riapri 1s; PLAYER senza preferenza atterra su `/player-workspace`.

2026-12-12 — #46 PR B console assist/cartellini: `MatchEvent.parentEventId`; GOAL+ASSIST (evento separato, non solo `relatedPlayerId`); `YELLOW_CARD`/`RED_CARD` con minuto; VOID gol annulla i figli; punteggio invariato per assist/carte; UI sezioni Gol/Cartellini e padding sotto la bottom nav. ADR-049 follow-up.
