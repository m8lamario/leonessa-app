# Dependency Roadmap

Status: canonical  
Rule: phases indicate dependency order, not calendar promises. Workstreams may run in parallel only after their prerequisites are verified.

## Phase 0 — Baseline and safety

- Freeze canonical architecture documents.
- Capture schema/data counts, current permission inventory, and build/test baseline.
- Classify legacy ProjectPlan documents as historical.
- Resolve any unknown production migration state before schema work.

Exit: reproducible baseline, no unexplained schema drift, current state reviewed.

## Phase 1 — Foundation / RBAC / Permissions / Workspace

Execute `plans/01-foundation.md`.

Why first: every role workspace and Control Center mutation depends on scoped permissions and active context. Building pages first would embed another round of role conditionals.

Exit: data-driven permissions, scoped assignments, server-validated context switching, current admin behavior preserved.

## Phase 2A — Representative workflow

Execute `plans/02-representative.md`.

Why early: it creates the application-to-TeamMember/PLAYER lifecycle that Player experience depends on. It also exercises scope and capability design with real school/team boundaries.

## Phase 2B — Economy hardening (parallel after Foundation)

Execute `plans/01b-economy-hardening.md` using the corrective architecture in `ECONOMY.md`:

- operation envelope;
- explicit XP migration completion;
- source evaluator/conditions;
- level-set publication validation;
- redemption/admin-adjustment idempotency and retries;
- remove runtime product dependence on fallbacks.

Why early: Staff, accreditation, optional Fanta rewards, and sponsor initiatives must integrate with a stable Economy service.

Exit: immutable, reconciled, configured XP/LP behavior with critical integration tests.

## Phase 2C — Fanta integrity and Sandbox isolation (P0, parallel)

Execute `plans/01c-fanta-integrity.md`.

Why early: the current pure scoring rules are sound, but results are not historically deterministic without lineup/participation snapshots, and global Sandbox queries are a production data-safety risk. This work preserves rules while hardening inputs, facts, replay, market cutoff, and dataset scope.

Exit: immutable scoring inputs/facts, rebuildable projections, transaction-scoped market cutoff, and proven Sandbox isolation.

## Phase 3 — Player experience

Execute `plans/03-player.md` after Representative membership lifecycle is stable. It may begin read-only work earlier with seeded consistent memberships.

Exit: scoped player context, no duplicate Player entity, clear public/private projections.

## Phase 4 — Staff workspace

Execute `plans/04-staff.md` after Foundation and Economy hardening.

Why: check-in authorization is high-risk and completion rewards must not use legacy shift reward fields directly.

Exit: own shifts/check-in plus capability-based manager operations.

## Phase 5 — Sponsor workspace

Execute `plans/05-sponsor.md` after Foundation; final reporting/publication depends on Control Center and content governance.

Exit: Partner-scoped sponsor access and real published consumer content, without PII leakage.

## Phase 6 — Control Center expansion

Execute `plans/06-control-center.md` incrementally:

1. shared shell and existing Economy/Fanta/Leagues migration;
2. People and Competition read surfaces;
3. role/permission and audit governance;
4. Staff/Representative/Sponsor management;
5. content, notifications, accreditation when owner domains exist.

Why not fully first: the Control Center must orchestrate stable domain services rather than define them in UI.

## Phase 7 — Cross-role integration

Execute `plans/07-cross-role-integration.md`.

Exit: lifecycle handoffs, notifications, Economy effects, contexts, profiles, and audit reconcile end to end.

## Phase 8 — Security / QA / UX / Release

Execute `plans/08-final-qa.md`.

Exit: release gates, migration/restore, clean build, authorization matrix, mobile/Capacitor and accessibility verification.

## Parallelization map

```text
Baseline
   ↓
Foundation ──────────────┐
   ├─ Representative ─→ Player
   ├─ Economy hardening ─→ Staff
   ├─ Fanta integrity ───────────┐
   ├─ Sponsor foundation ─────────┐
   └─ Control Center shell ───────┤
                                  ↓
                         Cross-role integration
                                  ↓
                           Security/QA/Release
```

Fanta rule values remain unchanged. The integrity phase changes historical inputs, facts, replay, and isolation because the existing implementation is not yet safe to treat as complete.

## Agent concurrency rules

- One agent owns one migration sequence at a time.
- Parallel agents may not edit Prisma schema/migration ordering without coordination.
- Shared files (`auth guards`, navigation config, schema, central Economy exports, Audit service) require explicit ownership.
- An agent starts only when dependency status is COMPLETE, not merely when files exist.
- Each agent updates CURRENT-STATE and DECISIONS in the same change.
- Reversible UX choices are autonomous; destructive migrations, fundamental decision conflicts, and security/product semantics are escalated.

## Release slices

Prefer independently deployable slices:

1. permission tables/resolver in parity mode;
2. context switching with only existing roles;
3. Representative application reads, then decisions;
4. Economy hardening behind current UI;
5. Fanta snapshot/fact dual-run and Sandbox isolation;
6. each workspace read-only shell, then mutations;
7. Control Center section by section;
8. cross-domain effects behind inactive configuration;
9. release audit.

Each slice must keep current consumer, Fanta, Economy, auth, and notification flows operational.
