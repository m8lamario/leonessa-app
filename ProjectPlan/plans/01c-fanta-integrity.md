# Execution Plan 01C — Fanta Integrity and Sandbox Isolation

## Context

Fanta has a strong pure scoring engine and substantial market/lineup/admin functionality, but production scoring reads the current editable roster. Confirmation stores no immutable formation, participation is incomplete, market cutoff is global and outside the transaction, and some Sandbox queries can modify non-Sandbox player values.

## Goal

Make existing Fanta results deterministic, replayable, and isolated without changing scoring amounts, roster rules, market values, or introducing Economy conversion.

## Dependencies

- `FANTA.md`, `DATA-ARCHITECTURE.md`, ADR-031 through ADR-035.
- Coordinate Prisma ownership with Plans 01 and 01B.
- Approved source for player participation; if unavailable, rollout remains blocked rather than assuming participation.

## Current State

- `FantasyLineupConfirmation` records team/matchday/time only.
- scoring-sync loads current `FantasyTeam.players`.
- Matchday round is derived from UTC date.
- `FantasyProcessedMatch` prevents duplicates but has no revision/reversal.
- market status is not Competition-scoped and is checked before the mutation transaction.
- Sandbox simulation/inspectors contain global TeamMember/Fanta queries.
- the database-backed snapshot parity test is skipped.

## Scope

- emergency Sandbox query isolation and production-fixture regression test.
- Competition/Fanta-season-scoped market cutoff rechecked in transaction.
- immutable lineup snapshot at confirmation/cutoff.
- versioned participation input.
- immutable/versioned player/team match score facts.
- rebuildable aggregate projections.
- official result revision preview/replay foundation.
- remove read-triggered achievement writes.
- Fanta Budget semantic naming where touched.

## Out of Scope

- changing any Fanta point, formation, transfer, fee, or value rule.
- enabling Fanta Economy rewards.
- defining unknown participation rules.
- redesigning Fanta UI.
- broad multi-competition product launch beyond required scoping.

## Architecture

```text
approved Match revision
+ lineup snapshot valid at kickoff
+ participation snapshot
+ scoring rule version
→ pure scoring engine
→ immutable player/team match facts
→ FantasyScore/FantasyPlayerStat/FantasyTeam projections
```

Production appends/supersedes facts through an audited replay. Sandbox uses the same inputs/engine but is constrained to a dedicated dataset scope.

## Database Changes

- Add lineup snapshot header/players tied to team and scoring period.
- Add participation fact/source/version.
- Add per-player/per-fantasy-team match score facts with source revision/rule version and supersession metadata.
- Add explicit Fanta season/Competition scope where necessary.
- Add indexes/unique constraints for one valid snapshot/fact version.
- Preserve current aggregate rows during dual-read validation.

## API Changes

- confirmation command writes immutable snapshot idempotently.
- market commands resolve scoped cutoff and recheck under transaction lock.
- scoring command accepts/resolves exact source versions, not current roster.
- Sandbox endpoints require dataset scope in services.
- correction endpoint initially supports preview; apply requires high-risk permission and approved policy.

## UI Changes

- no rule or layout redesign.
- show confirmation version/time and stale/reconfirmation state where necessary.
- Control Center labels data source, revision, lineup, participation, and Sandbox scope.
- disable unsafe correction/apply controls until prerequisites are satisfied.

## Permissions

- existing self Fanta ownership permissions.
- `fanta.scoring.execute`
- `fanta.sandbox.manage`
- future `match.official.update` plus separate high-risk replay permission.

## Implementation Tasks

1. Add failing regression proving current roster-after-kickoff changes scoring.
2. Inventory/fix every Sandbox global query; add production sentinel fixtures.
3. Define official scoring period/Competition and transactional cutoff policy.
4. Add additive lineup/participation/fact schema and migration.
5. Capture immutable lineup on confirmation/cutoff with idempotency.
6. Persist versioned scoring facts and derive projections.
7. Add dual-run parity/reconciliation against current aggregates.
8. Implement preview/replay foundation for corrected Match revisions.
9. Move achievement grants out of GET/social reads into explicit idempotent processing.
10. Enable skipped integration test and update CURRENT-STATE/DECISIONS.

## Acceptance Criteria

- editing the roster after kickoff cannot alter the scored lineup.
- absent/unknown participation does not silently award unsupported points.
- equal versioned inputs yield equal production/Sandbox score facts.
- no Sandbox action changes production sentinel rows.
- market commands at cutoff are deterministic and scoped.
- aggregates reconcile exactly to active score facts.
- repeat processing/replay is idempotent.
- current game values and Economy balances are unchanged.

## Test Requirements

- delayed scoring after market/roster edit.
- captain/bench snapshot preservation.
- participation present/absent/corrected.
- concurrent confirmation and cutoff market command.
- cross-Competition match and market scope.
- Sandbox reset/simulate/recalculate with production sentinels.
- source result correction preview/replay.
- projection rebuild and repeat replay.
- achievement read has no write side effect.

## Verification

Run PostgreSQL integration tests with production and Sandbox fixtures, current 166-test regression suite, scoring parity, projection reconciliation, Prisma validation, typecheck, lint, and build. Inspect before/after row counts and sentinel checks.

## Definition of Done

Global DoD plus immutable scoring inputs/facts are live, Sandbox isolation is proven, the skipped snapshot test is enabled, and no unexplained aggregate difference remains.

## Risks

- migrating historical lineups that were never snapshotted.
- defining participation without an authoritative source.
- dual-write divergence during rollout.
- correction replay accidentally duplicating predictions/Economy effects.
- large rebuild transaction duration.
