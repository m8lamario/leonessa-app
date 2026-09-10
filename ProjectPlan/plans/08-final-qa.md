# Execution Plan 08 — Security, QA, UX, Release

## Context

Current CI runs lint, typecheck, Prisma validation, and build but omits tests. Tests are mostly pure unit tests; there is no documented PostgreSQL integration/E2E/mobile release suite. Current build passes with Edge Runtime warnings caused by Node crypto import traces.

## Goal

Prove the multi-role platform is secure, coherent, accessible, operable, and deployable; close release blockers without adding product scope.

## Dependencies

- All **intended release** plans complete; do not treat Plan 07 accreditation stubs as required.
- CURRENT-STATE has no hidden “complete by code existence” entries.
- Plan 01C isolation and snapshot scoring must already be COMPLETE; this plan **verifies**, it does not re-implement them.
- ADR-P06: adding Playwright is an explicit dependency change, not a silent `package.json` add.

## Hard gates

- CI must run `npm test`.
- No waiver of Edge `node:crypto` warnings without a written DECISIONS note.
- Gate `/cup/dev`, `sentry-example-page`, and `/api/dev/*` in production.

## Current State

- Vitest Node suite exists.
- Sentry/Pino are configured.
- CI lacks `npm test`.
- API error envelopes and request ids are inconsistent.
- in-process instrumentation intervals are deployment-sensitive.
- no rate-limit framework is visible beyond local email resend controls.
- no E2E/a11y/mobile matrix is established.
- build warnings trace Node crypto through Edge instrumentation.
- technical example routes are publicly routable.
- Sandbox query-level isolation is not yet proven.
- seed/runtime Leonessa Cup slug assumptions differ in some paths.

## Scope

- threat model and authorization matrix audit.
- API/input/error/idempotency/concurrency review.
- migration/backup/restore/reconciliation checks.
- unit, PostgreSQL integration, E2E, mobile, accessibility, and visual UX coverage.
- performance and query-bound review.
- logging/audit/monitoring and deployment runbook.
- resolve build warnings and scheduler architecture.
- verify/remove production technical example routes and environment contract.
- verify Sandbox isolation with production sentinel data.

## Out of Scope

- new product features.
- cosmetic redesign unrelated to acceptance failures.
- infrastructure migration without evidence.

## Architecture

Quality gates are automated in CI where deterministic. Production jobs use platform scheduling and database idempotency/locking rather than process-local intervals. Observability uses Pino/Sentry and central AuditLog without secrets/PII leakage.

## Database Changes

Only corrective indexes/constraints/audit fields supported by query plans or security invariants. Every change follows expand/migrate/contract and restore testing.

## API Changes

- consistent `{ code, message, requestId }`.
- origin/CSRF defenses for cookie-authenticated mutations.
- bounded payloads, pagination, rate limits for auth/search/public commands.
- standardized idempotency and serialization retry.
- signed internal scheduled endpoints or direct platform job entry.

## UI Changes

Only defects from mobile, accessibility, error-state, context-switch, and cross-role UX review. Verify one page/one purpose, no mock data, no Economy/Fanta label confusion.

## Permissions

Run the complete role/capability/scope matrix, including direct API attempts and revoked contexts. High-risk operations require audit and appropriate confirmation/step-up behavior.

## Implementation Tasks

1. Produce threat model/data classification and test matrix.
2. Add CI test step and PostgreSQL integration environment.
3. Add focused E2E coverage for auth/context and critical commands.
4. Audit all mutations for auth, scope, validation, idempotency, concurrency, and audit.
5. Resolve Edge runtime imports and separate Node-only module boundaries.
6. Replace in-process production schedulers with deployment-managed jobs and locks.
7. Run accessibility/mobile/Capacitor/deep-link/push checks.
8. Profile slow/unbounded Control Center and public queries.
9. Validate migrations, backups, restore, rollback, and ledger/Fanta reconciliation.
10. Gate/remove technical example routes (`/cup/dev`, `sentry-example-page`, `/api/dev/*`) and confirm seed/runtime competition identifiers stay reconciled from Phase 0.
11. Re-run Plan 01C sentinel tests (Sandbox isolation, delayed scoring from kickoff snapshot). Fail the release if they were skipped or regressed; do not re-implement Fanta here.
12. Update docs and release checklist; downgrade any failed COMPLETE item.

## Acceptance Criteria

- CI includes test, typecheck, lint, Prisma validate, build.
- no build/runtime compatibility warning is accepted without explicit waiver.
- authorization matrix and critical concurrency tests pass.
- XP/LP ledger and Fanta projections reconcile.
- delayed Fanta scoring uses the kickoff snapshot, not a later roster.
- Sandbox commands cannot alter production sentinel records.
- no critical/high security finding remains.
- primary journeys pass at target mobile widths and Capacitor.
- accessibility basics and reduced motion pass.
- rollback/restore procedure is demonstrated.
- CURRENT-STATE and DECISIONS match deployed behavior.

## Test Requirements

- Auth.js credentials/OAuth callback/onboarding/recovery.
- every role/context and cross-scope denial.
- Economy award/debit/redemption/adjustment concurrency.
- Fanta market/scoring/recalculation.
- immutable lineup/participation facts and official correction replay.
- Sandbox global-query isolation.
- staff QR and accreditation replay.
- sponsor data isolation.
- notifications/deep links/push failure.
- migration from a sanitized pre-foundation snapshot.
- Lighthouse/performance budgets on primary consumer routes.

## Verification

Run all scripts on CI-equivalent Node/PostgreSQL, staging smoke tests, Android/iOS Capacitor sync/build, browser E2E, Sentry test event, scheduled job replay, database restore, and manual final UX review.

## Definition of Done

Global DoD plus release checklist approval, zero unresolved critical/high findings, clean build, complete operational runbook, and verified rollback.

## Risks

- tests that mock Prisma missing real isolation/race failures.
- serverless scheduler duplication or missed work.
- secrets/PII in logs/audit metadata.
- E2E flakiness hiding regressions.
- late mobile keyboard/safe-area issues.
- documentation status drifting from release reality.
