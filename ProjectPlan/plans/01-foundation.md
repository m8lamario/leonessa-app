# Execution Plan 01 — Foundation, Permissions, Workspace

## Context

Leonessa already has Auth.js authentication, `UserRole`, role guards, a shared authenticated shell, top XP/LP/avatar navigation, and substantial consumer features. It does not have data-driven permissions, scoped role assignments, or active workspace switching.

## Goal

Introduce backward-compatible authorization and workspace foundations, migrate protected surfaces from direct role checks, and expose safe active-context switching without changing feature business behavior.

## Dependencies

- `MASTER-PLAN.md`, `ROLES.md`, `PERMISSIONS.md`, `NAVIGATION.md`, `DATA-ARCHITECTURE.md`, `DECISIONS.md` (especially ADR-036–041, ADR-038).
- Current Prisma migrations and Auth.js callbacks.
- Phase 0 slug strategy recorded (seed `leonessa-cup-2026` vs runtime `leonessa-cup`).
- No dependency on later role workspaces, 01B, or 01C **except** that this plan owns the first Prisma authorization migration (ADR-037).

## Hard gates

- Do not add `workspace.switch`. Own-context switching is ungated (ADR-039).
- Do not seed ORGANIZER with Economy mutation or role/permission/system settings (ADR-038).
- Do not mount workspace routes under `src/app/player/`.
- Do not change TeamApplication uniqueness (Plan 02) or add EconomyOperation / Fanta snapshot tables.
- Navigation: one task bar per workspace; remap Dashboard Profilo to `/u/[userId]`; remove duplicate Account item.

## Current State

- `UserRoleType`: USER, PLAYER, STAFF, SCHOOL_REP, ORGANIZER, ADMIN.
- Active roles are re-read in `requireUser`.
- `requireRole`/`requireAnyRole` are the only authorization abstraction.
- `isPrimary` is used for display/onboarding, not active workspace.
- Account menu has no context switch and contains an ambiguous duplicate Account link.

## Scope

- Permission catalog/default mappings.
- Scoped extension of `UserRole`.
- assignment-level capabilities.
- active context resolver/preference/API.
- permission guards and resource-scope policies.
- server-filtered navigation configuration and avatar switcher.
- route-by-route migration of current admin/internal guards.
- audit for access changes.

## Out of Scope

- `workspace.switch` permission (own-context switching is ungated).
- Building Representative, Player, Staff, Sponsor **pages** (nav config may include placeholders that 404 until those plans).
- EconomyOperation, Fanta snapshot/fact tables, TeamApplication uniqueness change.
- New economy/Fanta game rules.
- Replacing Auth.js or JWT strategy.
- Dynamic custom role builder; roles remain the existing enum plus later SPONSOR.
- Making `/u/[userId]` anonymously public (ADR-040).

## Architecture

`AuthorizationPrincipal` is resolved server-side from user, active UserRole assignment, default role permissions, assignment overrides, and explicit scope relations. JWT claims remain hints. `requireCapability` and `requireScopedCapability` become the only protected service entry points after migration.

Context switching references an eligible assignment id. Invalid/revoked preferences fall back to primary then USER.

## Database Changes

- Add Permission, RolePermission, UserRolePermission, ActiveContextPreference.
- Add nullable scope FKs/indexes to UserRole.
- Add permission effect enum.
- Seed stable permission codes and role mappings idempotently.
- Backfill existing roles; enforce scope constraints only after validation.
- Preserve ids/history and `isPrimary` during transition.

## API Changes

- `GET /api/account/contexts`
- `POST /api/account/context` with assignment id and CSRF/origin protection.
- Standardize error envelope for touched routes.
- Internal authorization principal remains server-only.

## UI Changes

- Context list and current scope in AccountMenu.
- Remove/rename duplicate Account destination.
- Render workspace nav from centralized config.
- Loading/error/fallback behavior for failed switches.
- No new application features.

## Permissions

Seed from `PERMISSIONS.md` §4. USER base includes account/application/fanta read+manage/reward catalog. SCHOOL_REP does **not** receive `team.application.review` until ADR-P01 is resolved. ORGANIZER seed follows ADR-038.

Do not invent `workspace.switch`.

Migrate these existing call sites to named capabilities (inventory as of 2026-09-10):

- `requireRole("ADMIN")` / `requireRoleForPage("ADMIN")`: `src/app/api/admin/economy/*`, `src/app/api/admin/fanta/*`, `src/app/api/admin/leagues/*`, `src/app/api/admin/partners/*`, `src/app/admin/economy/page.tsx`, `src/app/admin/leghe/page.tsx`, `src/app/admin/fanta/page.tsx`.
- `requireAnyRole(["ADMIN","ORGANIZER"])`: `src/app/api/internal/fanta/scoring/route.ts`, `src/app/api/internal/notifications/kickoff/route.ts`, `src/app/api/dev/sandbox-guard.ts`.

Map Sandbox admin APIs to `fanta.sandbox.manage` (ADMIN default). Map internal scoring to `fanta.scoring.execute` (ADMIN default, ORGANIZER optional grant). Do not preserve the accidental ORGANIZER Sandbox access.

## Implementation Tasks

1. Add pure permission/scope types, resolver design, and seed matrix tests that encode PERMISSIONS.md §4 (ORGANIZER exclusions included).
2. Reconcile Competition identifiers: decide canonical slug, dual-read if needed, and document the choice in DECISIONS before backfilling `UserRole.competitionId`.
3. Create additive Permission / RolePermission / UserRolePermission / ActiveContextPreference / UserRole scope FK migration and idempotent backfill. Do not enforce CHECK constraints until validation queries pass.
4. Implement principal resolver, `can`, `requireCapability`, `requireScopedCapability`, page redirect behavior. JWT remains a hint.
5. Add audit service writes for role/permission/context operations on existing `AuditLog`.
6. Add `GET /api/account/contexts` and `POST /api/account/context` (assignment id only, CSRF/origin protection). Invalid preference falls back to primary then USER.
7. Centralize navigation in `src/shared/components/navigation`: permission-filtered config; replace consumer bottom nav when a non-USER context is active (ADR-036); keep `/fanta/team` hide; extend `AccountMenu.tsx`; remap `user-dashboard.tsx` Profilo link from `/profile` to `/u/[userId]`; remove duplicate Account item; stop labeling ADMIN as Organizzatore in `profile-dashboard.tsx`.
8. Migrate every inventoried `requireRole` / `requireAnyRole` call to a named capability; keep wrappers temporarily. Leave 01B/01C schema files untouched.
9. Add deny/scope PostgreSQL integration tests and context-switch UI tests (keyboard, 320px, failed/revoked, one bottom bar).
10. Document migration result in CURRENT-STATE and any decision change in DECISIONS.

## Acceptance Criteria

- Existing USER/ADMIN/ORGANIZER behavior remains available according to seeded parity.
- Permission changes do not require route code edits.
- Same role can be represented in multiple scopes.
- Revoked/wrong-scope assignment cannot authorize direct API calls.
- User switches eligible contexts without re-authentication and without a `workspace.switch` permission.
- Client-supplied role/scope cannot grant access.
- Navigation and API use the same permission vocabulary; only one task bar is visible.
- Dashboard and avatar Profilo both open `/u/[userId]`; Account duplicate is gone.
- Every inventoried protected route has an explicit capability, including `requireAnyRole` internals.
- ORGANIZER cannot call Economy adjust/source/level or Sandbox manage with the default seed.

## Test Requirements

- Unit: permission merge, DENY precedence, fallback context, navigation filter, ORGANIZER seed exclusions.
- Database integration: scope relations, revoked roles, seed idempotency, parallel switch, slug backfill against both competition rows if both exist.
- Route: 401/403/404 semantics and direct unauthorized calls for each inventoried admin/internal/dev guard.
- UI: keyboard menu, focus return, mobile width, failed/revoked context, single bottom bar.
- Regression: auth, onboarding, admin Economy/Fanta/leagues, consumer shell, `/player/[id]` still unauthenticated.

## Verification

Run migration preflight/validation on a disposable PostgreSQL copy, then:

```text
npm run prisma:validate
npm run prisma:generate
npm run test
npm run typecheck
npm run lint
npm run build
```

Manually verify one multi-role user and one revoked-scope deep link.

## Definition of Done

Global DoD plus: all legacy direct role checks are inventoried; any retained check has a documented removal task; permission seed and scope constraints are reproducible; rollback preserves role history.

## Risks

- Locking out current admins through bad seed/backfill.
- JWT/session stale claims confusing UI.
- polymorphic-scope temptation weakening FK integrity.
- hidden route that still uses role equality.
- migration constraints applied before legacy data is normalized.
