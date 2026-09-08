# Navigation Architecture

Status: canonical

## 1. Current baseline

- The authenticated shell already renders `AppTopNav`, page content, and `BottomNavigation`.
- Top navigation already uses Logo, responsive XP, LP, and avatar menu.
- Notifications are already in the avatar menu with unread count.
- Bottom navigation is currently Home, Fanta, Ranking, LP.
- Profile, applications, and settings already have separate routes, although `/profile` is labeled inconsistently as both Account and profile.
- No active role/workspace switch exists.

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
3. Profilo pubblico (“Profilo”).
4. Notifiche with unread badge.
5. Candidature.
6. Impostazioni account.
7. Control Center, only if an authorized context exists.
8. Logout.

Remove the duplicate ambiguous “Account” destination. `/profile` becomes an account overview only if retained; preferred steady state is:

- `/u/[userId]` public Leonessa profile;
- `/profile/candidature` applications;
- `/profile/impostazioni` account/settings;
- optional `/profile` concise private identity overview, not a settings duplicate.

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

## 4. Workspace navigation

Navigation is returned by one server-owned configuration filtered by permissions. Do not scatter role checks across components.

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

| Item | Route concept | Purpose |
|---|---|---|
| Overview | `/player-workspace` | next match, status, actions |
| Squadra | `/player-workspace/team` | roster and team information |
| Partite | `/player-workspace/matches` | calendar and player results |
| Profilo | `/player/[teamMemberId]` | public sporting profile |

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

Use a dedicated sidebar on desktop and compact drawer on mobile:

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
- Ranking: relative competitive position.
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
- no unauthorized link flash from client-only checks.
