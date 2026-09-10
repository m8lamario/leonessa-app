# Economy Architecture

Status: canonical  
Rule: Economy is the only owner of XP/LP mutation. Fanta owns Fanta Points and Fanta Budget.

## 1. Four independent values

| Value | Meaning | Can decrease? | Source of truth |
|---|---|---|---|
| XP | cumulative experience/progression | only audited correction, never spending | XP ledger lines + `UserXPBalance` |
| LP | spendable Leonessa currency | yes, through authorized debit | LP ledger lines + `UserLPBalance` |
| Fanta Points | competitive Fanta performance | by Fanta scoring/recalculation rules | `FantasyScore`/`FantasyTeam.totalPoints` |
| Fanta Budget | market-only purchasing budget | yes, inside Fanta market | `FantasyTeam` budget projection |

There is no automatic conversion among them.

Four ranking boards consume these values without converting them:

| Board | Unit | Source |
|---|---|---|
| User ranking | XP | `UserXPBalance` |
| School ranking | competition points | `SchoolRanking` (not Economy) |
| Fanta ranking | Fanta Points | `FantasyTeam.totalPoints` / facts |
| SponsorLeague ranking | LP earned in league window | projection over `PointTransaction` type LP; rule `LP_EARNED_DURING_LEAGUE` |

SponsorLeague scoring is **not** a fifth currency and must not write its own ledger. Reserved league rules `FANTA_POINTS` / `MISSION_POINTS` / `EVENT_POINTS` stay unimplemented until product publishes them.

## 2. Current state to preserve

- `PointTransaction` has immutable amount/type/source/reference/idempotency.
- LP and XP balance projections exist.
- `awardLP`, `awardXP`, `spendLP`, and source-based awarding use serializable transactions.
- `EconomyRewardConfig` supports XP, LP, activation, limits, cooldown, windows, conditions storage.
- configurable `EconomyLevel`, Reward catalog, redemption, admin adjustment, Fanta reward-rule configuration, overview, and transactions UI exist.
- global `RewardEvent` queue displays XP/LP and level-up feedback.
- referral, email verification, and prediction flows call centralized Economy logic.

Do not replace these services or tables.

## 3. Known gaps

- hardcoded fallback source values and level thresholds still operate as runtime product configuration;
- some missions carry legacy `rewardPoints/rewardType` alongside `rewardXp/rewardLp`;
- mission UI currently falls back to an LP-only representation, so XP-only rewards can be shown incorrectly;
- Badge/UserBadge and hardcoded FantasyAchievement are parallel achievement paths with no shared grant/event contract;
- at least one Fanta achievement path performs writes while serving a read;
- source conditions are stored but not generally evaluated;
- source limits/cooldowns depend on RewardEvent rows rather than a durable operation record;
- XP falls back to lifetime LP for pre-migration users;
- level DTO still exposes deprecated LP-named aliases;
- prediction penalties use a custom debit path because generic source awarding supports credits only;
- XP+LP rows are grouped in admin history by a timestamp heuristic;
- Fanta source key mapping can resolve to MISSION;
- Fanta reward rules are configurable but no production award executor is established;
- reward conditions are display text and are not a versioned executable policy;
- serializable conflicts need bounded retry for critical redemption/award flows;
- reward redemption obtains one idempotent-path balance through the global client inside a transaction;
- `EconomyAdjustment.pointTransactionId` does not represent two-line XP+LP operations.
- redemption falls back to `redeem:${userId}:${rewardId}:${Date.now()}` when the client omits `idempotencyKey` (`reward-catalog-service.ts`); admin adjust builds keys with `Date.now()` + `Math.random()` (`economy-admin-service.ts`).
- `getLevelForLP` remains exported from `src/features/rewards/levels.ts` as a legacy alias; ranking/leagues already use `getLevelForXP`.

These are migration targets, not permission to rewrite working behavior.

## 4. Command architecture

Target public service:

```text
applyEconomySource(sourceKey, subject, reference, idempotencyKey)
creditXP / correctXP
creditLP / debitLP
redeemReward
applyAdminAdjustment
getEconomyProfile
```

All commands:

1. validate subject and authorized actor;
2. resolve active, versioned source configuration;
3. evaluate window, limits, cooldown, and typed conditions;
4. create/find one `EconomyOperation`;
5. write immutable XP/LP ledger lines;
6. update balances with guarded atomic statements;
7. derive level transition;
8. write RewardEvent and AuditLog in the same transaction;
9. return a stable result for retries.

Idempotency keys are supplied by the originating business event, never generated from `Date.now()` for retriable client commands.

## 5. Reward Sources

Reward Sources answer “why was XP/LP changed?” They are not catalog rewards.

Required fields:

- stable key/code;
- name, description, category;
- XP amount;
- LP effect (`NONE`, `CREDIT`, `DEBIT`) and non-negative amount;
- active;
- max per user;
- cooldown;
- start/end;
- versioned conditions;
- audit history.

Reuse existing keys where present (`referral.inviter`, `referral.invitee`, `prediction.correct`, `prediction.incorrect`, `email.verification`, etc.). New sources default to inactive until product configuration is intentionally published.

Conditions use a small discriminated schema, not arbitrary executable code. Unknown versions fail closed.

## 6. Sources and feature ownership

| Event | Domain owner | Economy behavior |
|---|---|---|
| Mission completed/claimed | Mission | configured source, idempotent by user+mission+claim |
| Referral completed | Referral | inviter/invitee sources, existing antifraud retained |
| Prediction settled | Prediction | correct credit or configured debit policy |
| Badge unlocked | Badge | optional inactive-by-default source |
| Achievement unlocked | owning feature | optional source |
| Fanta result | Fanta | optional published Fanta rule |
| Special event/attendance | Event/Accreditation | configured source after verified attendance |
| Admin correction | Economy admin | explicit adjustment, actor/reason/reference |

The feature verifies that the event occurred. Economy does not reproduce domain logic.

Achievement/badge granting must be an explicit idempotent command or job. Read APIs and profile/social queries remain side-effect free.

## 7. Levels

- Level thresholds come from active `EconomyLevel` rows.
- Level 1 at 0 XP is mandatory.
- Level numbers and XP thresholds are unique and strictly increasing.
- Names and optional badges are configurable.
- Changing thresholds recalculates the user's displayed current level from cumulative XP.
- Historical RewardEvents retain `levelFrom/levelTo` as event snapshots; they are not rewritten.
- A threshold change does not create retroactive XP transactions.
- Product must explicitly choose whether threshold changes emit catch-up level notifications; default is no notification until approved.

Control Center validates the full level set atomically before publication. Draft/edit and publish are safer than row-by-row live mutation.

## 8. Rewards catalog

Catalog Reward answers “how can LP be spent?”

Required:

- name/description/category;
- LP cost;
- stock where null means unlimited;
- active and availability window;
- per-user limit;
- typed conditions plus human-readable terms;
- media asset;
- display order;
- Partner reference when sponsor-funded;
- soft delete.

Historical redemption snapshots preserve name/category/cost/terms relevant at purchase time.

## 9. Redemption

Server-side flow:

1. authenticate and authorize `reward.redeem`;
2. require a client idempotency key;
3. re-read reward and validated conditions;
4. atomically reserve/decrement stock with `stock > 0`;
5. atomically debit LP with `balance >= cost`;
6. create redemption and immutable operation/transaction snapshots;
7. write audit/reward feedback;
8. retry bounded serialization conflicts;
9. return the same redemption for a repeated key.

No negative balance or stock is valid. Cancellation/refund is a new compensating operation; never edit/delete the original ledger line.

## 10. Admin adjustments

Required input: target, signed XP/LP corrections, reason, external/internal reference, admin-provided idempotency key. Store requested and actually applied deltas. Do not silently clamp a negative XP correction without recording the applied difference. LP debit policy must explicitly reject insufficient balance unless a documented correction workflow says otherwise.

Every adjustment creates EconomyOperation, PointTransaction lines, EconomyAdjustment, RewardEvent, and AuditLog atomically.

## 11. Reward Event System

`RewardEvent` is a presentation outbox shared by all features:

- XP gained/corrected;
- LP gained/spent/corrected;
- level up;
- badge;
- achievement;
- optional Fanta reward.

Requirements:

- unique event idempotency key tied to Economy/domain operation;
- FIFO queue, bounded polling/backoff, visibility recovery;
- acknowledge after client acceptance/display, not before;
- no duplicate animation within/across sessions;
- `aria-live=polite`, concise copy, no color-only meaning;
- reduced-motion static transition;
- safe-area placement and Capacitor compatibility;
- optional shared haptic through existing wrapper.

Durable notification is separate and only created when product rules require inbox history.

## 12. Economy Control Center

```text
Economy
├─ Overview
├─ Sources
├─ Levels
├─ Rewards
├─ Fanta Rewards
└─ Transactions
```

- Overview: LP circulation, XP generated, LP spent, redemptions, recent operations; metrics clearly define time/scope.
- Sources: draft/publish configured effects and conditions; impact preview.
- Levels: validate and publish the complete threshold set.
- Rewards: catalog, media, stock, terms, lifecycle.
- Fanta Rewards: inactive by default; references defined Fanta result types.
- Transactions: immutable operation/line drill-down, actor/reference/config snapshot.

All sections require individual permissions, not blanket ADMIN checks.

## 13. Tests

- simultaneous XP+LP award and deterministic operation grouping;
- idempotent retries and conflicting key payload;
- source disabled/window/limit/cooldown/condition;
- XP cumulative and correction;
- LP credit/debit/insufficient balance;
- level threshold changes and historical events;
- redemption inactive/window/condition/limit/unlimited stock/concurrency;
- admin adjustment actor/reason/reference and exact applied delta;
- referral/prediction/mission adapters;
- optional Fanta reward disabled and enabled;
- event queue deduplication, acknowledgement, reduced motion.

Integration tests must use PostgreSQL; pure config/level logic remains unit tested with Vitest.
