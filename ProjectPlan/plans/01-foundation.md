# Execution Plan 01 — Foundation, Permissions, Workspace

## Context

Leonessa already has Auth.js authentication, `UserRole`, role guards, a shared authenticated shell, top XP/LP/avatar navigation, and substantial consumer features. It does not have data-driven permissions, scoped role assignments, or active workspace switching.

## Goal

Introduce backward-compatible authorization and workspace foundations, migrate protected surfaces from direct role checks, and expose safe active-context switching without changing feature business behavior.

## Dependencies

- `MASTER-PLAN.md`, `ROLES.md`, `PERMISSIONS.md`, `DATA-ARCHITECTURE.md`, `DECISIONS.md`.
- Current Prisma migrations and Auth.js callbacks.
- No dependency on later role workspaces.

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

- Building Representative, Player, Staff, Sponsor pages.
- New economy/Fanta rules.
- Replacing Auth.js or JWT strategy.
- Dynamic custom role builder; roles remain the existing enum plus later SPONSOR.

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

- `workspace.switch`
- `role.assignment.read/manage`
- `permission.catalog.manage`
- `permission.assignment.manage`
- migrate existing admin endpoints to their domain permission.

## Implementation Tasks

1. Add pure permission/scope types, resolver design, and seed matrix tests.
2. Reconcile current Competition/School/Team identifiers and seed/runtime Leonessa Cup slug assumptions before assigning scopes.
3. Create additive migration and idempotent backfill/validation script.
4. Implement principal resolver, `can`, capability guards, page redirect behavior.
5. Add audit service for role/permission/context operations.
6. Add contexts read/switch API with server validation.
7. Centralize navigation configuration and extend AccountMenu accessibly.
8. Migrate every current `requireRole` call to a named capability; keep compatibility wrappers temporarily.
9. Add deny/scope integration tests and context switch UI tests.
10. Document migration result in CURRENT-STATE and any decision change in DECISIONS.

## Acceptance Criteria

- Existing USER/ADMIN/ORGANIZER behavior remains available according to seeded parity.
- Permission changes do not require route code edits.
- Same role can be represented in multiple scopes.
- Revoked/wrong-scope assignment cannot authorize direct API calls.
- User switches eligible contexts without re-authentication.
- Client-supplied role/scope cannot grant access.
- Navigation and API use the same permission vocabulary.
- Every current protected route has an explicit capability.

## Test Requirements

- Unit: permission merge, DENY precedence, fallback context, navigation filter.
- Database integration: scope relations, revoked roles, seed idempotency, parallel switch.
- Route: 401/403/404 semantics and direct unauthorized calls.
- UI: keyboard menu, focus return, mobile width, failed/revoked context.
- Regression: auth, onboarding, admin Economy/Fanta/leagues, consumer shell.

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
