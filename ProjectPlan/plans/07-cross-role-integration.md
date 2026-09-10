# Execution Plan 07 — Cross-role Integration

## Context

Role workspaces share identity, teams, competition data, Economy, notifications, and audit. Independent implementation can leave duplicated workflows or broken handoffs unless integrations are verified end to end. Documents and accreditations are product-blocked and stay out of this plan.

## Goal

Connect lifecycle transitions and shared services across roles while preserving one source of truth per domain.

## Dependencies

- Only integrate domains whose owning plan is COMPLETE or has a documented stable command contract.
- Plan 01 context/permissions complete.
- Economy operation model (01B) required before any new XP/LP adapter.
- Fanta optional rewards require 01B **and** 01C COMPLETE and remain disabled.

## Hard gates

- Do not create Accreditation or Document models here (product-blocked).
- Do not enable Fanta Economy rules.
- No client-orchestrated multi-domain mutation.
- No second notification or Economy system.

## Current State

Some cross-domain integrations already work: email verification/referral/prediction → Economy; match follow → notification; official matches → rankings/Fanta. Role/workspace handoffs, application approval, staff completion, sponsor publication, documents, and accreditation flows are incomplete.

## Scope

- application → membership → workspace (Plans 02/03).
- shift completion → optional Economy → RewardEvent/Notification (Plan 04 + 01B).
- Fanta result → optional Economy reward **executor shipped disabled** (01B+01C).
- sponsor initiative → publication → consumer visibility (Plan 05, SponsorLeague only).
- active-context deep links and notification routing.
- profile/read-model consistency across contexts.
- audit correlation across operations.

## Out of Scope

- new standalone features.
- definitive reward values.
- cross-role chat.
- data warehouse/advanced analytics.
- Accreditation/Document implementation.
- enabling Fanta Economy rewards.

## Architecture

Integrations use explicit application service calls or transactional outbox records. No UI invokes multiple APIs to simulate one atomic business operation. Event names and idempotency references are stable and owned by the originating domain.

## Database Changes

- EconomyOperation correlation fields only if 01B left them unused.
- origin/reference fields on RewardEvent/Notification/Audit where needed.
- no Accreditation/Document models.
- no duplicated user/team/balance/score data.

## API Changes

- atomic commands for approval, completion, and publication (no accreditation scan).
- canonical deep-link targets.
- status/reconciliation endpoints for operations only.
- idempotency keys required on retriable cross-domain commands.

## UI Changes

- after context-changing lifecycle events, avatar contexts refresh.
- notifications deep-link into the authorized workspace.
- Profile reads shared achievements/economy/Fanta sources consistently.
- cross-role status is shown once in the owning page.

## Permissions

Each originating command checks its domain capability and resource scope. Downstream Economy/Notification writes execute as trusted service operations with actor/context correlation, not with broader user permissions.

## Implementation Tasks

1. Inventory integration events and owners for **enabled** domains only.
2. Define stable event/idempotency/reference contracts.
3. Implement application/membership and context refresh.
4. Integrate staff completion with configured Economy source (inactive until published).
5. Add optional Fanta reward executor, **disabled by default**, using EconomyOperation + finalized Fanta facts. Do not publish rules.
6. Implement sponsor publication to consumer Partner/SponsorLeague read model.
7. Skip accreditation/documents.
8. Normalize Notification/RewardEvent/deep-link handling (Capacitor `/live/[matchId]` remains).
9. Add reconciliation queries and end-to-end integration tests.
10. Update CURRENT-STATE/DECISIONS.

## Acceptance Criteria

- each lifecycle produces one consistent result under retries.
- no client orchestrates an atomic multi-domain mutation.
- context list updates after grant/revoke/membership change.
- disabled Economy source produces no ledger/event.
- notifications route to an authorized destination or safe fallback.
- profile and rankings use shared source data.
- every cross-domain operation is traceable by correlation/reference.

## Test Requirements

- end-to-end happy and failure paths for every enabled integration;
- duplicate delivery/command and transaction rollback;
- permission revoked between notification and deep-link open;
- feature succeeds when optional notification channel fails;
- Economy configuration changed after historical operation;
- reconciliation of source event, ledger, balances, feedback, audit.

## Verification

Run full quality commands and a scenario matrix covering USER→PLAYER, STAFF completion, sponsor publication, and optional Fanta reward. Inspect records and UI from each affected role.

## Definition of Done

Global DoD plus reconciliation shows no orphan operations, duplicated rewards, stale contexts, or unauthorized deep links.

## Risks

- distributed side effects without an outbox.
- circular feature imports.
- duplicate presentation and durable events.
- role grant committed while membership fails.
- downstream failure rolling back an otherwise valid domain command unnecessarily.
