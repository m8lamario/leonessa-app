# Execution Plan 02 — Representative Workspace

## Context

`SCHOOL_REP` exists, but there is no scoped Representative workspace. Team pages and TeamApplication submission exist; no review/approval service or API exists. Teams are tied to School and Competition.

## Goal

Deliver a school-scoped workspace for participation oversight and a complete, audited application-to-membership workflow.

## Dependencies

- Plan 01 permission/context foundation complete.
- Representative product label maps to `SCHOOL_REP`.
- Team/School/Competition data is valid for the target season.

## Current State

- TeamApplication supports PLAYER/STAFF and PENDING/APPROVED/REJECTED.
- Users can apply only to a team belonging to their school.
- Application upsert prevents duplicate same-kind submission.
- Applications page links Leonessa Staff to contact rather than persistence.
- No representative assignment scope, review endpoint, decision reason, or membership provisioning.

## Scope

- Representative assignment to School/Competition.
- Representative shell/dashboard.
- scoped team profile and roster view.
- application queue/detail/approve/reject.
- atomic membership and PLAYER context provisioning.
- scoped communications entry point using existing notifications when available.
- audit and notifications.

## Out of Scope

- Official score/event changes.
- Global role administration.
- Leonessa staff recruitment.
- New chat/social network.
- Final product decision on representative direct approval vs recommendation; use permission configuration and inactive action if unresolved.

## Architecture

Representative services load Team/School first, then call `requireScopedCapability`. Approval is a state-machine command, not direct Prisma updates from a route. Domain membership and scoped role assignment are committed together.

## Database Changes

- Populate UserRole school/competition scopes from Plan 01.
- Add reviewer/decision timestamps, reviewer id, decision reason, and optional versioned form payload to TeamApplication if required.
- Add indexes for team/status/submittedAt and reviewer reporting.
- Do not add Representative, Player, or TeamStaff user tables.

## API Changes

- read representative dashboard for active context;
- list/get scoped applications with pagination/filter;
- approve/reject command with application version/idempotency;
- update allowed team profile fields;
- scoped communication command if included.
- Stable 409 for already-decided/stale application.

## UI Changes

- routes under `/representative`;
- Dashboard: participation status and actionable pending count.
- Squadra: team identity/roster; no duplicate match management.
- Candidature: queue then detail with decision confirmation.
- Comunicazioni: concise scoped workflow, not a generic inbox clone.
- mobile-first bottom navigation and desktop adaptation.

## Permissions

- `school.dashboard.read`
- `team.scoped.read`
- `team.profile.update`
- `team.application.review`
- optional `team.roster.manage`
- optional `communication.scoped.publish`

## Implementation Tasks

1. Validate and create representative assignments for test fixtures.
2. Define TeamApplication transition policy and optimistic concurrency token.
3. Implement scoped read models and approval/rejection transaction.
4. Provision TeamMember and PLAYER context idempotently on player approval.
5. Map team staff approval only to TeamMember role; do not grant operational STAFF.
6. Add audit and applicant notification.
7. Build workspace routes/navigation/states.
8. Add permission, privacy, concurrency, and mobile tests.
9. Update CURRENT-STATE and decisions.

## Acceptance Criteria

- Representative sees only assigned school/competition data.
- Application details expose only data required for review.
- Approval/rejection is idempotent and audited.
- PLAYER approval creates exactly one active membership/context.
- Team staff approval never creates Leonessa STAFF permission.
- Another school's application is inaccessible by URL/API manipulation.
- Empty, loading, stale, and error states are complete.

## Test Requirements

- correct/wrong school and competition scope;
- pending → approved/rejected transitions;
- two reviewers racing;
- repeated approval;
- existing membership or revoked applicant;
- notification and audit payload;
- direct API calls without permission;
- mobile queue/detail and keyboard confirmations.

## Verification

Use a disposable database scenario with two schools, two representatives, applications of both kinds, and concurrent approval. Run test, typecheck, lint, build, then inspect resulting UserRole/TeamMember/AuditLog records.

## Definition of Done

Global DoD plus no representative query lacks scope, all transitions are service-owned, and application status shown to user matches persisted state.

## Risks

- Ambiguous approval authority.
- Duplicate memberships from legacy data.
- Exposing minors' personal data.
- Conflating school representative, team manager, and organizer.
- Notifications sent before transaction commit.
