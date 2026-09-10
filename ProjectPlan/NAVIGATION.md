# Navigation Architecture

Status: canonical

## 1. Current baseline

- The authenticated shell already renders `AppTopNav`, page content, and `BottomNavigation`.
- Top navigation already uses Logo, responsive XP, LP, and avatar menu.
- Notifications are already in the avatar menu with unread count.
- Bottom navigation is Home, Fanta, Ranking, LP (`/altro`) and is hidden on `/fanta/team` and `/fanta/team/*`.
- `/u/[userId]` lives under `src/app/(authenticated)/u/` and calls `requireUserForPage`; it is not anonymously public.
- `/player/[playerId]` lives under `src/app/player/` and is viewable without authentication. OpenGraph copy currently labels fantasy value as “LP”.
- Bottom navigation is currently Home, Fanta, Ranking, LP (`/altro`). It is hidden on `/fanta/team` and `/fanta/team/*`.
- No active role/workspace switch exists.
- Current `ProfileDashboard` labels ADMIN as “Organizzatore”, colliding with ORGANIZER.

Preserve these working patterns and evolve configuration; do not build a parallel shell.

## 2. Global top navigation

Desktop:

```text
Logo                         XP 8,420   LP 2,450   Avatar
```

Compact mobile:

```text
Logo                         8.4k XP   2.4k LP   Avatar
```

Rules:

- fixed visual height based on existing safe-area tokens;
- no mandatory notification bell;
- XP is progression, LP is spendable balance;
- LP links to reward/wallet destination in Consumer context;
- values use abbreviated accessible labels on narrow screens;
- avatar target is at least 44×44 px;
- loading must avoid large layout shifts.

## 3. Avatar menu

Order:

1. Current identity/context summary.
2. “Visualizza come” when more than one eligible context exists.
3. Profilo (`/u/[userId]`; authenticated identity profile).
4. Notifiche with unread badge.
5. Candidature.
6. Impostazioni account.
7. Control Center, only if an authorized context exists.
8. Logout.

Remove the duplicate ambiguous “Account” destination. `/profile` becomes an account overview only if retained; preferred steady state is:

- `/u/[userId]` Leonessa identity profile (currently authenticated; ADR-040). Foundation remaps Dashboard “Profilo” and avatar “Profilo” to this route.
- `/profile/candidature` applications;
- `/profile/impostazioni` account/settings;
- `/profile` may remain as a concise **private account overview** (credentials/school summary) after the duplicate Account menu item is removed; it is not the public profile and not the Player workspace.

### Context switcher

Each option shows role label and scope:

```text
Visualizza come
● Utente
○ Giocatore · Castelli
○ Rappresentante · Castelli
○ Staff · Leonessa Cup 2026/27
```

Selecting an option calls the context API, announces the change, closes the menu, and navigates to the context home. Keyboard arrows, Escape, focus return, and screen-reader menu semantics are mandatory.

This switcher lists the current user's assignments only. It is not impersonation (ADR-039).

## 4. Workspace navigation

Navigation is returned by one server-owned configuration filtered by permissions. Do not scatter role checks across components.

**Replacement rule (ADR-036):** exactly one primary task bar is visible.

- Active USER → consumer bottom nav (Home / Fanta / Ranking / LP).
- Active PLAYER / REPRESENTATIVE / STAFF / SPONSOR → that workspace's task nav; consumer bottom nav is hidden.
- Active ORGANIZER / ADMIN → Control Center shell; no consumer bottom nav.
- Preserve the existing hide of bottom nav on `/fanta/team` (team builder) even in USER context.

Consumer destinations remain available by switching back to USER, or via explicit in-page links that then re-authorize. Do not add Fanta/Ranking/LP as extra tabs inside other workspaces.

### Consumer

Keep current bottom navigation:

| Item | Route | Purpose |
|---|---|---|
| Home | `/dashboard` | contextual actions and personal state |
| Fanta | `/fanta` | Fanta home |
| Ranking | `/ranking` | competitive rankings |
| LP | `/altro` | Economy/rewards/engagement hub |

Profile is intentionally in the avatar menu.

### Player

Private workspace. Do **not** add `src/app/player/layout.tsx` or any authenticated layout that would wrap the existing public profile.

| Item | Route | Purpose |
|---|---|---|
| Overview | `/player-workspace` | next match, status, actions |
| Squadra | `/player-workspace/team` | roster and team information |
| Partite | `/player-workspace/matches` | calendar and player results |
| Profilo | `/player/[teamMemberId]` | existing public sporting/Fanta profile |

### Representative

| Item | Route concept | Purpose |
|---|---|---|
| Dashboard | `/representative` | school participation overview |
| Squadra | `/representative/team` | team profile and roster |
| Candidature | `/representative/applications` | review queue |
| Comunicazioni | `/representative/communications` | school-scoped messages |

### Staff

| Item | Route concept | Purpose |
|---|---|---|
| Oggi | `/staff` | immediate duty and status |
| Turni | `/staff/shifts` | assigned schedule |
| Check-in | `/staff/check-in` | eligible attendance action |
| Comunicazioni | `/staff/communications` | operational messages |

Users with management capabilities see additional actions inside these destinations; they do not get a different STAFF_MANAGER shell.

### Sponsor

| Item | Route concept | Purpose |
|---|---|---|
| Dashboard | `/sponsor` | current initiatives and status |
| Attivazioni | `/sponsor/initiatives` | sponsor leagues/offers/rewards |
| Contenuti | `/sponsor/content` | partner-owned content |
| Report | `/sponsor/reports` | aggregate results |

### Operations/Control Center

Keep the `/admin` URL prefix. Use a dedicated sidebar on desktop and compact drawer on mobile. Do not put Control Center items in consumer or workspace bottom nav.

```text
Dashboard
People
  Users · Teams · Players · Representatives · Staff · Sponsors
Competition
  Competitions · Matches · Events
Engagement
  Fanta · Economy · Rewards · Missions · Leagues
Operations
  Accreditations · Notifications · Content
Governance
  Roles · Permissions · Audit Log · System · Settings
```

Only permitted sections render. Direct route access still performs server authorization.

## 5. Page-purpose contract

- Dashboard: what needs attention now.
- Profile: Leonessa identity and accomplishments.
- Settings: account, privacy, credentials, notification preferences.
- Notifications: durable event history.
- Applications: opportunities and status.
- Ranking: hub of distinct boards (school competition points, user XP, Fanta Points, SponsorLeague LP-in-window). Never mix the units in one table.
- LP hub: earning/spending destinations, not a second dashboard.
- Control Center pages: manage one resource class or workflow; overview pages link to detail.

Long forms use steps, sections, drawers, or detail routes. Repeated summary cards should link to the owning page instead of duplicating full data.

## 6. Deep links and context

Deep links must work regardless of active context:

1. Resolve authentication.
2. Check whether any assignment authorizes the target.
3. If the current context cannot access it but another can, offer/switch to the eligible context.
4. If none can, return a safe forbidden/not-found state.

Notification payloads use canonical web paths and existing Capacitor deep-link mapping. Never encode authorization in the link.

## 7. Responsive and Capacitor constraints

- Respect `safe-area-inset-top/bottom`.
- Last content must clear the bottom navigation.
- Hide bottom navigation while the software keyboard covers critical controls when appropriate.
- No hover-only actions.
- Preserve browser back/deep-link behavior.
- Use one scroll container.
- Context switching and account actions must remain reachable at 320 px width.
- Admin tables may horizontally scroll but their primary action and row identity stay visible.

## 8. Navigation acceptance tests

- single-role and multi-role menus;
- revoked context fallback;
- same role in two scopes;
- direct deep link from wrong active context;
- mobile 320/375/430 px and desktop;
- keyboard menu operation and focus restoration;
- unread notification count;
- long names/scope labels;
- offline/failed context-switch response;
- no unauthorized link flash from client-only checks;
- only one bottom/task bar visible per active workspace;
- `/player/[teamMemberId]` remains reachable without the Player workspace layout;
- `/u/[userId]` remains authenticated until ADR-040 changes.
