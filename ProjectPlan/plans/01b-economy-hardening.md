# Execution Plan 01B — Economy Hardening

## Context

Economy is already substantial: XP/LP balances, PointTransaction ledger, configurable sources/levels, catalog/redemption, admin adjustments, Fanta reward rules, global RewardEvent, and several feature adapters exist. Current gaps are migration/operation identity, fallbacks, condition enforcement, generic debits, retries, and integration tests.

## Goal

Make existing Economy the durable source of truth for all XP/LP operations without changing product amounts or Fanta mechanics.

## Dependencies

- Foundation (Plan 01) **schema and seed COMPLETE** before the EconomyOperation migration lands (ADR-037). Service-level design may start earlier.
- Foundation owns migrating Economy **admin guards**. This plan must not rewrite `requireRole` on `src/app/api/admin/economy/*` or it will conflict.
- `ECONOMY.md`, `DATA-ARCHITECTURE.md`, `DECISIONS.md` (ADR-009–016, ADR-029).
- production data preflight and current XP migration history.

## Hard gates

- Do not enable Fanta Economy rewards.
- Do not change Fanta Budget/Points or market fees.
- Do not invent a fifth currency for SponsorLeague; keep `LP_EARNED_DURING_LEAGUE` as an LP-ledger projection.
- Client/admin commands must not mint idempotency keys from `Date.now()` / `Math.random()`.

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
- enabling Fanta rewards or writing a production Fanta award executor (Plan 07, after 01C).
- changing Fanta Budget/Points.
- new reward fulfillment business rules.
- final mission/accreditation product behavior.
- SponsorLeague scoring-rule expansion beyond `LP_EARNED_DURING_LEAGUE`.
- migrating admin `requireRole` call sites (Plan 01).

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

1. Run data inventory/reconciliation for balances, XP fallback population, duplicate/missing keys. Files: `src/features/rewards/server/reward-engine.ts`, `economy-admin-service.ts`, `reward-catalog-service.ts`, `economy-config-service.ts`, `economy-levels.ts`.
2. Design additive EconomyOperation migration **after** Plan 01 migration is merged. Backfill deterministic pairs; leave heuristic history as legacy.
3. Implement operation-first source command with bounded retry and config snapshot. Stop counting limits/cooldowns from RewardEvent.
4. Add typed credit/debit effect and versioned conditions; fail closed on unknown versions.
5. Migrate referral (`src/features/referral`), email verification, prediction, and mission adapters without changing amounts.
6. Harden redemption: require client idempotency key in `src/app/api/rewards/[id]/redeem/route.ts`; remove `Date.now()` fallback in `reward-catalog-service.ts`. Admin adjust: require caller key; remove `Date.now()`+`Math.random()` in `economy-admin-service.ts`.
7. Implement atomic level-set validation/publication. Deprecate runtime use of `getLevelForLP` after callers use XP (`ranking-service` and `league-service` already use `getLevelForXP`).
8. Replace heuristic admin transaction grouping with `operationId`.
9. Correct RewardEvent consume/ack semantics (`reward-events-provider.tsx` lint is a related release fix, not an amount change).
10. Add PostgreSQL integration/concurrency/reconciliation tests and update CURRENT-STATE/DECISIONS.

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
