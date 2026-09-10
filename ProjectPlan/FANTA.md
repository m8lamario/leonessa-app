# Fanta Architecture

Status: canonical  
Constraint: preserve current game behavior unless a separately approved product decision changes a rule.

## 1. Boundary

```text
Fanta Budget → market → roster/lineup
Official Match + MatchEvent → scoring engine → Fanta Points → Fanta ranking
```

Fanta Budget and Fanta Points are not XP or LP. Economy may optionally reward a configured Fanta result after Fanta finalizes it; no automatic conversion exists.

## 2. Current implementation

Implemented areas include:

- one FantasyTeam per user;
- starter/reserve team builder and captain;
- market, transfer accounting, temporary vacancies, market window;
- lineup confirmation and substitutions;
- pure shared scoring engine;
- production processed-match idempotency;
- matchday/team/player scores and statistics;
- player value engine/history;
- Fanta dashboard, market, team, social, public player profile;
- admin Sandbox Control Center, event editing, recalculation, inspectors, scenario reset/close day;
- automated tests for scoring, lineup, transfers, and sandbox snapshots.

### Release-blocking integrity gaps

- `FantasyLineupConfirmation` stores only the team/matchday/timestamp, not the confirmed players, roles, bench order, or captain.
- Production scoring reads the current `FantasyTeam.players`; a market change before delayed processing can therefore change the score for an already-started match.
- Participation is not yet a durable input: the current provider can return no participation data, causing active team members to be treated as participants.
- `getMarketStatus()` is not scoped by Competition and checks outside the market transaction, creating cross-competition and cutoff race risks.
- Matchday identity is derived from a UTC date rather than an official schedule entity.
- `FantasyProcessedMatch` prevents duplicate processing but cannot version, reverse, or replay corrected official results.
- Some Sandbox market/inspector queries are global and can update non-Sandbox `TeamMember` values. Sandbox isolation is therefore not proven.
- The database-backed Sandbox snapshot integration test is skipped.

These are correctness and isolation defects, not new game rules. They must be resolved before Fanta can be marked COMPLETE or before Fanta Economy rewards are enabled.

## 3. Sources of truth

- Official result/events: `Match`, `MatchEvent`.
- Player sporting membership: `TeamMember`.
- Current editable roster: `FantasyTeamPlayer`.
- Scoring selection target: immutable lineup snapshot captured for the official scoring period.
- Participation target: immutable participation snapshot/fact from the approved official source.
- Fanta rule code: `scoring-engine.ts` and constants.
- Processed official match: `FantasyProcessedMatch`.
- Match score target: immutable/versioned player and fantasy-team match facts.
- Matchday score: `FantasyScore` projection.
- Team total: `FantasyTeam.totalPoints` projection.
- Player cumulative Fanta stats: `FantasyPlayerStat` projection.
- Market value: `TeamMember.fantasyValue` plus value history.
- Budget: FantasyTeam budget projection, isolated from Economy.

Sandbox may rebuild projections; production remains incremental and idempotent.

## 4. Naming correction

Current schema/UI use `budgetLp`, “Budget LP”, LP suffixes for player values and transfer costs. This is semantically misleading even though it is technically separate.

Perform a compatibility-only migration:

- product label: “Fanta Budget”;
- unit label: neutral Fanta credits/budget, never LP;
- DTO fields: `fantaBudget`;
- constants: `paidTransferCostBudget`;
- database column rename through expand/migrate/contract or Prisma `@map`.

Do not change starting budget, values, fees, roster size, or transfer rules in this work.

## 5. Scoring

The current pure engine remains the single rule implementation for production, sandbox rebuild, and inspectors. UI displays derive their breakdown from engine output.

Requirements:

- no duplicate scoring constants;
- score only the immutable lineup/rule/participation versions valid at kickoff;
- unknown official event types score zero and are logged/observable until explicitly supported;
- captain multiplier is applied once;
- selection role drives lineup scoring while TeamMember role remains the player profile baseline;
- production processing is exactly-once in effect;
- correction/replay is an explicit operations workflow with before/after audit, not silent mutation.

Hardcoded Fanta rule values are game rules, not Economy source amounts. They may become configurable only through a dedicated future rules publication model with versioned matchday snapshots; do not reuse Economy configuration.

## 6. Market and lineup

- All mutations require authenticated ownership of the FantasyTeam.
- Market availability is determined server-side for the correct Competition/Fanta season and rechecked inside the transaction.
- Budget checks and roster invariants run inside serializable transactions.
- A roster never contains duplicate players, invalid role counts, multiple captains, or negative budget.
- Lineup confirmation is invalidated by applicable roster/captain changes.
- Transfer counters are matchday-scoped.
- Serialization conflicts should use bounded retry.

The existing market window currently derives from nearby global matches and can reopen while a match is still live. It must be replaced by an explicit, competition-scoped market period/cutoff without changing configured durations until product approves them.

## 7. Immutable scoring inputs and facts

Before production scoring hardening, add an additive model equivalent to:

```text
FantasyLineupSnapshot
- fantasyTeamId
- matchdayId and/or matchId
- capturedAt
- source confirmation id
- ruleVersion

FantasyLineupSnapshotPlayer
- playerId
- role/status/benchOrder
- isCaptain

PlayerParticipation
- matchId
- playerId
- status/source/version

FantasyPlayerMatchScore
FantasyTeamMatchScore
- matchId
- source revision/rule version
- points and breakdown snapshot
- superseded/reversed metadata
```

Editable roster, immutable lineup, participation, score facts, and aggregate projections have distinct responsibilities. `FantasyScore`, `FantasyPlayerStat`, and `FantasyTeam.totalPoints` become rebuildable projections from match facts.

## 8. Competition scoping evolution

Current Fanta is effectively global/Leonessa-Cup-specific. Before multi-competition:

```text
FantasySeason
- competitionId
- status
- ruleVersion
- market settings snapshot

FantasyTeam.fantasySeasonId
FantasyMatchday.fantasySeasonId
```

Migration must preserve existing teams by attaching them to the current Leonessa season. This is not required for role/workspace foundation unless multi-competition work begins.

## 9. Official correction and replay

ESL corrections after processing currently update Match and alert admins without reconciling Cup ranking, predictions, Fanta score, or Economy effects. Introduce a reviewed Match revision and replay workflow:

1. retain received and approved revision;
2. preview affected projections/economic operations;
3. reverse/supersede prior derived facts;
4. recompute deterministically from snapshotted inputs;
5. write before/after audit and reconciliation result;
6. emit compensating Economy operations only under an approved policy.

Do not silently mutate already-finalized derived history.

## 10. Optional Economy rewards

```text
finalized Fanta result
→ match a published EconomyFantaRewardRule
→ Economy source command
→ XP and/or LP
```

Rules remain disabled by default. Required safeguards:

- Plan 01B (operation envelope, durable limits) and Plan 01C (finalized facts, replay) are COMPLETE before any executor runs;
- result scope and period are explicit;
- one award per user/rule/result;
- reprocessing Fanta does not duplicate Economy effects;
- correction uses compensating operations;
- Fanta Points/Budget remain unchanged;
- config snapshot is stored on the Economy operation.

Do not enable rules from Control Center until those gates pass. Plan 07 may add the executor; it must ship disabled.

## 11. Control Center

Separate two responsibilities:

- Fanta Control Center: game data, Sandbox simulation, scoring/market diagnostics.
- Economy → Fanta Rewards: optional XP/LP outcomes after finalized Fanta results.

The current Fanta admin is Sandbox-oriented and must retain its environment gate. Do not migrate `/admin/fanta` into a shared Control Center shell until Plan 01C isolation tests pass. Production correction tools require `fanta.replay.execute`, confirmations, audit, and replay design — not `fanta.scoring.execute` alone.

Current auth split to migrate, not copy:

- `/admin/fanta` and `/api/admin/fanta/*`: `requireRole("ADMIN")`
- `/api/dev/*` via `guardAdminSandbox`: `ADMIN|ORGANIZER` plus `APP_SANDBOX_MODE`
- `/api/internal/fanta/scoring`: `ADMIN|ORGANIZER`

Sandbox services must prove every read/write is scoped to the Sandbox Competition/users. Environment flags and ADMIN role alone do not prevent a global Prisma query from modifying production rows.

## 12. Player overlap

Fanta player profile currently reads TeamMember and FantasyPlayerStat at **`/player/[teamMemberId]`** (`src/app/player/[playerId]/page.tsx`), without requiring authentication. It is a public sporting/Fanta projection, not the Player workspace. Metadata currently says “Valore fantasy N LP”; the naming migration must change that label to Fanta Budget units without changing the number.

The Player workspace may link to this route but must not duplicate stats, must not wrap this tree in an authenticated layout, and must not create a separate Player entity.

## 13. Risks

- legacy LP naming encourages accidental Economy coupling;
- current-roster scoring can change an already-started period;
- absent participation facts can award points to non-participants;
- global Sandbox queries can mutate production player values;
- global/TOCTOU market cutoff can permit invalid changes;
- global Fanta scope blocks safe multi-competition use;
- in-process schedulers are unreliable on serverless/multi-instance deployment;
- serializable operations without standardized retry can expose transient failures;
- paid transfer cost currently documented/logs as “+10 LP” in older decisions; the amount stays, the unit label becomes Fanta Budget.
- correction semantics need explicit operation/version history.

## 14. Tests and DoD

- existing scoring/lineup/transfer suites remain green;
- a confirmed lineup snapshot remains unchanged after later roster/market edits;
- participation status determines eligibility and is versioned;
- production and sandbox produce equal results for equal inputs;
- Sandbox tests prove no non-Sandbox row changes;
- concurrent market command at cutoff is rejected deterministically;
- official correction replay reconciles match facts and projections;
- budget can never become negative under concurrent commands;
- processed match and close-day commands are idempotent;
- player/team totals reconcile to matchday source rows;
- all user-facing labels distinguish Fanta Budget from LP;
- optional Economy rewards are off by default and duplicate-safe;
- desktop/mobile/reduced-motion UI states pass;
- typecheck, lint, test, build, and a Sandbox scenario replay pass.
