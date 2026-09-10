# Data Architecture

Status: canonical  
Database: PostgreSQL via Prisma 6  
Rule: all schema changes use reviewed Prisma migrations and explicit production backfill/rollback plans.

## 1. Existing aggregate inventory

### Identity and access

- `User`, Auth.js `Account`, `Session`, `VerificationToken`
- `UserRole` with enum role, primary flag, assigner, assignment/revocation timestamps
- `EmailVerificationDelivery`

### Competition and participation

- `School`, `Competition`, `Team`, `TeamMember`, `TeamApplication`
- `Match`, `MatchEvent`, `SchoolRanking`
- `Event`, `EventAttendance`
- `Shift`, `ShiftAssignment`, `CheckIn`
- `NewsArticle`

### Economy and engagement

- immutable-intent `PointTransaction`
- `UserLPBalance`, `UserXPBalance`, `SchoolSupportBalance`
- `Mission`, `UserMission`, `Badge`, `UserBadge`
- `EconomyRewardConfig`, `EconomyConfigHistory`, `EconomyLevel`
- `Reward`, `RewardRedemption`, `RewardEvent`, `EconomyAdjustment`
- `ReferralCode`, `Referral`, `ReferralDevice`
- `MatchPrediction`

### Fanta

- `FantasyTeam`, `FantasyTeamPlayer`, vacancies/confirmations/transfers/substitutions
- `FantasyMatchday`, `FantasyScore`, `FantasyPlayerStat`
- processed matches, value history, achievements/activity

### Notification/social/sponsor

- `Notification`, `PushDevice`, `NotificationDelivery`, `FollowedMatch`
- `UserFollow`
- `Partner`, `SponsorLeague`, `SponsorLeagueMember`
- `AuditLog`, `SandboxAuditLog`

The schema is substantially ahead of older ProjectPlan documents; Prisma and migrations are the current-state evidence.

**Identifier drift:** `prisma/seed.mjs` upserts competition slug `leonessa-cup-2026`. Runtime Cup/ranking/dashboard/Fanta helpers use `LEONESSA_CUP_SLUG = "leonessa-cup"` (`src/features/cup/server/sync-service.ts`). ESL sync upserts the runtime slug. Foundation must reconcile these before attaching `UserRole.competitionId` or Fanta season scope. Do not assume seed and production refer to the same row.

## 2. Ownership and invariants

- `User` is the account/person record; do not add role-specific user tables.
- Player identity is `TeamMember(role=PLAYER)` linked to User.
- Team staff is a TeamMember classification; Leonessa staff is `UserRole(STAFF)` plus shifts.
- Partner is an organization; sponsor access is a scoped user role.
- Competition owns official teams, matches, events, shifts, missions, and rankings.
- Point transactions, role assignments, redemptions, notification deliveries, and audit records preserve history.
- Balance and score columns are projections, not substitutes for source records.
- Soft-deleted resources are excluded from new operations but retained for references.

## 3. Planned authorization extension

Add:

```text
Permission
RolePermission
UserRolePermission
ActiveContextPreference
```

Extend `UserRole` with explicit nullable scope relations:

- `competitionId`
- `schoolId`
- `teamMemberId`
- `partnerId`

Add `SPONSOR` to `UserRoleType` only in the sponsor foundation migration. Add indexes for active assignments by user/role/scope and PostgreSQL CHECK constraints matching role to allowed scope. Backfill all current assignments as legacy/global before enforcing constraints.

Do not replace `UserRole` with a second assignment model.

Add PostgreSQL partial unique constraints for:

- one active global USER assignment per user;
- no duplicate active assignment for the same user/role/scope;
- at most one active `isPrimary=true` assignment per user.

## 4. Economy evolution

### Preserve

- `PointTransaction` as the ledger line.
- LP/XP balance tables as fast projections.
- unique idempotency keys.
- reward/redemption snapshots and audit history.

### Add an operation envelope

Current XP and LP for one business event are separate rows and admin reporting groups them heuristically by user/source/time. Add:

```text
EconomyOperation
- id
- userId
- sourceKey
- sourceType
- sourceId
- idempotencyKey unique
- reasonSnapshot
- configSnapshot Json
- actorId?
- createdAt

PointTransaction.operationId?
EconomyAdjustment.operationId?
RewardEvent.operationId?
```

This groups XP/LP effects deterministically without rewriting historical rows. Backfill can leave old rows with null operation id.

After explicit backfill, remove runtime XP fallback to `UserLPBalance.lifetimeEarned`; it masks incomplete migration. Compatibility fields named `currentLP` in level DTOs are deprecated and should be removed after callers move to XP names.

### Configuration

Keep `EconomyRewardConfig`, but make effect direction explicit before generic penalties are added. Conditions need a versioned, validated schema and evaluator; storing arbitrary JSON alone does not enforce behavior. Limits/cooldowns should count successful Economy operations, not presentation events.

## 5. Fanta data boundary

`FantasyTeam.budgetLp` and UI “Budget LP” are legacy names. The value is not Leonessa Points and never joins `PointTransaction`.

Migration sequence:

1. Rename DTO/UI vocabulary to Fanta Budget.
2. Add compatible Prisma field mapping or migrate column to `budget`.
3. Update constants such as paid transfer cost to “budget units”.
4. Verify no Economy service is called by market operations.

Do not alter amounts, scoring, roster rules, or market behavior as part of the rename.

`FantasyScore` remains per team/matchday; `FantasyTeam.totalPoints` and `FantasyPlayerStat` are projections. `FantasyProcessedMatch` protects production idempotency.

Current confirmation/scoring is not yet historically deterministic because confirmation does not snapshot the lineup and scoring reads the editable current roster. Add immutable lineup and participation snapshots plus versioned per-match scoring facts as specified in `FANTA.md`. Aggregates must be rebuildable from those facts.

Sandbox isolation is a data-safety invariant: every Sandbox query and write must include an enforced Competition/dataset scope. A runtime flag or role check is not a substitute for query scoping.

## 6. Application and membership lifecycle

Extend `TeamApplication` only where product workflows require:

- reviewer and decision reason;
- withdrawal/cancellation if approved;
- optional application form payload with a versioned schema;
- uniqueness rules that allow a later reapplication only by explicit policy.

The current global unique `(teamId,userId,kind)` can permanently return a rejected application. Prefer append-only attempts with a partial unique constraint allowing only one active/pending attempt.

This unique-constraint change belongs to **Plan 02**, not Foundation. Plan 01 only adds reviewer-ready nullable columns if Plan 02 is not yet running; it must not silently change application uniqueness.

Approval transaction:

1. lock/re-read pending application;
2. verify reviewer scope and roster constraints;
3. create/reactivate TeamMember;
4. create/reactivate the scoped role context when PLAYER;
5. update decision metadata;
6. audit and notify.

Never infer approval merely from role assignment.

## 7. Competition and correction integrity

Add database/application invariants for:

- home and away teams differ and belong to the Match competition;
- Team uniqueness policy per School/Competition is explicit;
- MatchEvent players belong to a participating team;
- Competition and Event/Shift time intervals are valid;
- scores, event minute, costs, stock, and balances respect non-negative constraints where applicable;
- active jersey-number uniqueness allows reuse after membership ends.

External result correction must not overwrite an approved processed result without a revision/replay record. Match revisions drive reconciliation of SchoolRanking, predictions, Fanta facts/projections, notifications, and any compensating Economy operations.

## 8. Staff

Existing `Shift`, `ShiftAssignment`, and `CheckIn` are the target core and must be reused. Add only missing operational fields proven by workflows, such as instructions, location/venue relation, capacity, check-in eligibility window, and cancellation reason.

Economy rewards for completed shifts reference the shift assignment through Economy; `Shift.rewardPoints/rewardType` are legacy configuration candidates and must not become a second reward source.

## 9. Sponsors

Reuse `Partner` and `SponsorLeague`. Add scoped user access through authorization. Future offers/campaigns use separate business records only if their lifecycle differs from Reward or SponsorLeague. A sponsor-funded reward should reference Partner from the existing Reward catalog rather than creating a second catalog.

Sponsor reports must derive aggregates from immutable events/transactions and avoid storing duplicated totals unless performance evidence requires a projection.

## 10. Documents and media

There is no current governed model; URL fields are ad hoc. Planned:

```text
MediaAsset
- storage provider/key/url
- mime/size/checksum
- owner/uploader
- status and timestamps

Document
- type
- mediaAssetId
- ownerUserId?
- explicit school/team/competition/partner scope
- visibility/status/version/expiry
- createdById
```

The storage adapter may continue using configured Cloudinary; database records own metadata and authorization. Signed upload/fetch flows must not expose provider secrets.

## 11. Accreditations

Accreditation is an entitlement, not the same as attendance:

```text
Accreditation
- user/holder, event or competition scope
- type/status/validity
- opaque token hash
- issuedBy/revokedBy

AccreditationScan
- accreditationId
- scanner actor/context
- result
- scannedAt
- idempotencyKey
```

A successful scan may create `EventAttendance` and trigger Economy in one transaction. Staff shift attendance continues to use `CheckIn`. Share a QR/token verification utility, not business tables.

## 12. Notifications and reward events

- `Notification`: durable user inbox.
- `NotificationDelivery`: per-channel attempt/idempotency.
- `RewardEvent`: ephemeral UX feedback/outbox.

These are complementary, not duplicates. Add references to the originating operation where useful. Delivery processing must be retryable and must not mark an event consumed before the client has accepted/displayed it.

## 13. Audit consolidation

`SandboxAuditLog` overlaps `AuditLog`. Target one append-only audit service and schema supporting environment, before/after, reason, request id, active context, and metadata. Migrate or retain historical sandbox records read-only, then stop writing the duplicate table.

## 14. Migration safety

Every execution plan that changes data must include:

- preflight counts and invariant queries;
- additive schema first;
- idempotent backfill;
- dual-read/write only when necessary and time-bounded;
- validation queries;
- constraint enforcement after validation;
- rollback that does not delete newly collected history;
- Prisma generate/validate, integration tests, and production backup/restore readiness.

Plans 01, 01B, and 01C all add tables. They must not land overlapping migrations. Sequence is Foundation catalog/scopes → EconomyOperation → Fanta snapshots/facts (ADR-037). Destructive renames use expand/migrate/contract, never a one-step drop on production.
