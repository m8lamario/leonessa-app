# Architecture Decisions

Status: canonical decision register  
Change policy: an agent may not silently contradict an ACCEPTED decision. It must document the conflict, impact, migration, and proposed replacement before implementation.

| ID | Status | Decision |
|---|---|---|
| ADR-001 | ACCEPTED | One `User` account may own multiple simultaneous roles. |
| ADR-002 | ACCEPTED | Active role/workspace is an operating context, not another account or authentication session. |
| ADR-003 | ACCEPTED | Authorization is role → permission/capability → resource scope; direct role checks are migration-only. |
| ADR-004 | ACCEPTED | `STAFF_MANAGER` is a capability bundle on scoped STAFF, not a separate role. |
| ADR-005 | ACCEPTED | Product “Representative” maps to existing database role `SCHOOL_REP`. |
| ADR-006 | ACCEPTED | `TeamMemberRole` and `StaffRoleType` classify domain duties and never independently grant app permissions. |
| ADR-007 | ACCEPTED | Existing `UserRole` is extended as the assignment record; no parallel role assignment system is created. |
| ADR-008 | ACCEPTED | Workspace scopes use explicit foreign keys; an unvalidated polymorphic scope string is not used. |
| ADR-009 | ACCEPTED | XP is cumulative experience and is never spent; only audited corrections may reduce it. |
| ADR-010 | ACCEPTED | LP is spendable currency with immutable ledger history and a balance projection. |
| ADR-011 | ACCEPTED | Fanta Points and Fanta Budget remain isolated from XP/LP. |
| ADR-012 | ACCEPTED | Economy is the only service allowed to mutate XP/LP balances. |
| ADR-013 | ACCEPTED | Reward Sources (earning/effects) and catalog Rewards (LP spending) are separate concepts. |
| ADR-014 | ACCEPTED | Historical transactions/config snapshots are immutable; corrections are compensating operations. |
| ADR-015 | ACCEPTED | Levels derive from configurable XP thresholds; threshold changes do not rewrite XP/history. |
| ADR-016 | ACCEPTED | Fanta result → Economy reward is optional and disabled until explicitly configured. |
| ADR-017 | ACCEPTED | Existing Fanta scoring engine remains the game-rule source of truth across production and Sandbox. |
| ADR-018 | ACCEPTED | Player remains `User` + `TeamMember`; no duplicate Player account/entity is introduced. |
| ADR-019 | ACCEPTED | Partner remains the sponsor organization; SPONSOR is scoped user access to Partner. |
| ADR-020 | ACCEPTED | Durable Notification, delivery attempts, and ephemeral RewardEvent have distinct responsibilities. |
| ADR-021 | ACCEPTED | Profile, account/settings, notifications, and applications remain separate information spaces. |
| ADR-022 | ACCEPTED | Consumer top nav is Logo + XP + LP + Avatar; notifications are reachable from Avatar. |
| ADR-023 | ACCEPTED | Control Center has a dedicated permission-filtered shell, separate from consumer navigation. |
| ADR-024 | ACCEPTED | Next.js App Router, React, TypeScript, CSS Modules, Prisma/PostgreSQL, Auth.js, Framer Motion, Capacitor, and current libraries remain the platform stack. |
| ADR-025 | ACCEPTED | Route Handlers are the mobile/web API boundary; feature server services own transactions and invariants. |
| ADR-026 | ACCEPTED | Migrations use additive expand/migrate/contract steps and preserve current Fanta/Economy data. |
| ADR-027 | ACCEPTED | Accreditation entitlement, event attendance, and staff check-in remain separate domain records while sharing QR verification utilities. |
| ADR-028 | ACCEPTED | `AuditLog` becomes the single audit write surface; Sandbox audit duplication is retired through migration. |
| ADR-029 | ACCEPTED | Product configuration fallbacks are bootstrap/emergency defaults, not the steady-state Economy source of truth. |
| ADR-030 | ACCEPTED | Numbered pre-master ProjectPlan files are historical implementation context; this canonical set governs new work. |
| ADR-031 | ACCEPTED | Fanta scoring uses the immutable lineup, participation, and rule version valid at kickoff; the later editable roster is never a historical scoring input. |
| ADR-032 | ACCEPTED | Per-match Fanta score facts are versioned/immutable and aggregate totals are rebuildable projections. |
| ADR-033 | ACCEPTED | Corrected official results use an explicit revision/replay workflow; processed rankings, predictions, Fanta scores, and Economy effects are not silently overwritten. |
| ADR-034 | ACCEPTED | Sandbox isolation is enforced in every database query/write and tested against production fixtures; environment flags and roles alone are insufficient. |
| ADR-035 | ACCEPTED | Read operations do not grant achievements or perform other domain mutations; such effects run through explicit idempotent commands/jobs. |
| ADR-036 | ACCEPTED | A non-consumer workspace replaces consumer bottom navigation. Control Center uses a dedicated `/admin` shell with no consumer bottom nav. Consumer destinations remain reachable by switching back to USER, not by stacking two bottom bars. |
| ADR-037 | ACCEPTED | Plans 01, 01B, and 01C may be designed in parallel, but Prisma migrations land in strict sequence: Foundation schema first, then EconomyOperation, then Fanta snapshot/fact tables. One agent owns the migration order at a time. |
| ADR-038 | ACCEPTED | ORGANIZER default seed is operational, not administrative. It does not include `role.assignment.manage`, `permission.*.manage`, `system.settings.manage`, `economy.source.manage`, `economy.level.manage`, `economy.adjust`, or `economy.fanta-reward.manage` unless explicitly granted later. |
| ADR-039 | ACCEPTED | Switching among a user's own eligible assignments is an identity/context operation, not a permission gate. Do not use `workspace.switch` (or any equivalent) to allow or deny own-context switching. Impersonating another user is out of scope. |
| ADR-040 | ACCEPTED | `/u/[userId]` remains behind the authenticated shell until a separate product decision makes Leonessa profiles anonymously public. `/player/[teamMemberId]` is authenticated until `TeamMember.mediaConsentAt` exists (issue #43); card pubbliche restano scuola + maglia + iniziali. |
| ADR-041 | ACCEPTED | The Player workspace must not be mounted under `src/app/player/`. That tree is the public TeamMember profile. Private player routes use `/player-workspace`. |
| ADR-042 | ACCEPTED | `execution/AGENT-INSTRUCTIONS.md` is the canonical operating contract for coding agents. It does not replace architecture documents; it defines how to execute them. Status tokens remain the spaced CURRENT-STATE values. |
| ADR-043 | SUPERSEDED | Canonical Leonessa Cup slug is runtime `leonessa-cup`. Seed slug `leonessa-cup-2026` is an alias. Reads may dual-lookup both rows. Existing `UserRole` assignments remain global (`competitionId` null) until a later scoped backfill. Do not merge or delete either Competition row in Foundation. Superseded by ADR-044. |
| ADR-044 | ACCEPTED | D13: `leonessa-cup` and `leonessa-cup-2026` are distinct Competition editions. No read alias, merge, or global `UserRole.competitionId` backfill. Past-edition archive is backlog (#32). Edizione di aprile = `leonessa-cup` per tutto (decisione Mario 12/12/2026). |
| ADR-045 | ACCEPTED | Blocco 1 / #37: draw predictions settle `VOID` with `rewardAmount` 0 from now on (history not replayed). Daily challenge defaults: `daily.checkin` 5 LP, `daily.prediction` 10 XP, both `enabled: false`. |
| ADR-046 | ACCEPTED | Fan extra #43: settimana Rome, snapshot senza replay, fonte candidati intercambiabile (eventi o admin), finishedAt nel tick, sostegno separato, `/player` autenticata, card pubbliche solo iniziali. Sync rose ESL rimandato. Integrato 30/12/2026 (Blocco 5 PR A): visibilità LCS + TTL, card/OG col nome risolto a consenso fresco. |
| ADR-047 | ACCEPTED | Gol della settimana #43 PR2: upload Cloudinary firmato dal browser, type=upload (URL pubbliche di natura). Niente OG/share. `GoalClipRound` indipendente da `FanWeek.status`. |
| ADR-048 | ACCEPTED | #46 PR A: school-rep richiede la verifica (niente `team.application.review`); organizer ha `role.assignment.scoped` (STAFF/SCHOOL_REP del proprio torneo); STAFF ha tabellino ufficiale; PLAYER solo da verifica. ORGANIZER senza `partner.manage` né `communication.global.publish` (risorse globali). ADR-038 resta. |
| ADR-049 | ACCEPTED | #46 PR B: console staff (`Match.managedBy`, `Match.version`, eventi void/source, finestra di grazia 5 min, riapertura FINISHED→LIVE). Punteggio derivato dagli eventi non annullati. Sync ESL non sovrascrive STAFF (updateMany condizionale). Kickoff push senza LIVE automatico per STAFF. |
| ADR-050 | ACCEPTED | #50: presenza sponsor in-app (PR A) e footer SHARE_CARD su card/OG match+MVP+week-player (PR B). Solo ADMIN pubblica (`partner.manage`). Niente dati giocatori nel DTO. Premi LP, misure impression/click e ruolo SPONSOR restano Blocco 3b. |

## Provisional decisions requiring validation during execution

| ID | Status | Decision/gate |
|---|---|---|
| ADR-P01 | PROVISIONAL | Application approval creates TeamMember and role context atomically; exact representative vs operations approval rights must be confirmed by permission seed review. |
| ADR-P02 | ACCEPTED | Active context preference is stored server-side per account (`ActiveContextPreference.userId` unique) and references `UserRole.id`. Device-specific persistence was not introduced; validation still re-reads assignments on every request. |
| ADR-P03 | PROVISIONAL | Economy uses an `EconomyOperation` envelope to group XP/LP lines; final schema follows migration spike and integration tests. |
| ADR-P04 | PROVISIONAL | Fanta legacy `budgetLp` is renamed semantically and physically without changing values; migration shape depends on production database compatibility. |
| ADR-P05 | PROVISIONAL | Scheduler work moves from in-process intervals to deployment-managed scheduled invocation with database idempotency/locking. |
| ADR-P06 | PROVISIONAL | Playwright is the preferred future E2E tool because no current E2E runner exists; dependency addition requires a focused execution-plan change. |
| ADR-P07 | PROVISIONAL | Private workspace URL prefixes remain `/player-workspace`, `/representative`, `/staff`, `/sponsor`; Control Center remains `/admin`. Change only with a NAVIGATION.md update. |

## Open product decisions

These do not block Foundation unless noted:

- whether Representatives can directly approve roster membership or only recommend it;
- which private player fields players may edit;
- sponsor initiative publication approval workflow and visible analytics;
- mission claim vs automatic completion rules;
- threshold-change notification policy for users whose calculated level changes;
- accreditation types, validity rules, transferability, and reward eligibility;
- production Fanta correction/reversal policy;
- notification preference taxonomy and mandatory operational messages;
- data retention/export requirements for minors and school stakeholders.

Agents must not invent these behaviors. They should implement safe inactive/draft states or raise an architectural conflict when the choice changes data or security semantics.

## Decision update format

For any update append:

```text
ID:
Date:
Status:
Context:
Decision:
Consequences:
Migration/rollback:
Supersedes:
Evidence:
```

ID: ADR-044
Date: 2026-12-08
Status: ACCEPTED
Context: Seed upserts both `leonessa-cup` and `leonessa-cup-2026` with the same season dates. Product reads used `leonessa-cup`; teams/rosters stay on `leonessa-cup-2026`. ADR-043 treated the seed slug as a dual-read alias. Mario resolved D13 on 8 Dec 2026: they are distinct editions.
Decision: Each slug resolves only to its own Competition row. No merge, no read alias, no global `UserRole.competitionId` backfill. Product reads keep `leonessa-cup` (runtime constant). Teams/rosters remain on `leonessa-cup-2026` for now. Archive of a past edition is backlog (issue “Archivio edizioni passate Leonessa Cup”, #32), not a new table in this work. OPEN: which slug is the past edition is not confirmed — ask Mario before changing role scope or moving data.
Consequences: Dashboards that filter `leonessa-cup` do not see the seeded roster on `leonessa-cup-2026`. Dev STAFF/ORGANIZER assignments stay on the seed row until a later, confirmed move. Dual-read helpers are removed.
Migration/rollback: Identifier helpers only; no Competition delete/merge. Restore ADR-043 dual-read comments if product reverses D13.
Supersedes: ADR-043
Evidence: `src/features/cup/lib/competition-identifiers.ts`, `prisma/seed.mjs`, issue #32

ID: ADR-043
Date: 2026-09-15
Status: SUPERSEDED
Context: Seed used `leonessa-cup-2026` while runtime ESL/Cup helpers use `leonessa-cup`. Foundation must not attach `UserRole.competitionId` until identifiers are reconciled.
Decision: Canonical slug is `leonessa-cup`. `leonessa-cup-2026` remains a dual-read alias. Existing role assignments stay global/null-scoped. Rows are not merged.
Consequences: Scoped ORGANIZER/STAFF assignments can later point at either id after an explicit backfill. Product reads should dual-lookup when resolving the Cup.
Migration/rollback: Additive seed upsert of the canonical slug; no row deletion.
Supersedes: none
Superseded-by: ADR-044
Evidence: `src/features/cup/lib/competition-identifiers.ts`, `prisma/seed.mjs`

ID: ADR-P02
Date: 2026-09-15
Status: ACCEPTED
Context: Foundation needed a persistence choice for active workspace without weakening server validation.
Decision: Per-account `ActiveContextPreference` unique on `userId`, referencing `UserRole.id`.
Consequences: Switching on one device updates the account preference for all devices. JWT is not the authority.
Migration/rollback: Drop `ActiveContextPreference` table; assignments and `isPrimary` remain.
Supersedes: provisional ADR-P02
Evidence: `prisma/schema.prisma` ActiveContextPreference, `POST /api/account/context`

ID: ADR-045
Date: 2026-12-09
Status: ACCEPTED
Context: Issue #37 Blocco 1. Draws were liquidated as SETTLED_WRONG and could debit 5 LP even though DRAW is not a choice. Daily challenges needed inactive defaults and amounts.
Decision: From now on a finished draw settles the prediction as VOID, rewardAmount 0, no LP movement. Already-settled rows are not replayed (ADR-033). New Economy keys `daily.checkin` (5 LP, sourceType DAILY_LOGIN) and `daily.prediction` (10 XP, sourceType MISSION) ship with enabled: false. Do not touch `dailyLogin` or `streak.*`.
Consequences: New draws neither pay nor penalize. Enabling the daily keys is a Control Center action. Daily awards are capped at 15 LP / 25 XP per Europe/Rome day.
Migration/rollback: Domain-only for VOID; additive DailyChallengeClaim + default configs. Revert getSettlementOutcome DRAW branch to SETTLED_WRONG if product reverses; do not rewrite history.
Supersedes: none
Evidence: issue #37 decisioni 1 e 5, `prediction-domain.ts`, `DEFAULT_REWARD_CONFIGS`

ID: ADR-046
Date: 2026-12-10
Status: ACCEPTED
Context: Issue #43 Fan extra. Mario ha rimandato il sync rose ESL (API ESL in cambiamento). In produzione i MatchEvent non hanno playerId. Servono sondaggi settimanali/MVP/sostegno senza toccare cup/sync. `/player` mostrava nome e foto in pubblico senza liberatoria.
Decision: Settimana Europe/Rome lunedì–lunedì; snapshot candidati congelati, niente replay se ESL corregge. Fonte candidati intercambiabile (`CandidateSource`): automatica da MatchEvent collegati, altrimenti admin (`content.publish`, non ORGANIZER). Se gli eventi non bastano (>=3 settimana, >=2 MVP) lo stato è AWAITING_ADMIN, non EMPTY; niente notifiche finché il voto non è OPEN. MVP: 15 minuti da finishedAt, oppure 15 minuti da quando l'admin apre. `Match.finishedAt` lo scrive il fan-tick (granularità ~2 min), non il sync ESL. Sostegno è `MatchSupportVote` separato da `MatchPrediction`, zero LP. Card/pagine pubbliche: scuola + numero + iniziali, mai cognome/foto. `/player/[id]` autenticata (ADR-040). `weekly.vote` 2 LP spento, tetto weekly 10. Import consenso `mediaConsentAt` futuro, non ora. Sync rose ESL rimandato alla nuova API.
Consequences: In produzione i sondaggi restano in attesa admin finché Mario non collega i giocatori ESL o non compila il pannello. Il futuro sync ESL implementa meglio EventCandidateSource senza cambiare voti/UI.
Migration/rollback: Additive `20261210210000_fan_extra` (FanWeek*, MatchMvp*, MatchSupportVote, Match.finishedAt, WEEKLY_FAN, source EVENTS|ADMIN, AWAITING_ADMIN). Rollback: drop tabelle/enum nuovi e colonna finishedAt.
Supersedes: none
Evidence: issue #43, `src/features/fan/**`, `src/app/admin/fan`, `scripts/dev-fan-extra-seed.mjs`

ID: ADR-047
Date: 2026-12-10
Status: ACCEPTED
Context: Issue #43 PR2 Gol della settimana. Vercel Functions limitano il body a ~4.5 MB: il file non può passare dal server. Cloudinary type=authenticated richiederebbe firme di delivery (SHA-1 8 caratteri URL-safe) facili da sbagliare senza un account di prova, e l'URL firmata finirebbe comunque nel `<video src>` del browser. Le URL `res.cloudinary.com` restano raggiungibili se trapelate.
Decision: Upload firmato SHA-1 (`node:crypto`, nessun SDK) diretto dal browser a `https://api.cloudinary.com/v1_1/<cloud>/video/upload`. La route di registrazione verifica `public_id`+`version`+`signature` con l'API secret e rifiuta URL arbitrari. Folder `leonessa/goals/<weekKey>`. Delivery `type=upload` (CDN pubblico). Clip e URL solo su pagine autenticate (`/altro/settimana`, `/admin/gol`); nessuna route pubblica, OG o share del video. Finestra di voto = stessa W+1 di FanWeek (`romeWeekBounds`); stato apri/chiudi e vincitore su `GoalClipRound` (non `FanWeek.status`), perché le clip esistono anche se la shortlist giocatori è EMPTY. Senza env Cloudinary: admin "Caricamento non configurato"; sezione fan nascosta. `FAN_GOALS_DEV_PREVIEW=1` vale solo fuori produzione. Voto clip: zero LP. Dopo la chiusura, destroy best-effort delle non vincenti.
Consequences: Chi possiede l'URL può vedere il video anche senza login. Mitigazione: niente superficie pubblica, cartella firmata, max 4×20s×20MB, attestazione liberatoria in approve, destroy dei perdenti. Type=authenticated resta un follow-up se Mario vuole token di delivery con scadenza.
Migration/rollback: Additive `20261210220000_goal_clips` (GoalClipRound, GoalClip, GoalClipVote). Rollback: drop tabelle/enum nuovi.
Supersedes: none
Evidence: issue #43 decisioni Mario 10/12/2026, `src/features/fan/lib/cloudinary-sign.ts`, `src/app/admin/gol`, `src/app/api/admin/goals/**`

ID: ADR-044
Date: 2026-12-12
Status: ACCEPTED
Context: Blocco 2 / #46. Seed e ruoli dev erano su `leonessa-cup-2026`; i producer leggono `leonessa-cup`.
Decision: Edizione di aprile = `leonessa-cup` per tutto (decisione Mario 12/12/2026). Seed squadre/rose e ruoli dev si allineano a quello slug. `leonessa-cup-2026` resta una riga distinta: niente merge, delete o alias.
Consequences: Dev STAFF/ORGANIZER/SCHOOL_REP/PLAYER puntano a `leonessa-cup`. Le squadre già su `leonessa-cup-2026` non si cancellano.
Migration/rollback: seed additivo; nessuna delete di Competition.
Supersedes: none (integra ADR-044)
Evidence: issue #46, `prisma/seed.mjs`, `prisma/dev-accounts.mjs`

ID: ADR-048
Date: 2026-12-12
Status: ACCEPTED
Context: Blocco 2 PR A. Gate aperto su chi approva la rosa (ADR-P01) e su chi assegna ruoli (ADR-038).
Decision: Il rappresentante di scuola richiede la verifica; approvano organizer o admin. `SCHOOL_REP` riceve `team.roster.manage`, non `team.application.review`. L'organizer riceve `role.assignment.scoped` (solo STAFF e SCHOOL_REP del proprio torneo); ADR-038 resta: niente `role.assignment.manage`. STAFF riceve `match.event.manage` e `match.official.update`. PLAYER nasce solo dalla verifica, non dalla UI ruoli. Scope globale su scritture elencate rifiutato se l'assegnazione non è ADMIN.
Consequences: `/admin/verifiche` è organizer/admin. La rosa (PR B) è dello school-rep. L'ultimo ADMIN attivo non si revoca.
Migration/rollback: catalogo additivo; `TeamApplication.reviewedById` additiva.
Supersedes: none (chiude il gate “whether Representatives can directly approve” per questo torneo)
Evidence: issue #46 decisioni Mario 12/12/2026, `permission-catalog.ts`, `role-assignment-service.ts`, `verification-service.ts`

ID: ADR-049
Date: 2026-12-12
Status: ACCEPTED
Context: Blocco 2 PR B. Console staff per tabellino ufficiale in parallelo a ESL. ADR-033 vieta overwrite silenzioso di ranking/pronostici/Fanta. Ranking-engine e kickoff-dispatcher sotto `src/features/cup/` non sono modificabili in questa PR.
Decision: `Match.managedBy` è proprietà esclusiva (ESL | STAFF). Presa in carico staff: tabellino staff vuoto, niente import eventi ESL; se la partita ha già eventi ESL solo ADMIN con avviso. Ogni mutazione è transazionale, idempotente su `clientMutationId` per match, con `expectedVersion` (409 CONFLICT). Il punteggio home/away è ricalcolato dagli eventi non annullati (fonte unica). Eventi STAFF usano `source=STAFF` e `teamSide`. Undo = `voidedAt`. Fine partita scrive `FINISHED` + `finishedAt`. Riapertura FINISHED→LIVE solo entro 5 minuti da `finishedAt` (un poll MVP già aperto diventa SKIPPED). Finestra di grazia 5 min: settle pronostici, push risultato, ranking (`processFinishedMatches` dal fan-tick, non dal sync) e Fanta considerano una partita STAFF solo con `finishedAt <= now-5min`. Sync ESL: `updateMany` con `where { id, managedBy: "ESL" }`; se count 0 non tocca status/punteggio/finishedAt/eventi. Kickoff STAFF: push sì, stato LIVE no (dispatcher in `src/features/notifications/`, fuori da cup/). Helper unico `officialMatchEventsWhere` per i lettori MatchEvent fuori da cup/. Placeholder rosa: `TeamMember.userId` nullable + firstName/lastName; il rappresentante crea TEAM application PENDING, non approva.
Consequences: ESL e staff non mischiano il tabellino. Ranking-engine resta invariato: il fan-tick tiene `rankingProcessed` sulle STAFF in finestra, chiama `processFinishedMatches`, poi rilascia. Il blocco usa `Match.rankingHeldAt` come token: si rilasciano solo le righe bloccate da quella esecuzione, e un blocco più vecchio di 10 minuti (funzione interrotta) viene rilasciato all'esecuzione successiva. Il poll MVP di una partita STAFF si apre solo dopo la finestra, così una riapertura non lo annulla. La console blocca il doppio tap in modo sincrono (ref + 1,5 s tra due gol) e tiene in coda solo gli errori di rete/5xx. Privacy #43: nomi completi solo autenticati; push/card con iniziali anche per placeholder.
Migration/rollback: migration additiva (`MatchManagedBy`, `Match.version`, campi MatchEvent, `OfficialMatchMutation`, `TeamMember.userId` nullable). Nessun backfill, nessun drop.
Supersedes: none (integra ADR-033 con finestra di grazia e proprietà managedBy; non introduce replay)
Evidence: issue #46, `src/features/matches/server/official-mutation-service.ts`, `src/features/cup/server/sync-service.ts` (due punti)

2026-12-12 (follow-up PR B): minuto gol da `liveSince` (createdAt dell'ultima mutazione START, altrimenti startAt; floor(elapsed)+1, 1..130); GOAL/OWN_GOAL senza default silenzioso a 0. POTW e freezeWeek filtrano con `staffSettledMatchWhere(now)`; se una STAFF è ancora in finestra il freeze si rimanda. Collegamento rosa per email esatta, stessa risposta 200 senza enumerazione, email mascherata, 20 tentativi/ora. Console: un solo banner di conflitto; countdown Riapri a 1s da finishedAt. Senza preferenza, primaria USER + PLAYER eleggibile → contesto PLAYER (`/player-workspace`).

2026-12-12 (follow-up PR B console): assist e cartellini sullo stesso percorso idempotente. `MatchEvent.parentEventId` additivo (FK ON DELETE SET NULL). GOAL opzionale `assistPlayerId` crea un evento `ASSIST` separato (`playerId` = assistente, `relatedPlayerId` = marcatore, `parentEventId` = gol) nella stessa transazione; i lettori (Fanta, POTW/MVP, statistiche giocatore) contano `type=ASSIST`, non `relatedPlayerId`. Assist solo su GOAL con marcatore, stessa squadra, diverso dal marcatore; vietato su autogol. VOID del gol annulla i figli; VOID diretto di un ASSIST figlio → 409. `YELLOW_CARD`/`RED_CARD` con giocatore e minuto obbligatori, non muovono il punteggio. Avviso admin di revisione esteso a cartellini (e agli assist via GOAL) se la partita è già ranked/settled. Snapshot console: `assistName` sul gol, righe ASSIST nascoste.

Nota #46 PR A: `partner.manage` e `communication.global.publish` sono risorse globali (Partner senza `competitionId`; kickoff per tutti i tornei). Esclusi dal seed ORGANIZER; restano ad ADMIN. I `RolePermission` in eccesso vengono cancellati da `seedPermissionCatalog` al primo `resolvePrincipal`. Il dispatch kickoff resta sul cron fan-tick.

ID: ADR-050
Date: 2026-12-15
Status: ACCEPTED
Context: Blocco 3 Sponsor / issue #50 PR A. Il piano 05 descriveva un workspace SPONSOR; il bisogno della Coppa è presenza (logo/nome) sulle superfici in-app. Parte 0 della revisione critica taglia matchId, SHARE_CARD, misure e premi da questa PR. App con minorenni: pubblicazione solo da Mario.
Decision: Presenza sponsor = model `SponsorPlacement` (FK Partner Restrict, Competition SetNull, niente matchId) e colonne nullable `Partner.logoPublicId`/`websiteUrl`. Superfici PR A: MATCH_LIVE, SCHOOL_RANKING, PARTNER_PAGE, MVP_AWARD, POTW_AWARD. SHARE_CARD arriva in PR B con ALTER TYPE additivo. Status proprio (`SponsorPlacementStatus`), non `SponsorLeagueStatus`. Solo ADMIN pubblica (`partner.manage`); ORGANIZER/STAFF/USER → 403. Bozza invisibile; pubblicato visibile se now ∈ [startsAt, endsAt] (null = aperto), partner active e non deleted; max 3 PUBLISHED sovrapposte per surface+competition. Pubblicazione col solo nome ammessa con `confirmNameOnly: true` se manca il logo o Cloudinary. DTO pubblico minimo, zero join a User/TeamMember/ledger. Logo via Cloudinary firmato (stesso helper dei gol, cartella `leonessa/sponsors/{partnerId}`). Niente ruolo SPONSOR, niente `Reward.partnerId`, niente impression/click, niente card/OG/push in PR A. Checklist categoria (niente alcol/scommesse/tabacco) è regola di pubblicazione admin, non codice.
Consequences: `/admin/leghe` tab Presenza; striscia su live e classifica scuole; `/altro/partner` legge placement PARTNER_PAGE; «Offerto da» su MVP/POTW autenticati. Merge applica la migrazione in produzione (additive). PR B (card/OG) parte da main dopo il merge.
Migration/rollback: Additive `20261215190000_sponsor_placement`. Nessun backfill, nessun drop. Rollback: ignorare le nuove colonne/tabelle; non droppare in produzione senza decisione.
Supersedes: none (chiude il gate di *publication* per la presenza Coppa come solo ADMIN; analytics e ruoli restano 3b)
Evidence: issue #50, `src/features/sponsors/**`, `prisma/migrations/20261215190000_sponsor_placement`

2026-12-17 (PR B): `SHARE_CARD` additivo (`ALTER TYPE`, `20261217180000_sponsor_share_card`). Footer logo su PNG autenticato e OG `/condividi/partita|mvp|settimana`; `/condividi/squadra` senza sponsor. Fetch logo allowlistato con timeout e fallback solo-nome; query sponsor in errore ⇒ card senza footer. Privacy ADR-046 invariata (iniziali/scuola/maglia; `shareCardContainsPlayerNames` ignora `sponsor.name`). Niente push, niente impression.

ID: ADR-046
Date: 2026-12-30
Status: ACCEPTED
Context: Blocco 5 PR A, decisioni Mario 30/12/2026. ADR-046 originale teneva card/OG/push alle sole iniziali. LegaCalcioStudenti risolve già `profileAllowed` / `displayLabel` / `fullName` dai consensi piattaforma-lcs.
Decision: Helper unico `resolvePlayerIdentity`. Superfici autenticate, Fantasy, voti e live: nome risolto da Lega se `profileAllowed` e conferma visibilità più fresca del TTL (`LCS_PERSONAL_DATA_TTL_SECONDS`, default 300s), altrimenti iniziali + numero + scuola. Staff live: `displayName` operativo dal canale staff. Card condivisibili e anteprime OG (`/api/share/card`, `/condividi`, testo e metadata): a `LCS_ROSTER_S2S_ENABLED` acceso, nome risolto (completo o "Nome C.") se consenso fresco; altrimenti iniziali, scuola e numero. `shareCardContainsPlayerNames` considera `displayLabel` solo a flag acceso. Se la card mostra il nome esteso si omette il footer sponsor. Push e foto sulle card restano come oggi. DTO sponsor invariati, zero dati giocatore. Nessun nome completo in log/Sentry. Revoca profilo (`player.visibility_updated` con `profileAllowed=false`) non è cancellazione: niente `erasedAt`, restano in rosa con iniziali+numero; `erasedAt` solo per `player.erased` o giocatore uscito dalla rosa (GET player 404). GET match/live 404 su eventi live: soft-delete locale se la partita esiste, altrimenti ignore esplicito (niente retry 5xx). ESL opzione B: `fan-tick` e `scoring-sync` saltano `syncLeonessaCup` a `LCS_SPORTS_SYNC_ENABLED`; se il flag viene rispento ma restano partite `managedBy=LCS`, ESL non riparte (niente doppioni). `/representative` sola lettura per add/remove a rose LCS attive.
Consequences: Flag spenti = comportamento 2026-12-17. Accensione rose/Fantasy in produzione resta gated dal testo legale su piattaforma-lcs (Fantasy, voti, immagini condivisibili).
Migration/rollback: Additive `20261230120000_lcs_sports_privacy`. Spegnere i flag; con partite LCS già importate non riattivare ESL sulla stessa coppa runtime.
Supersedes: none (integra ADR-046, ADR-049 per `managedBy=LCS`, ADR-050 per omissione footer su nome esteso)
Evidence: decisioni Mario 30/12/2026, `src/features/lcs/**`
