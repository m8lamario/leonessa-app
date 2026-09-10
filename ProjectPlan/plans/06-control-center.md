# Execution Plan 06 — Control Center Expansion

## Context

Separate admin pages exist for Economy, Fanta Sandbox, and sponsor leagues. All use ADMIN role checks, different shells/components, and partial audit. Competition, users, teams, players, representatives, staff, notifications, content, roles, permissions, and system sections are absent.

## Goal

Create one permission-filtered Control Center architecture and incrementally house existing/admin workflows without rewriting their domain services.

## Dependencies

- Plan 01 complete before any shared shell.
- Plan 01C complete before migrating `/admin/fanta` into that shell.
- Plan 01B complete before showing EconomyOperation drill-down (until then, keep current Economy tabs behind the new nav).
- Plans 02/04/05 provide management sections only when their services exist; otherwise omit the nav item.
- Keep URL prefix `/admin`.

## Hard gates

- Shell never writes Prisma.
- Do not copy `requireAnyRole(["ADMIN","ORGANIZER"])` into the seed.
- No fake dashboard metrics.
- No production Fanta correction apply UI until replay policy exists.
- ORGANIZER must not receive ADMIN-only Economy mutation by wrapping old pages.

## Current State

- `/admin/economy`: broad implemented tabs and APIs.
- `/admin/fanta`: Sandbox diagnostic/management surface.
- `/admin/leghe`: Partner/SponsorLeague management.
- no shared admin layout/landing navigation.
- no role/permission UI, audit viewer, user/competition/staff/content management.
- current protected admin endpoints generally use ADMIN equality.

## Scope

```text
Dashboard
People: Users, Teams, Players, Representatives, Staff, Sponsors
Competition: Competitions, Matches, Events
Engagement: Fanta, Economy, Rewards, Missions, Leagues
Operations: Accreditations, Notifications, Content
Governance: Roles, Permissions, Audit Log, System, Settings
```

The tree above is the **target IA**. This plan ships incrementally. Omit nav items whose domain service does not exist. Do not mark a placeholder section COMPLETE.

## Out of Scope

- database console;
- secret editing in browser;
- unrestricted bulk export;
- production Fanta correction without approved reversal design and Plan 01C;
- fake dashboard metrics;
- embedding Sandbox Fanta before isolation tests pass;
- shipping empty People/Competition/Accreditation/Content sections as COMPLETE.

## Architecture

Control Center page loaders use capability-filtered navigation and server read models. Commands call domain services; the shell never writes Prisma directly. High-risk operations require confirmation, reason, idempotency, audit, and where appropriate step-up authentication.

## Database Changes

- none for shell.
- domain-specific additions belong to owning plans.
- extend AuditLog with context/request/before-after fields through one reviewed migration.
- replace SandboxAuditLog writes through the central audit service.

## API Changes

- consistent admin error/pagination/filter/sort contracts;
- capability per endpoint;
- request ids and audit context;
- separate preview/validate from publish/apply for dangerous configuration;
- no generic CRUD endpoint that bypasses domain invariants.

## UI Changes

- dedicated admin layout with sidebar/drawer, breadcrumbs, page title/actions.
- compact tables, filters, pagination, detail panels.
- explicit environment badges for Sandbox/production.
- server-derived dataset scope on every Sandbox inspector/mutation; no global fallback query.
- destructive confirmations and result summaries.
- permission-denied/partial-access states.

## Permissions

Each section uses domain permissions from `PERMISSIONS.md`. ADMIN is seeded broadly; ORGANIZER receives only operational grants/scopes. Navigation item visibility follows permissions but routes independently enforce them.

## Implementation Tasks

1. Inventory existing admin routes, commands, and permission mapping (`/admin/economy`, `/admin/fanta`, `/admin/leghe`, plus `/api/internal/*` and `/api/dev/*`).
2. Build shared Control Center shell/navigation/layout primitives under `/admin` with no consumer bottom nav.
3. Move/link Economy and Leagues without behavior regressions.
4. Move/link Fanta **only after Plan 01C**; until then keep `/admin/fanta` Sandbox-gated and out of the shared landing or marked BLOCKED.
5. Add Dashboard using only measured health/metrics, never hardcoded healthy states.
6. Add People and Competition read-first sections only when domain services exist.
7. Add Roles/Permissions administration with last-admin lockout safeguards.
8. Add Audit Log viewer and centralize audit writes (stop new `SandboxAuditLog` writes).
9. Add Notifications/Content/Accreditations only as their domain plans mature — otherwise do not ship empty god pages.
10. Add admin accessibility, responsive, permission, and regression tests.
11. Update CURRENT-STATE per section, never marking a shell-only page complete.

## Acceptance Criteria

- one Control Center entry and coherent navigation.
- existing admin functionality remains operational.
- each route/command names a capability and scope.
- Operations can perform granted work without ADMIN.
- no section is marked complete without its domain workflow/DoD.
- Sandbox operations are unmistakable and cannot affect production.
- Control Center health indicators come from real checks rather than constant booleans.
- audit supports actor/action/target/context/reason/time.

## Test Requirements

- navigation matrix for ADMIN/ORGANIZER/scoped managers;
- direct forbidden routes;
- existing Economy/Fanta/Leagues regression;
- role/permission self-lockout and last-admin protection;
- pagination/filter/query bounds;
- destructive confirmations and duplicate submissions;
- desktop primary and mobile usable layouts.

## Verification

Run full quality commands. Execute smoke scripts for each available section using an ADMIN and bounded ORGANIZER. Verify audit records and no production writes from Sandbox controls.

## Definition of Done

Global DoD plus each shipped section has an owner service, permission, audit policy, empty/loading/error states, and CURRENT-STATE status based on workflow completion.

## Risks

- “god admin page” bypassing domain services.
- inconsistent APIs preserved behind a new visual shell.
- granting Organizer excessive access for convenience.
- loading unbounded datasets.
- confusing existing Sandbox Fanta tools with production management.
