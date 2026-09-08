# Execution Plan 01B — Economy Hardening

## Context

Economy is already substantial: XP/LP balances, PointTransaction ledger, configurable sources/levels, catalog/redemption, admin adjustments, Fanta reward rules, global RewardEvent, and several feature adapters exist. Current gaps are migration/operation identity, fallbacks, condition enforcement, generic debits, retries, and integration tests.

## Goal

Make existing Economy the durable source of truth for all XP/LP operations without changing product amounts or Fanta mechanics.

## Dependencies

- Foundation permission vocabulary for admin capabilities may run in parallel, but schema ownership must be coordinated.
- `ECONOMY.md`, `DATA-ARCHITECTURE.md`, `DECISIONS.md`.
- production data preflight and current XP migration history.

## Current State

- XP/LP may be emitted as two unrelated PointTransaction rows.
- XP can fall back to lifetime LP.
- runtime defaults contain hardcoded values.
- conditions are stored but not generally evaluated.
- source limit/cooldown counts presentation RewardEvents.
- prediction debit, XP correction, and admin adjustment have specialized paths.
- critical serializable commands do not share retry/reconciliation infrastructure.

## Scope

- EconomyOperation envelope/correlation.
- verified XP backfill and fallback retirement.
- versioned source effect/condition evaluator.
- durable source limit/cooldown counting.
- deterministic credits/debits and admin corrections.
- redemption concurrency/idempotency hardening.
- atomic level-set validation/publication.
- RewardEvent acknowledgement/idempotency improvement.
- migrate existing feature adapters and reporting.

## Out of Scope

- new reward amounts or sources.
- enabling Fanta rewards.
- changing Fanta Budget/Points.
- new reward fulfillment business rules.
- final mission/accreditation product behavior.

## Architecture

One source command creates/fetches EconomyOperation, evaluates the snapshotted rule, writes zero/one XP line and zero/one LP line, updates projections, evaluates level transition, and records feedback/audit in one serializable transaction with bounded retry.

## Database Changes

- Add EconomyOperation and nullable operation relations.
- Add typed/versioned source effect/condition fields through additive migration.
- Backfill operation references where deterministic; leave ambiguous history explicitly legacy.
- Backfill UserXPBalance after reconciliation.
- Add constraints/indexes for unique operation idempotency and non-negative projections.
- Preserve all PointTransaction ids and historical amounts.

## API Changes

- touched admin/source/level/adjustment/redemption routes require stable idempotency, validation, errors, and permissions.
- transaction endpoint exposes operation plus immutable lines instead of timestamp grouping.
- no client supplies effective amount for domain-triggered rewards.

## UI Changes

- Control Center shows operation drilldown and config snapshot.
- Levels edit validated draft set before publish.
- reward feedback acknowledges after client acceptance/display.
- no visual redesign beyond state correctness.

## Permissions

- `economy.overview.read`, `economy.transaction.read`
- `economy.source.manage`, `economy.level.manage`
- `economy.adjust`
- `reward.catalog.manage`, `reward.redemption.manage`
- `economy.fanta-reward.manage`

## Implementation Tasks

1. Run data inventory/reconciliation for balances, XP fallback population, duplicate/missing keys.
2. Design additive EconomyOperation migration and backfill.
3. Implement operation-first source command with retry and config snapshot.
4. Add typed credit/debit effect and versioned conditions.
5. Migrate referral, verification, prediction, badge/mission adapters without changing values.
6. Harden redemption and admin adjustment idempotency/concurrency.
7. Implement atomic level-set validation/publication.
8. Replace heuristic admin transaction grouping.
9. Correct RewardEvent consume/ack semantics.
10. Add PostgreSQL integration/concurrency/reconciliation tests and update state/decisions.

## Acceptance Criteria

- every new XP/LP effect belongs to one EconomyOperation.
- repeated identical command returns same result; conflicting payload returns 409.
- balances reconcile to ledger and never become negative.
- XP no longer silently derives from LP after verified backfill.
- source conditions/limits/cooldowns fail closed and use durable operations.
- old transactions remain unchanged.
- current configured/default amounts are not silently altered.
- Fanta values and rules are untouched.

## Test Requirements

- migration from pre-XP and current snapshots;
- simultaneous XP+LP, only XP, only LP, debit;
- duplicate and serialization conflict retries;
- source windows/limits/cooldowns/unknown condition version;
- referral/prediction/verification parity;
- redemption stock/balance races;
- admin negative correction exact applied/requested deltas;
- level-set invalid/valid publication;
- ledger/projection reconciliation.

## Verification

Run pre/post SQL reconciliation on disposable PostgreSQL, all quality commands, concurrent command tests, and compare user-visible balances/history before/after migration for sampled users.

## Definition of Done

Global DoD plus no new direct balance mutation outside Economy, no runtime XP fallback, deterministic operation reporting, and zero unexplained reconciliation differences.

## Risks

- incorrectly backfilling XP from legacy LP.
- changing live reward amounts by materializing defaults.
- source condition semantics becoming executable/arbitrary.
- long serializable transactions under load.
- feature adapter drift or duplicate RewardEvents.
