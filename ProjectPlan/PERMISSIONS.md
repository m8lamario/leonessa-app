# Authorization and Permissions

Status: canonical  
Baseline problem: current guards query active `UserRole` records but authorize only by role equality. This is secure for the small implemented admin surface, but cannot express scoped multi-role workspaces or Staff Manager capabilities.

## 1. Policy model

```text
Role assignment
  + role-to-permission defaults
  + assignment ALLOW/DENY overrides
  + active domain scope
  + resource/business invariants
  = authorization decision
```

Default is deny. UI visibility is only a convenience; every page loader, Route Handler, server action, and service mutation checks authorization server-side.

## 2. Permission naming

Use stable lower-case codes: `<domain>.<resource>.<action>`, adding `.self`, `.scoped`, or `.aggregate` when that distinction is meaningful.

Examples:

- `profile.self.update`
- `team.application.review`
- `staff.shift.manage`
- `economy.source.manage`
- `match.official.update`
- `sponsor.report.aggregate.read`

Codes are data and API contracts. Display labels are localized UI content.

## 3. Permission catalog

### Account and access

- `profile.self.read`, `profile.self.update`, `profile.public.read`
- `account.settings.read`, `account.settings.update`
- `application.self.read`, `application.self.create`, `application.self.withdraw`
- `role.assignment.read`, `role.assignment.manage`, `role.assignment.scoped`
- `permission.catalog.manage`, `permission.assignment.manage`

Own-context switching is not a permission (ADR-039). Do not add `workspace.switch`.

### Competition

- `competition.public.read`, `competition.scoped.read`, `competition.manage`
- `match.public.read`, `match.official.update`, `match.event.manage`
- `event.public.read`, `event.manage`
- `ranking.public.read`, `ranking.recalculate`

### School, team, player

- `school.public.read`, `school.dashboard.read`, `school.manage`
- `team.public.read`, `team.scoped.read`, `team.profile.update`
- `team.application.review`, `team.roster.manage`
- `player.public.read`, `player.self.read`, `player.self.update`, `player.manage`

### Staff

- `staff.shift.self.read`, `staff.shift.self.confirm`
- `staff.checkin.self`
- `staff.shift.manage`, `staff.assignment.manage`
- `staff.checkin.record`, `staff.attendance.read`
- `staff.communication.publish`

### Economy and rewards

- `economy.self.read`
- `economy.overview.read`, `economy.transaction.read`
- `economy.source.manage`, `economy.level.manage`
- `economy.adjust`
- `reward.catalog.read`, `reward.redeem`, `reward.catalog.manage`, `reward.redemption.manage`
- `economy.fanta-reward.manage`

### Fanta

- `fanta.self.read`, `fanta.self.manage`
- `fanta.admin.read`, `fanta.sandbox.manage`
- `fanta.scoring.execute`, `fanta.market.configure`
- `fanta.replay.execute` (high-risk official-result replay; not implied by `fanta.scoring.execute`)

### Communication/content

- `notification.self.read`, `notification.preference.update`
- `communication.scoped.publish`, `communication.global.publish`
- `content.public.read`, `content.draft.manage`, `content.publish`

### Sponsor, documents, accreditations

- `partner.self.read`, `partner.self.update`, `partner.manage`
- `sponsor.initiative.manage`, `sponsor.report.aggregate.read`
- `document.self.read`, `document.scoped.read`, `document.manage`
- `accreditation.self.read`, `accreditation.manage`, `accreditation.scan`

### System

- `audit.read`, `system.settings.manage`, `system.health.read`
- `data.export.personal`, `data.export.operational`

## 4. Default role matrix

Legend: B = base seed; C = explicit grant only; S = also requires resource scope; — = denied by default.

**STAFF Manager is not a role.** The column is the STAFF assignment plus the manager capability bundle (ADR-004).

`.manage` includes `.read` on the same resource. DENY overrides beat role defaults.

| Capability area | USER | PLAYER | REPRESENTATIVE | STAFF | STAFF + manager caps | SPONSOR | OPERATIONS | ADMIN |
|---|---|---|---|---|---|---|---|---|
| Consumer/self features | B | B | B | B | B | B | B | B |
| Player private workspace | — | S | — | — | — | — | C | C |
| School dashboard / team profile | — | — | S | — | — | — | C/S | C |
| Review team applications | — | — | — | — | — | — | B/S | C |
| Manage team roster | — | — | B/S | — | — | — | C/S | C |
| Own shifts/check-in | — | — | — | S | S | — | C/S | C |
| Manage shifts/attendance | — | — | — | — | S | — | C/S | C |
| Sponsor initiatives / aggregate reports | — | — | — | — | — | S | C | C |
| Partner catalog (`partner.manage`) | — | — | — | — | — | — | — | C |
| Global communication publish | — | — | — | — | — | — | — | C |
| Official match/events | — | — | — | B/S | B/S | — | C/S | C |
| Staff console / managedBy STAFF (#46 PR B) | — | — | — | B/S | B/S | — | C/S | C |
| Scoped role assignment (STAFF/SCHOOL_REP) | — | — | — | — | — | — | B/S | C |
| Economy overview/transactions (read) | — | — | — | — | — | — | C | C |
| Economy source/level/adjust / Fanta rewards | — | — | — | — | — | — | — | C |
| Fanta self team | B | B | B | B | B | B | B | B |
| Fanta scoring execute | — | — | — | — | — | — | C | C |
| Fanta Sandbox manage | — | — | — | — | — | — | — | C |
| Fanta official replay | — | — | — | — | — | — | — | C |
| Roles/permissions catalog | — | — | — | — | — | — | — | C |
| Audit log read | — | — | — | — | — | — | C | C |
| System/security settings | — | — | — | — | — | — | — | C |

Exact grants are seeded in the permission catalog and editable only through an audited Control Center workflow. Safety-critical permissions remain protected system permissions and cannot be removed from the last active administrator.

ORGANIZER is not seeded with `partner.manage` or `communication.global.publish` (ADR-048): Partner has no `competitionId`, and kickoff dispatch is global across tournaments. Kickoff still runs from the fan-tick cron; the manual POST is ADMIN-only.

Do not copy current `requireAnyRole(["ADMIN","ORGANIZER"])` call sites into the seed. Those call sites (internal scoring, kickoff dispatch, `/api/dev` sandbox guard) are migration inventory for Plan 01, not the target policy.

## 5. Scope evaluation

Resource checks follow explicit foreign keys:

- Player assignment → `TeamMember` → Team → Competition/School.
- Representative assignment → School and optional Competition.
- Staff assignment → Competition; self actions additionally require `ShiftAssignment.userId`.
- Sponsor assignment → Partner.
- Organizer assignment → Competition or approved global scope.
- Admin assignment → global.

Do not rely on route parameters alone. Load the resource, derive its scope, and compare it with the authorized assignment inside the service or transaction.

## 6. Target persistence

Extend, do not replace, `UserRole`.

```text
Permission(id, key unique, description, risk, active)
RolePermission(role, permissionId, createdAt)
UserRole(existing fields + explicit nullable scope FKs)
UserRolePermission(userRoleId, permissionId, effect ALLOW|DENY, assignedById, timestamps)
ActiveContextPreference(userId unique, userRoleId, updatedAt)
```

Use explicit nullable relations (`schoolId`, `competitionId`, `teamMemberId`, `partnerId`) plus PostgreSQL CHECK constraints appropriate to each role. Avoid an unenforced polymorphic `scopeId`.

Migration is phased:

1. Add catalog and nullable scope fields.
2. Seed permissions/default role mappings.
3. Backfill existing roles as global legacy assignments.
4. Add service-level permission evaluation in shadow/log mode.
5. Migrate guards route-by-route.
6. Enforce scope constraints after data validation.
7. Remove direct role checks only after parity tests.

## 7. Authorization API

Target server API:

```ts
requireCapability("economy.source.manage")
requireScopedCapability("team.application.review", { teamId })
can(userId, "staff.checkin.self", { shiftAssignmentId })
getAuthorizedContexts(userId)
```

The resolver returns an authorization principal containing user id, active assignment id, permission set, and resolved scope. It must re-query active assignments from Prisma; JWT role claims are presentation/cache hints only.

Business rules remain separate from access rules. Having `reward.redeem` does not bypass stock, window, balance, or user-limit checks. Having `fanta.scoring.execute` does not grant `fanta.replay.execute` or `fanta.sandbox.manage`.

## 8. API behavior

- Missing authentication → `401 UNAUTHORIZED`.
- Authenticated without permission/scope → `403 FORBIDDEN`.
- Inaccessible resource should return `404` when revealing its existence is sensitive.
- Invalid state/input → `400`.
- Conflicting idempotency/resource state → `409`.
- All errors use `{ code, message, requestId? }`.

## 9. Audited actions

Always audit:

- role/permission grant, change, revoke;
- active context anomalies or denied high-risk attempts;
- official results/events changes;
- application decisions and membership changes;
- shift/check-in overrides;
- Economy configuration, levels, adjustments, reward administration;
- sponsor publication and accreditation issuance/revocation;
- exports and system settings.

Audit records are append-only and include actor, active assignment/context, action, target, scope, reason where required, before/after metadata with secrets removed, request id, and timestamp.

## 10. Tests

For each permission:

- unauthenticated;
- role has no grant;
- grant in correct scope;
- same role in wrong scope;
- revoked role;
- assignment ALLOW and DENY override;
- resource no longer exists/soft-deleted;
- UI hidden but direct API call attempted;
- ADMIN still subject to immutable business invariants.

A role matrix unit test must assert seeded defaults, while service integration tests prove resource scoping against PostgreSQL.
