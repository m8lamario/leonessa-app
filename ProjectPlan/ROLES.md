# Roles and Workspaces

Status: canonical  
Companion: `PERMISSIONS.md`

## 1. Model

A role describes why a user enters a workspace. Permissions describe what the user can do. Domain scope describes where the action is valid.

```text
authenticated user
→ active UserRole assignment
→ role permissions
→ assignment capabilities
→ resource scope
→ allowed action
```

Roles are additive: a user may own several active assignments, including more than one assignment of the same role in different scopes. Revoked assignments remain in history.

## 2. Canonical role mapping

| Product term | Current `UserRoleType` | Decision |
|---|---|---|
| USER | `USER` | Keep |
| PLAYER | `PLAYER` | Keep, but verify active `TeamMember` |
| REPRESENTATIVE | `SCHOOL_REP` | Keep database key; use Representative as display label |
| STAFF | `STAFF` | Keep |
| STAFF_MANAGER | none | Capability bundle on STAFF; do not add a role |
| SPONSOR | none | Add `SPONSOR` only when sponsor workspace is implemented |
| OPERATIONS | `ORGANIZER` | Use as operations role with scoped permissions |
| ADMIN | `ADMIN` | Keep for platform/security administration |

`TeamMemberRole` (`PLAYER`, `COACH`, `MANAGER`, `SOCIAL_MANAGER`) and `StaffRoleType` (security, logistics, social, etc.) are domain classifications, not substitutes for application authorization roles.

## 3. USER

- Purpose: consume and participate in the Leonessa experience.
- Scope: self plus public resources.
- Workspace: Consumer.
- Reads: competitions, matches, teams, public profiles, rankings, missions, reward catalog, own notifications/economy/Fanta.
- Writes: own profile/settings, predictions, follows, referral participation, reward redemption, Fanta team.
- Forbidden: official data changes, other users' private data, role assignment, admin configuration.
- Primary navigation: Home, Fanta, Ranking, LP (only while USER is the active workspace).
- Required base permissions: `profile.self.read`, `profile.self.update`, `account.settings.read`, `account.settings.update`, `application.self.read`, `application.self.create`, `application.self.withdraw`, `competition.public.read`, `economy.self.read`, `reward.catalog.read`, `reward.redeem`, `notification.self.read`, `fanta.self.read`, `fanta.self.manage`.

`.manage` includes `.read` for the same resource. Own-context switching is not permission-gated (ADR-039).

Every account must retain one active global USER assignment. Other roles are additive: PLAYER/STAFF/REPRESENTATIVE/SPONSOR/OPERATIONS/ADMIN keep these consumer permissions unless an explicit DENY override exists.

## 4. PLAYER

- Purpose: operate as a registered player and see team/player-specific information.
- Scope: active `TeamMember` and its Team/Competition.
- Workspace: Player.
- Reads: own sporting record, team roster/calendar, private team communications explicitly marked for players.
- Writes: limited player profile fields, availability/acknowledgements introduced by an approved workflow.
- Forbidden: official results/events, roster approval, other teams' private data, Fanta scoring/value changes.
- Navigation: Overview, Squadra, Partite, Profilo giocatore (`/player/[teamMemberId]`).
- Workspace PR B (#46): `/player-workspace` (Il mio gioco) con squadra, prossime partite, gol/statistiche ufficiali e stato verifica.
- Eligibility invariant: active PLAYER role and active `TeamMember(role=PLAYER, leftAt=null)` must agree.

The role enables the workspace; `TeamMember` is the source of truth for team ownership and player identity. The existing public route at `src/app/player/[playerId]` identifies a player by `TeamMember.id` and must be preserved. Private workspace routes live at `/player-workspace` and must not be added under `src/app/player/` (ADR-041).

## 5. REPRESENTATIVE (`SCHOOL_REP`)

- Purpose: coordinate one school's participation.
- Scope: assigned School and, where specified, Competition.
- Workspace: Representative.
- Reads: school/team metrics, school applications, roster, schedule, school communications, aggregate engagement.
- Writes: team profile fields; application decisions only if `team.application.review` is granted; scoped announcements only if `communication.scoped.publish` is granted.
- Forbidden: Economy configuration, global roles, official score/events, another school's data, sensitive student data not required for the workflow, Leonessa operational STAFF grants.
- Navigation: Dashboard, Squadra, Candidature, Comunicazioni (workspace bar replaces consumer bottom nav).
- Workspace PR B (#46): `/representative` gestisce la rosa (placeholder, collegamento account = richiesta di verifica, `leftAt`). Niente `team.application.review`.
- Default permissions: `school.dashboard.read`, `team.scoped.read`, `team.profile.update`, `team.roster.manage`.
- Capability (not default): `team.application.review` (non seedato: il rappresentante richiede la verifica, approvano organizer/admin), `communication.scoped.publish`.

If product has not confirmed direct approval vs recommendation (ADR-P01), `team.application.review` stays unseeded for SCHOOL_REP and the Candidature UI is read-only or recommend-only.

Approval of applications is an atomic service operation. It may create membership and role context but never grants unrelated permissions.

## 6. STAFF

- Purpose: execute Leonessa operational duties.
- Scope: assigned Competition and own ShiftAssignments.
- Workspace: Staff.
- Reads: own shifts, instructions, location, relevant communications.
- Writes: confirm assignment, perform eligible check-in/check-out, report operational status.
- Forbidden by default: create shifts, assign people, override check-ins, edit competition data.
- Navigation: Oggi, Turni, Check-in, Comunicazioni.
- Workspace PR B (#46): `/staff` console partite (tabellino ufficiale). Turni e check-in restano fuori scope.
- Default permissions: `staff.shift.self.read`, `staff.shift.self.confirm`, `staff.checkin.self`, `match.event.manage`, `match.official.update`.

### STAFF_MANAGER capability bundle

Grant on a scoped STAFF `UserRole`, not as a new role:

- `staff.shift.manage`
- `staff.assignment.manage`
- `staff.checkin.record`
- `staff.attendance.read`
- `staff.communication.publish`

The bundle may be named in UI, but authorization evaluates individual permissions. It can be granted or revoked without changing the user's identity.

## 7. SPONSOR

- Purpose: operate for a partner organization.
- Scope: one Partner.
- Workspace: Sponsor.
- Reads: own partner profile, initiatives/leagues, aggregate campaign/reward reporting.
- Writes: partner content and draft initiatives subject to publication workflow.
- Forbidden: individual user economy history, private profiles, other partners, global publication/configuration, official sporting data.
- Navigation: Dashboard, Attivazioni, Contenuti, Report.
- Default permissions: `partner.self.read`, `partner.self.update`, `sponsor.initiative.manage`, `sponsor.report.aggregate.read`.

The existing `Partner` remains the organization record. Adding SPONSOR means adding user-to-Partner access, not creating another organization table.

## 8. OPERATIONS (`ORGANIZER`)

- Purpose: run competitions and day-to-day platform operations.
- Scope: one or more Competitions; some installations may grant global scope.
- Workspace: Control Center.
- Reads/writes: competition, match, team, staff, communications, operational dashboards according to **seeded** permissions.
- Default seed (ADR-038): operational competition/staff/communication reads and granted writes; not Economy mutation, not role/permission catalog, not system settings.
- Forbidden by default: `role.assignment.manage`, `permission.catalog.manage`, `permission.assignment.manage`, `system.settings.manage`, `economy.source.manage`, `economy.level.manage`, `economy.adjust`, `economy.fanta-reward.manage`, ADMIN grant/revoke, secret management, unrestricted personal-data exports.
- Optional explicit grants: `audit.read`, `economy.overview.read`, `economy.transaction.read`, `fanta.scoring.execute`.
- Default operational writes for this tournament: `match.official.update`, `team.application.review`, `role.assignment.scoped` (solo STAFF/SCHOOL_REP del proprio torneo; ADR-038 resta).
- Navigation: Control Center sections allowed by permissions.

ORGANIZER is not a junior ADMIN. Display labels must not render ADMIN as “Organizzatore” (current `ProfileDashboard` does). It is an independent operational role. Current code is inconsistent: some internal/Sandbox APIs allow ORGANIZER while `/admin/fanta` is ADMIN-only. Target seed follows this section, not the accidental API split.

## 9. ADMIN

- Purpose: security, access administration, platform configuration, and emergency correction.
- Scope: global.
- Workspace: Control Center.
- Reads/writes: only permissions explicitly assigned, including roles, permissions, system settings, audit, Economy configuration.
- Sensitive actions: re-authentication/step-up should be required when supported for role changes, destructive migrations, exports, and security settings.
- Forbidden: bypassing immutable ledger/audit rules. ADMIN uses audited services like every other role.

## 10. Active role and workspace

The selected context should reference an active `UserRole.id`; it must not be a free-form role string supplied by the client.

Resolution order:

1. Valid persisted preference for this user.
2. Active assignment marked primary.
3. Global USER assignment.

On each request, reject or repair the selection if the assignment is revoked, its scope is deleted, or its domain membership is no longer active. Switching changes defaults only; it does not hide cross-context data from explicit authorized deep links.

## 11. Assignment lifecycle

```text
PENDING/derived workflow
→ ACTIVE assignment
→ optional capability changes
→ REVOKED assignment
```

Current `assignedAt`, `assignedById`, and `revokedAt` are retained. Planned scope relations and capability records extend `UserRole`. Role grant/revoke and capability changes always create `AuditLog` entries and user notifications.

## 12. Invariants

- USER is global and cannot be removed while the account is active.
- Only one active primary context preference exists per user.
- A scoped role never authorizes resources outside its scope.
- PLAYER requires active player membership.
- STAFF shift duties never grant management capability.
- Team staff and Leonessa operational staff remain distinct.
- Representative access is school-scoped.
- Sponsor access is Partner-scoped and analytics are aggregate by default.
- ADMIN is not inferred from email, environment, UI route, or JWT claims alone.
- A user may hold USER plus any number of scoped assignments; losing a scoped assignment falls back to USER, never to an empty principal.
