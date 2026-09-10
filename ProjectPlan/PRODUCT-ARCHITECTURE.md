# Leonessa Product Architecture

Status: canonical  
Baseline: repository at 2026-09-08  
Audience: product, architecture, autonomous coding agents

## 1. Product model

Leonessa is one platform with one account and multiple operational contexts. A person may participate as supporter, player, school representative, staff member, sponsor operator, organizer, or administrator without creating another account.

```text
User account
├─ Consumer workspace (USER)
├─ Player workspace (PLAYER + active TeamMember)
├─ Representative workspace (SCHOOL_REP + School scope)
├─ Staff workspace (STAFF + Competition scope)
├─ Sponsor workspace (SPONSOR + Partner scope)
└─ Operations workspace (ORGANIZER/ADMIN)
```

An active workspace changes navigation, default queries, and available actions. It does not change identity, create a second session, or grant authority by itself. A non-consumer workspace **replaces** consumer bottom navigation (ADR-036).

## 2. Product domains

| Domain | Aggregate/source of truth | Current implementation | Target responsibility |
|---|---|---|---|
| Identity | `User`, Auth.js `Account`/`Session` | Implemented | Authentication, account lifecycle, identity projection |
| Access | `UserRole` | Role checks only | Scoped role assignments, permissions, capabilities, active context |
| Competition | `Competition`, `School`, `Team`, `Match`, `MatchEvent` | Data and ESL sync implemented; management partial | Official sporting data and lifecycle |
| Team | `Team`, `TeamMember`, `TeamApplication` | Read experience and submission implemented | Membership and application lifecycle |
| Player | `User` + `TeamMember(role=PLAYER)` | Public/Fanta profile implemented | Player operational and public experience |
| Staff | `Shift`, `ShiftAssignment`, `CheckIn` | Schema only | Scheduling, attendance, manager operations |
| Economy | `PointTransaction`, balances, configs, levels | Substantial | XP/LP ledger, rules, levels, rewards, adjustments |
| Fanta | `Fantasy*` models | Substantial but integrity-blocked | Immutable lineup/participation inputs, isolated market, scoring facts/ranking |
| Engagement | missions, badges, referrals, predictions | Mixed, several flows implemented | Trigger Economy without owning balances |
| Notifications | `Notification`, `NotificationDelivery` | Inbox and match push implemented | Durable inbox and channel delivery |
| Reward feedback | `RewardEvent` | Global polling toast implemented | Ephemeral, accessible user feedback |
| Sponsor | `Partner`, `SponsorLeague` | Admin leagues and user ranking implemented | Sponsor-scoped operations and reporting |
| Content | `NewsArticle` | Schema/sandbox only | Editorial content workflow |
| Accreditations | none; placeholder UI | Not started | Entitlements, scans, attendance integration |
| Documents/media | none beyond URL fields | Not started | Governed metadata and storage references |
| Audit | `AuditLog`, `SandboxAuditLog` | Partial and duplicated | One append-only audit service |

Current Fanta game rules are not the blocker: the pure scoring engine is established. The blocker is historical input integrity and Sandbox data isolation. A confirmed lineup is not yet snapshotted, participation is incomplete, and some Sandbox queries are global. Preserve rules while correcting those persistence/scope boundaries.

## 3. Product principles

1. One page has one primary purpose.
2. Identity is stable; role and workspace are context.
3. Authentication never implies authorization.
4. Domain membership constrains permission scope.
5. XP, LP, Fanta Points, and Fanta Budget are four separate values.
6. Features emit business events; Economy decides configured XP/LP effects.
7. Configuration changes never rewrite historical transactions.
8. Official competition data and Fanta projections remain separate.
9. User-facing experiences are mobile-first; Control Center is data-dense and desktop-first but usable on mobile.
10. Missing behavior is shown as unavailable, never masked with mock data.

## 4. Workspace boundaries

### Consumer

Purpose: follow Leonessa, participate in predictions, missions, referral, rewards, Fanta, rankings, and social profiles. Scope is the authenticated user plus public data.

### Player

Purpose: understand personal sporting identity and team commitments. It is available only when the user has an active `TeamMember` with role `PLAYER`. `PLAYER` alone must not authorize access to another team's private data.

### Representative

Purpose: coordinate participation for one school/team in a competition. The existing database role remains `SCHOOL_REP`; “Representative” is the product label. Scope is an assigned school, optionally narrowed to a competition.

### Staff

Purpose: execute assigned operational work. `STAFF_MANAGER` is a capability set on a scoped STAFF assignment, not a separate identity role. Operational `StaffRoleType` values describe shift duties and do not grant application permissions.

### Sponsor

Purpose: manage content and initiatives for one `Partner` and view privacy-safe reporting. `Partner` is the organization; `SPONSOR` is the user access role. Do not create a duplicate Sponsor organization model.

### Operations

Purpose: administer product and event operations. `ORGANIZER` receives bounded operational permissions; `ADMIN` receives security/system permissions. Neither role bypasses resource checks or audit.

## 5. Core journeys

### Context switch

1. Avatar menu lists eligible contexts resolved server-side.
2. User selects a context.
3. `POST /api/account/context` validates that the role assignment is active and its domain scope still exists.
4. Server persists the preference and returns the target workspace home.
5. Navigation re-renders; no logout/login occurs.
6. Every later action still re-evaluates permission and resource scope.

### Application to membership

```text
User submits TeamApplication
→ Representative/authorized operator reviews
→ approval transaction creates/activates TeamMember
→ creates or activates scoped PLAYER/team-staff context
→ writes audit record
→ sends Notification
```

Approval must be idempotent. A team staff application creates a contextual team membership; it does not automatically create Leonessa operational STAFF access.

### Feature reward

```text
Verified domain event
→ Economy source lookup
→ eligibility/idempotency checks
→ XP and/or LP ledger entries + balance projection
→ level transition evaluation
→ RewardEvent outbox
→ accessible global feedback
```

The originating feature never writes balances directly.

### Reward redemption

```text
Authenticated command
→ reward/window/condition/user-limit checks
→ atomic LP debit + stock reservation + redemption snapshot
→ audit
→ user confirmation/claim lifecycle
```

### Official result to Fanta

```text
Official Match + MatchEvent (approved revision)
→ immutable lineup + participation + rule version at kickoff
→ single Fanta scoring engine
→ versioned match facts
→ FantasyPlayerStat/FantasyScore/FantasyTeam.totalPoints projections
→ optional configured Economy Fanta reward (disabled until 01B+01C)
```

Do not score from the later editable roster. The optional Economy step stays disabled unless a rule is explicitly published after integrity gates pass.

## 6. Information architecture

Global account destinations remain available from the avatar: identity profile, notifications, applications, settings, logout, and context switcher. Workspace navigation contains only the primary tasks for the active context and **replaces** the consumer bottom bar. The Control Center uses `/admin` and must not be inserted into consumer or role-workspace bottom navigation.

`/u/[userId]` is authenticated today (ADR-040). `/player/[teamMemberId]` is the public sporting/Fanta profile and is not the Player workspace.

Detailed routes and menu contracts are defined in `NAVIGATION.md`.

## 7. Platform layering

```text
App Router pages/components
        ↓
Route Handlers / server entry points
        ↓
Feature application services
        ↓
Authorization policy + domain invariants
        ↓
Prisma transaction boundary
        ↓
PostgreSQL
```

- Pages compose read models; they do not own business rules.
- Route Handlers are the stable boundary for web and Capacitor.
- Feature `server` modules own use cases and transaction boundaries.
- Pure domain logic stays framework-independent and unit-testable.
- Cross-feature calls use public exports; direct balance or role mutations are forbidden outside owning services.

## 8. Non-goals

- No microservices in the planned phases.
- No second authentication, notification, economy, Fanta scoring, or user system.
- No generic “workspace database” that duplicates School, Team, Competition, or Partner.
- No event bus infrastructure before transactional outbox needs justify it.
- No definitive economy amounts, Fanta reward rules, sponsor terms, or accreditation rules invented by engineering.

## 9. Success criteria

The architecture is successful when:

- one user can safely switch among all assigned contexts;
- permission changes are data/config changes rather than scattered role conditionals;
- every mutation is scope-checked server-side;
- each domain has one clear source of truth;
- execution plans can be delivered independently in dependency order;
- current Fanta, Economy, profile, referral, prediction, and notification behavior remains operational throughout migration.
