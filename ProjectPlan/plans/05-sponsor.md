# Execution Plan 05 — Sponsor Workspace

> **Perimetro Coppa (ADR-050 / issue #50), dicembre 2026.** Questo file resta lo scope storico del workspace SPONSOR. Per la Coppa Leonessa il prodotto è **presenza**, non un CRM: PR A in-app + admin (`SponsorPlacement`, solo ADMIN pubblica, solo nome con conferma); PR B card/OG; premi LP, misure e ruolo SPONSOR **non** sono in questo blocco (3b, solo se un partner nominato li chiede). Non usare i task sotto (ruolo SPONSOR, report, `Reward.partnerId`) come backlog di #50.

## Context

`Partner`, SponsorLeague, membership, user ranking, and an ADMIN leagues/partner Control Center exist. The consumer Partner page is an empty placeholder. There is no SPONSOR role, partner-scoped user access, offer/content lifecycle, or sponsor reporting boundary.

## Goal

Enable authorized partner operators to manage only their organization’s initiatives and view privacy-safe aggregate reporting, reusing Partner, SponsorLeague, Reward, and content systems.

## Dependencies

- Plan 01 complete (permission model + Partner-scoped assignment). Does **not** require Plan 06.
- Partner records normalized.
- Product has at least one approved sponsor workflow; otherwise ship access foundation and draft SponsorLeague states only.

## Hard gates

- No second organization table and no second reward catalog.
- No Content CMS / `NewsArticle` editorial workflow in this plan.
- Contenuti = Partner profile fields + existing SponsorLeague image/copy only.
- Reports are aggregates with privacy thresholds; no per-user ledger lines.
- League ranking stays `LP_EARNED_DURING_LEAGUE` (LP ledger projection), not Fanta Points or XP.

## Current State

- ADMIN can create/update Partners and SponsorLeagues.
- Users can join published sponsor leagues subject to conditions.
- League scoring currently supports LP earned during the league.
- No Partner-user relation or SPONSOR role.
- No active consumer offers/coupons; page explicitly says none are available.

## Scope

- add SPONSOR role and Partner-scoped assignment.
- Sponsor Dashboard, Initiatives (SponsorLeague), Partner profile content, Reports.
- scoped draft/submit of SponsorLeagues; publication remains Operations/ADMIN unless product grants otherwise.
- aggregate metrics and audit.
- consumer `/altro/partner` reads published Partner + SponsorLeague data only (today it is an empty placeholder).

## Out of Scope

- billing/contracts/CRM;
- arbitrary access to user profiles or ledger lines;
- second reward catalog;
- unapproved coupon mechanics;
- invented sponsor offers, campaign KPIs, or NewsArticle CMS;
- enabling unpublished `FANTA_POINTS` / `MISSION_POINTS` / `EVENT_POINTS` league rules.

## Architecture

Partner is the tenant-like scope, not a database tenant. All sponsor queries include Partner scope from the authorization principal. Shared platform data remains in one database and is protected by policy, not client filters.

Sponsor initiatives reference existing SponsorLeague, Reward, and Content aggregates when their lifecycle fits. Add a new model only for a distinct lifecycle.

## Database Changes

- add `SPONSOR` enum and Partner scope relation on UserRole.
- optional Partner ownership/reference on Reward and future content.
- add publication status/reviewer metadata only where missing.
- add indexes for Partner/status/date.
- no duplicate Sponsor organization or user table.

## API Changes

- sponsor workspace summary;
- partner-scoped initiative CRUD;
- draft submit/publish-status commands;
- aggregate reports with minimum privacy thresholds where required;
- published consumer partner/benefit endpoints.

## UI Changes

- `/sponsor` routes and context navigation.
- data-dense but brand-compatible initiative editing.
- clear Draft/Submitted/Published/Archived states.
- consumer Partner page displays only published real content and useful empty states.

## Permissions

- `partner.self.read`, `partner.self.update`
- `sponsor.initiative.manage`
- `sponsor.report.aggregate.read`
- `content.draft.manage`
- Operations-only `content.publish`/global Partner management.

## Implementation Tasks

1. Add SPONSOR migration, permission seed, Partner-scoped assignment.
2. Define initiative ownership/publication state machine.
3. Refactor existing admin league services to accept scoped principals.
4. Add privacy-safe report queries.
5. Build Sponsor workspace.
6. Connect published content to consumer Partner page.
7. Add authorization, publication, privacy, and mobile tests.
8. Update CURRENT-STATE and decisions.

## Acceptance Criteria

- Sponsor can access only assigned Partner.
- Sponsor cannot self-publish where approval is required.
- Existing ADMIN leagues workflow remains functional.
- Consumer data is real and only published.
- Reports expose aggregates, not individual Economy/profile records.
- Rewards remain in the shared Reward catalog.

## Test Requirements

- wrong Partner id and direct API tampering;
- two sponsor assignments/scopes;
- draft/publication transitions and concurrent edits;
- archived/deleted Partner;
- report privacy threshold/empty data;
- consumer visibility before/after publication;
- existing league enrollment/scoring regression.

## Verification

Seed two Partners with separate sponsor users and attempt cross-Partner reads/writes. Run full quality commands and inspect audit/publication records.

## Definition of Done

Global DoD plus no sponsor query trusts client Partner id, no PII appears in reports, and consumer output contains no mock offer.

## Risks

- accidental tenant-style data leak.
- conflating Partner, Sponsor role, Reward, and SponsorLeague.
- undefined contractual publication rights.
- low-count analytics identifying individuals.
- adding coupon complexity before product rules exist.
