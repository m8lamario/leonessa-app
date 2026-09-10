# Execution Plan 04 — Staff Workspace

## Context

Prisma already models shifts, assignments, operational duty types, statuses, and check-ins. `src/features/staff` is empty and there are no staff pages/APIs. STAFF exists as a global role only.

## Goal

Implement scoped staff execution and manager capabilities on the existing data model, with reliable check-in, attendance, audit, and optional configured Economy rewards.

## Dependencies

- Plan 01 complete.
- Plan 01B Economy hardening complete before any shift completion writes XP/LP. Until then, completion must not call legacy `Shift.rewardPoints`/`rewardType` and must not call Economy.
- Competition and event schedule data is trustworthy.

## Hard gates

- No `STAFF_MANAGER` `UserRoleType`.
- TeamMember COACH/MANAGER/SOCIAL_MANAGER never opens this workspace.
- Check-in is not accreditation scanning.
- QR tokens are hashed, time-bound, replay-safe; never trust client timestamps as the only clock.
- Workspace routes `/staff`; replace consumer bottom nav.

## Current State

- `Shift` owns competition, duty type, interval, legacy reward fields, creator.
- `ShiftAssignment` has assignment/confirmation/check-in/completion states.
- `CheckIn` references the assignment and supports QR/MANUAL.
- No service, API, UI, QR token, manager capability, or integration tests.

## Scope

- Staff context scoped to Competition.
- own shift list/detail/confirm.
- server-authorized check-in/check-out.
- Staff Manager shift/assignment/attendance operations through capabilities.
- operational notifications.
- audit and Economy adapter for verified completion.

## Out of Scope

- separate STAFF_MANAGER role;
- payroll;
- generic HR system;
- team staff workflows;
- accreditation visitor scanning;
- hardcoded XP/LP rewards.

## Architecture

Staff role grants workspace entry. Individual assignment grants access to a shift. Manager actions require explicit capabilities and competition scope. Check-in token verification is server-side, time-bound, opaque, and replay-safe.

## Database Changes

- scope STAFF UserRole by competition.
- Add only workflow-proven Shift fields: instructions/location/capacity/check-in window/cancellation metadata.
- Add hashed, rotating check-in token/session model if static shift ids are insufficient.
- Add idempotency and result metadata to check-in records if required.
- Deprecate direct `Shift.rewardPoints/rewardType` after mapping to Economy source configuration; preserve historical values during migration.

## API Changes

- own shifts list/detail/confirm;
- check-in/check-out command;
- manager CRUD for shifts and assignments;
- manager attendance read/override with mandatory reason;
- no client-provided reward amount.

## UI Changes

- Staff: Oggi, Turni, Check-in, Comunicazioni.
- Manager controls appear through progressive disclosure in same workspace.
- Check-in shows eligibility and definitive success/error/replay state.
- Offline state never claims a recorded attendance before server confirmation.

## Permissions

Base: `staff.shift.self.read`, `staff.shift.self.confirm`, `staff.checkin.self`.  
Manager bundle: `staff.shift.manage`, `staff.assignment.manage`, `staff.checkin.record`, `staff.attendance.read`, `staff.communication.publish`.

## Implementation Tasks

1. Validate schema/state machine and write pure transition rules.
2. Add scoped services and permission policies.
3. Implement check-in token/replay/idempotency design.
4. Implement manager shift/assignment operations.
5. Connect notifications and optional Economy source after completion.
6. Build mobile staff workspace and data-dense manager views.
7. Add audit, concurrency, time-zone, security, and device tests.
8. Update CURRENT-STATE and decisions.

## Acceptance Criteria

- Staff sees only own assignments in active competition.
- Confirmation/check-in obey valid transitions and time window.
- Repeated scan creates one attendance/reward effect.
- Staff Manager is permission-based.
- Manual override records actor and reason.
- Team staff does not gain this workspace automatically.
- No direct point/balance mutation exists.

## Test Requirements

- all ShiftAssignment transitions;
- early/late/replayed/forged/wrong-user QR;
- concurrent check-in;
- manager correct/wrong scope;
- cancellation after assignment;
- time zones and daylight changes;
- notification and Economy idempotency;
- mobile camera permission denied/unavailable.

## Verification

Use a test competition with basic staff, staff manager, two shifts, and QR replay. Reconcile CheckIn, ShiftAssignment, PointTransaction/EconomyOperation, Notification, and AuditLog.

## Definition of Done

Global DoD plus check-in security threat cases pass and staff points/rewards have one configured source of truth.

## Risks

- QR replay or leaked identifiers.
- confusing team staff with operational staff.
- server/client clock disagreement.
- serverless retry duplicating attendance/reward.
- legacy reward fields creating parallel Economy logic.
