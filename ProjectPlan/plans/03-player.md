# Execution Plan 03 — Player Experience

## Context

Player data already exists through TeamMember and Fanta player profiles. Users can view team pages and public sporting/Fanta statistics, but there is no private Player workspace or scoped player context.

## Goal

Create a focused player workspace that reuses Team, Match, TeamMember, and Fanta projections without duplicating the Player model or changing Fanta rules.

## Dependencies

- Plan 01 complete.
- Plan 02 application approval complete **or** equivalent seeded PLAYER + `TeamMember(role=PLAYER, leftAt=null)` consistency.
- Official Team/Match data available.
- ADR-041: do not use `src/app/player/` for this workspace.

## Hard gates

- No Player table.
- Public `/player/[teamMemberId]` stays unauthenticated and outside this layout.
- Do not edit official results or Fanta scoring.
- Workspace bar replaces consumer bottom nav.
- Player-editable fields remain unimplemented until product lists them.

## Current State

- `PLAYER` role and TeamMember PLAYER both exist but consistency is not enforced.
- `/player/[playerId]` uses TeamMember id and can be viewed without authentication.
- Team page shows roster, staff, rankings, and matches.
- Fanta player stats/values are implemented.
- No private availability, team communication, document, or player settings workflow.

## Scope

- context eligibility from active TeamMember.
- Player Overview, Team, Matches, and profile links.
- private read models for own team/player data.
- limited player-editable fields only after explicit field policy.
- role/membership consistency diagnostics.
- responsive navigation and states.

## Out of Scope

- new sporting stats source;
- official roster/result edits;
- coach/representative tools;
- Fanta scoring/market changes;
- invented player availability or medical/document workflows.

## Architecture

The workspace principal references a scoped PLAYER UserRole and TeamMember. Services derive Team/Competition from TeamMember and authorize every resource. Public profile service remains separate and privacy-filtered.

## Database Changes

- No Player table.
- Use Plan 01 `UserRole.teamMemberId`.
- Add player-specific fields only when the UI/workflow has an approved owner and privacy classification.
- Add consistency/backfill report for role without membership and membership without role.

## API Changes

- current Player workspace summary;
- team calendar/result read model;
- self sporting profile update only for approved fields;
- context diagnostics are admin-only.
- Reuse existing public player and team services where their projections fit.

## UI Changes

- `/player-workspace` routes under a **new** tree such as `src/app/(authenticated)/player-workspace/`. Never add `src/app/player/layout.tsx`.
- Overview answers: next commitment, current team/player state, action now.
- Team reuses team data and links to full team page (`/team/[teamId]`).
- Matches owns calendar/history; do not repeat it on every page.
- Profile links to existing `/player/[teamMemberId]` and optional private edit flow.

## Permissions

- `player.self.read`, `player.self.update`
- `team.scoped.read`
- `match.public.read`
- `document.self.read` only when documents exist.

## Implementation Tasks

1. Reconcile/validate PLAYER role and TeamMember invariants.
2. Define public vs team-private vs self-private player fields.
3. Build scoped player read service from existing aggregates.
4. Add routes and workspace navigation.
5. Reuse Team and Fanta profile components/read models where appropriate.
6. Add precise empty states for missing schedule/stats rather than mock values.
7. Add privacy, scope, mobile, and regression tests.
8. Update CURRENT-STATE.

## Acceptance Criteria

- Eligible player enters workspace without another login.
- A user cannot select or query another player's private context.
- Public player route remains operational.
- Official and Fanta stats have clear labels and original sources.
- No LP label is used for Fanta Budget/value after the semantic migration.
- Missing data is omitted/explained, never fabricated.
- Page purpose and navigation meet mobile constraints.

## Test Requirements

- active/left TeamMember;
- PLAYER role mismatch;
- two team memberships/season scopes;
- another player's URL/API;
- public privacy projection;
- no Fanta team for viewer;
- mobile, accessibility, empty/error/loading states.

## Verification

Run full quality commands, then test one player, one non-player, and one former player across context switching, deep links, team page, and Fanta player profile.

## Definition of Done

Global DoD plus role/membership reconciliation passes and no player data is copied into a parallel model.

## Risks

- PLAYER role drift from TeamMember.
- Public exposure of private fields.
- Confusing real sporting points with Fanta Points.
- Duplicated team/calendar UI.
- Multi-season membership ambiguity.
