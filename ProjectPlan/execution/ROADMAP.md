# Dependency Roadmap

Status: canonical  
Rule: phases indicate dependency order, not calendar promises. Workstreams may run in parallel only after their prerequisites are verified.

## Phase 0 — Baseline and safety

- Freeze canonical architecture documents.
- Capture schema/data counts, current permission inventory, and build/test baseline.
- Classify legacy ProjectPlan documents as historical.
- Inventory every `requireRole`, `requireRoleForPage`, and `requireAnyRole` call site (admin economy/fanta/leagues/partners APIs, `/admin/*` pages, `/api/internal/fanta/scoring`, `/api/internal/notifications/kickoff`, `/api/dev/sandbox-guard`).
- Reconcile seed slug `leonessa-cup-2026` vs runtime `leonessa-cup` before any scoped `UserRole.competitionId` backfill.
- Classify `/cup/dev`, `/sentry-example-page`, and `/api/dev/*` for production gating in Plan 08; do not wait until release to list them.

Exit: reproducible baseline, no unexplained schema drift, current state reviewed, slug strategy recorded in DECISIONS.

## Phase 1 — Foundation / RBAC / Permissions / Workspace

Execute `plans/01-foundation.md`.

Why first: every role workspace and Control Center mutation depends on scoped permissions and active context. Building pages first would embed another round of role conditionals.

Exit: data-driven permissions, scoped assignments, server-validated context switching, current admin behavior preserved.

## Phase 2A — Representative workflow

Execute `plans/02-representative.md`.

Why early: it creates the application-to-TeamMember/PLAYER lifecycle that Player experience depends on. It also exercises scope and capability design with real school/team boundaries.

## Phase 2B — Economy hardening (after Foundation schema)

Execute `plans/01b-economy-hardening.md`. Service-level design may start during Foundation, but the EconomyOperation migration lands **after** Plan 01's permission/scope migration (ADR-037). Plan 01B does **not** migrate `requireRole` on Economy admin routes; Foundation owns that mapping.

Why early: Staff, accreditation, optional Fanta rewards, and sponsor initiatives must integrate with a stable Economy service.

Exit: immutable, reconciled, configured XP/LP behavior with critical integration tests. Fanta rewards remain disabled.

## Phase 2C — Fanta integrity and Sandbox isolation (P0)

Execute `plans/01c-fanta-integrity.md` after Foundation schema. The snapshot/fact migration lands after 01B if both are in flight (ADR-037).

Control Center must **not** embed `/admin/fanta` in the shared shell until this phase exits.

Exit: immutable scoring inputs/facts, rebuildable projections, transaction-scoped market cutoff, and proven Sandbox isolation.

## Phase 3 — Player experience

Execute `plans/03-player.md` after Representative membership lifecycle is stable. It may begin read-only work earlier with seeded consistent memberships.

Exit: scoped player context, no duplicate Player entity, clear public/private projections.

## Phase 4 — Staff workspace

Execute `plans/04-staff.md` after Foundation and Economy hardening.

Why: check-in authorization is high-risk and completion rewards must not use legacy shift reward fields directly.

Exit: own shifts/check-in plus capability-based manager operations.

## Phase 5 — Sponsor workspace

Execute `plans/05-sponsor.md` after Foundation. Reuse Partner + SponsorLeague. Do not wait for a Content CMS: Contenuti in this phase is Partner profile + existing league assets only. NewsArticle publication stays out of scope.

Exit: Partner-scoped sponsor access and real published consumer content from existing Partner/SponsorLeague records, without PII leakage.

## Phase 6 — Control Center expansion

Execute `plans/06-control-center.md` incrementally:

1. shared `/admin` shell and Economy/Leagues migration (after Plan 01);
2. Fanta Sandbox migration **only after Plan 01C**;
3. People and Competition read surfaces (after the owning domain has a service);
4. role/permission and audit governance;
5. Staff/Representative/Sponsor management after Plans 02/04/05 services exist;
6. content, notifications, accreditation when owner domains exist — otherwise omit the section.

Why not fully first: the Control Center must orchestrate stable domain services rather than define them in UI.

## Phase 7 — Cross-role integration

Execute `plans/07-cross-role-integration.md` only for domains that have reached COMPLETE or a documented stable contract.

Hard gates: optional Fanta Economy executor requires 01B+01C and ships disabled. Accreditation and governed documents are **out of scope** here unless their product blockers are lifted.

Exit: lifecycle handoffs, notifications, Economy effects, contexts, profiles, and audit reconcile end to end for enabled integrations.

## Phase 8 — Security / QA / UX / Release

Execute `plans/08-final-qa.md`.

Exit: release gates, migration/restore, clean build, authorization matrix, mobile/Capacitor and accessibility verification.

## Parallelization map

```text
Baseline (slug + guard inventory)
   ↓
Foundation schema/guards/nav ───┐
   ├─ Representative ─→ Player
   ├─ Economy hardening (migration after Foundation)
   │     └─→ Staff
   ├─ Fanta integrity (migration after Economy if concurrent)
   │     └─→ Control Center Fanta/Sandbox slice
   ├─ Sponsor (Partner/SponsorLeague only)
   └─ Control Center shell (Economy/Leagues first)
                                  ↓
                         Cross-role (enabled domains)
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
