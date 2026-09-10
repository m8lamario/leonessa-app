# Architecture Decisions

Status: canonical decision register  
Change policy: an agent may not silently contradict an ACCEPTED decision. It must document the conflict, impact, migration, and proposed replacement before implementation.

| ID | Status | Decision |
|---|---|---|
| ADR-001 | ACCEPTED | One `User` account may own multiple simultaneous roles. |
| ADR-002 | ACCEPTED | Active role/workspace is an operating context, not another account or authentication session. |
| ADR-003 | ACCEPTED | Authorization is role → permission/capability → resource scope; direct role checks are migration-only. |
| ADR-004 | ACCEPTED | `STAFF_MANAGER` is a capability bundle on scoped STAFF, not a separate role. |
| ADR-005 | ACCEPTED | Product “Representative” maps to existing database role `SCHOOL_REP`. |
| ADR-006 | ACCEPTED | `TeamMemberRole` and `StaffRoleType` classify domain duties and never independently grant app permissions. |
| ADR-007 | ACCEPTED | Existing `UserRole` is extended as the assignment record; no parallel role assignment system is created. |
| ADR-008 | ACCEPTED | Workspace scopes use explicit foreign keys; an unvalidated polymorphic scope string is not used. |
| ADR-009 | ACCEPTED | XP is cumulative experience and is never spent; only audited corrections may reduce it. |
| ADR-010 | ACCEPTED | LP is spendable currency with immutable ledger history and a balance projection. |
| ADR-011 | ACCEPTED | Fanta Points and Fanta Budget remain isolated from XP/LP. |
| ADR-012 | ACCEPTED | Economy is the only service allowed to mutate XP/LP balances. |
| ADR-013 | ACCEPTED | Reward Sources (earning/effects) and catalog Rewards (LP spending) are separate concepts. |
| ADR-014 | ACCEPTED | Historical transactions/config snapshots are immutable; corrections are compensating operations. |
| ADR-015 | ACCEPTED | Levels derive from configurable XP thresholds; threshold changes do not rewrite XP/history. |
| ADR-016 | ACCEPTED | Fanta result → Economy reward is optional and disabled until explicitly configured. |
| ADR-017 | ACCEPTED | Existing Fanta scoring engine remains the game-rule source of truth across production and Sandbox. |
| ADR-018 | ACCEPTED | Player remains `User` + `TeamMember`; no duplicate Player account/entity is introduced. |
| ADR-019 | ACCEPTED | Partner remains the sponsor organization; SPONSOR is scoped user access to Partner. |
| ADR-020 | ACCEPTED | Durable Notification, delivery attempts, and ephemeral RewardEvent have distinct responsibilities. |
| ADR-021 | ACCEPTED | Profile, account/settings, notifications, and applications remain separate information spaces. |
| ADR-022 | ACCEPTED | Consumer top nav is Logo + XP + LP + Avatar; notifications are reachable from Avatar. |
| ADR-023 | ACCEPTED | Control Center has a dedicated permission-filtered shell, separate from consumer navigation. |
| ADR-024 | ACCEPTED | Next.js App Router, React, TypeScript, CSS Modules, Prisma/PostgreSQL, Auth.js, Framer Motion, Capacitor, and current libraries remain the platform stack. |
| ADR-025 | ACCEPTED | Route Handlers are the mobile/web API boundary; feature server services own transactions and invariants. |
| ADR-026 | ACCEPTED | Migrations use additive expand/migrate/contract steps and preserve current Fanta/Economy data. |
| ADR-027 | ACCEPTED | Accreditation entitlement, event attendance, and staff check-in remain separate domain records while sharing QR verification utilities. |
| ADR-028 | ACCEPTED | `AuditLog` becomes the single audit write surface; Sandbox audit duplication is retired through migration. |
| ADR-029 | ACCEPTED | Product configuration fallbacks are bootstrap/emergency defaults, not the steady-state Economy source of truth. |
| ADR-030 | ACCEPTED | Numbered pre-master ProjectPlan files are historical implementation context; this canonical set governs new work. |
| ADR-031 | ACCEPTED | Fanta scoring uses the immutable lineup, participation, and rule version valid at kickoff; the later editable roster is never a historical scoring input. |
| ADR-032 | ACCEPTED | Per-match Fanta score facts are versioned/immutable and aggregate totals are rebuildable projections. |
| ADR-033 | ACCEPTED | Corrected official results use an explicit revision/replay workflow; processed rankings, predictions, Fanta scores, and Economy effects are not silently overwritten. |
| ADR-034 | ACCEPTED | Sandbox isolation is enforced in every database query/write and tested against production fixtures; environment flags and roles alone are insufficient. |
| ADR-035 | ACCEPTED | Read operations do not grant achievements or perform other domain mutations; such effects run through explicit idempotent commands/jobs. |
| ADR-036 | ACCEPTED | A non-consumer workspace replaces consumer bottom navigation. Control Center uses a dedicated `/admin` shell with no consumer bottom nav. Consumer destinations remain reachable by switching back to USER, not by stacking two bottom bars. |
| ADR-037 | ACCEPTED | Plans 01, 01B, and 01C may be designed in parallel, but Prisma migrations land in strict sequence: Foundation schema first, then EconomyOperation, then Fanta snapshot/fact tables. One agent owns the migration order at a time. |
| ADR-038 | ACCEPTED | ORGANIZER default seed is operational, not administrative. It does not include `role.assignment.manage`, `permission.*.manage`, `system.settings.manage`, `economy.source.manage`, `economy.level.manage`, `economy.adjust`, or `economy.fanta-reward.manage` unless explicitly granted later. |
| ADR-039 | ACCEPTED | Switching among a user's own eligible assignments is an identity/context operation, not a permission gate. Do not use `workspace.switch` (or any equivalent) to allow or deny own-context switching. Impersonating another user is out of scope. |
| ADR-040 | ACCEPTED | `/u/[userId]` remains behind the authenticated shell until a separate product decision makes Leonessa profiles anonymously public. `/player/[teamMemberId]` is already a public sporting/Fanta profile and stays outside that shell. |
| ADR-041 | ACCEPTED | The Player workspace must not be mounted under `src/app/player/`. That tree is the public TeamMember profile. Private player routes use `/player-workspace`. |
| ADR-042 | ACCEPTED | `execution/AGENT-INSTRUCTIONS.md` is the canonical operating contract for coding agents. It does not replace architecture documents; it defines how to execute them. Status tokens remain the spaced CURRENT-STATE values. |

## Provisional decisions requiring validation during execution

| ID | Status | Decision/gate |
|---|---|---|
| ADR-P01 | PROVISIONAL | Application approval creates TeamMember and role context atomically; exact representative vs operations approval rights must be confirmed by permission seed review. |
| ADR-P02 | PROVISIONAL | Active context preference is stored server-side and references `UserRole.id`; per-device vs per-account persistence will be chosen in Foundation without weakening validation. |
| ADR-P03 | PROVISIONAL | Economy uses an `EconomyOperation` envelope to group XP/LP lines; final schema follows migration spike and integration tests. |
| ADR-P04 | PROVISIONAL | Fanta legacy `budgetLp` is renamed semantically and physically without changing values; migration shape depends on production database compatibility. |
| ADR-P05 | PROVISIONAL | Scheduler work moves from in-process intervals to deployment-managed scheduled invocation with database idempotency/locking. |
| ADR-P06 | PROVISIONAL | Playwright is the preferred future E2E tool because no current E2E runner exists; dependency addition requires a focused execution-plan change. |
| ADR-P07 | PROVISIONAL | Private workspace URL prefixes remain `/player-workspace`, `/representative`, `/staff`, `/sponsor`; Control Center remains `/admin`. Change only with a NAVIGATION.md update. |

## Open product decisions

These do not block Foundation unless noted:

- whether Representatives can directly approve roster membership or only recommend it;
- which private player fields players may edit;
- sponsor initiative publication approval workflow and visible analytics;
- mission claim vs automatic completion rules;
- threshold-change notification policy for users whose calculated level changes;
- accreditation types, validity rules, transferability, and reward eligibility;
- production Fanta correction/reversal policy;
- notification preference taxonomy and mandatory operational messages;
- data retention/export requirements for minors and school stakeholders.

Agents must not invent these behaviors. They should implement safe inactive/draft states or raise an architectural conflict when the choice changes data or security semantics.

## Decision update format

For any update append:

```text
ID:
Date:
Status:
Context:
Decision:
Consequences:
Migration/rollback:
Supersedes:
Evidence:
```
