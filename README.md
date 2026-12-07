# Leonessa Platform

Foundation for the Leonessa Cup platform. The `ProjectPlan` directory is the
product source of truth; this repository contains infrastructure only.

## Stack

- Next.js 16 App Router, React 19 and TypeScript
- CSS Modules-ready styling and Framer Motion
- Next.js Route Handlers as the API boundary
- Prisma 6 and PostgreSQL
- Auth.js (`next-auth`) with Prisma Adapter and JWT sessions
- Capacitor 7 for Android and iOS
- Firebase Cloud Messaging through the Capacitor push plugin
- Vercel deployment with a managed PostgreSQL database

## Structure

```text
src/
├── app/                  # Next.js routes, layouts and Route Handlers
│   └── api/auth/         # Auth.js infrastructure route only
├── actions/              # Server Actions, introduced per feature
├── features/             # Vertical slices: auth, profile, schools, teams,
│   │                     # competitions, matches, staff, community, rewards,
│   └── notifications/    # and notifications
├── hooks/                # Shared React hooks
├── lib/                  # Infrastructure adapters and cross-cutting services
├── providers/            # React context providers
├── services/             # External service boundaries
├── store/                # Small client-only Zustand state
├── styles/               # Shared style entry points
├── types/                # Shared API and domain contracts
└── utils/                # Pure, framework-independent helpers
prisma/
└── schema.prisma         # Complete MVP domain schema and Auth.js persistence
android/                  # Generated Capacitor Android project
ios/                      # Generated Capacitor iOS project
```

Each feature owns its UI, application use cases, validation and data access.
Cross-feature imports must use public feature exports; infrastructure code must
not import UI code.

## Conventions

- TypeScript files and folders use `kebab-case`; React components use
  `PascalCase`; hooks use `useX`; types use `PascalCase`.
- Use named exports, explicit return types for public functions, and `@/*`
  imports for `src/*`.
- Keep server-only modules under `src/lib/server` or feature server modules;
  never expose secrets through `NEXT_PUBLIC_*`.
- Validate external input at the server boundary with Zod.
- Use UTC `Date` values and UUID primary keys in Prisma.
- Keep domain status and role values as Prisma enums once their feature schema
  is introduced.

## Architectural strategies

- **State:** server state belongs to TanStack Query; transient client state
  belongs to Zustand. URL state stays in route/search parameters.
- **Errors:** throw typed `AppError` instances in application code; Route
  Handlers will later translate them to stable `{ code, message, requestId }`
  responses. Never hide failures with fallback success responses.
- **Logging:** use the structured Pino logger. Never log credentials, cookies,
  authorization headers or tokens. Audit role changes, check-ins, result
  changes and other sensitive operations.
- **Security:** authentication is not authorization. Every protected use case
  must verify the session, role and resource scope on the server. Rate limiting
  is required for authentication, registration and public API surfaces.
- **Authentication:** Google OAuth and email/password credentials use Auth.js.
  Passwords are stored only as bcrypt hashes, while the Prisma Adapter
  persists users and OAuth accounts. JWT callbacks carry a minimal session
  projection; role guards always re-check active roles in Prisma.
- **Onboarding:** registrations collect profile data, school and optional
  Instagram while every account receives the primary `USER` role. OAuth users
  complete the same profile data through a server-validated onboarding flow;
  additional roles remain supported through `UserRole` and future workflows.
- **API:** resource-oriented Route Handlers are the public contract for web and
  mobile. Server Actions are reserved for same-origin mutations that do not
  need to be consumed by Capacitor clients.
- **Mobile shell:** Capacitor loads the deployed Next.js origin through
  `CAPACITOR_SERVER_URL`; this avoids pretending a server-rendered,
  authenticated Next.js app is a static export.
- **Database:** Prisma migrations are the only schema change mechanism. The
  MVP schema uses UUID primary keys, camelCase Prisma fields, explicit
  foreign keys, UTC timestamps and Prisma enums for finite states. Critical
  aggregates expose `deletedAt`; immutable points, role assignments and audit
  records preserve operational history.
- **Database normalization:** Application roles and operational staff roles are
  finite enums, while `UserRole`, `TeamMember`, `ShiftAssignment`,
  `UserMission`, `UserBadge` and `EventAttendance` model contextual
  assignments. `CheckIn` references only `ShiftAssignment` to avoid duplicating
  `shiftId` and `userId`.
- **MVP coverage:** The schema includes Auth.js persistence, competitions,
  teams, matches and events, staff scheduling/check-in, missions, badges,
  LP/SP transactions, in-app notifications, FCM device tokens and news
  articles. PostgreSQL `CHECK` constraints for score, minute, reward and
  interval validation belong in the generated migration because Prisma schema
  does not express them portably.

## Environment and commands

Copy `.env.example` to `.env.local` and fill values before running the
application. Never commit environment files. On m8laserver, follow
«Sviluppo su m8laserver»: the dev database is Postgres on `127.0.0.1:5433`,
and `scripts/dev/up.sh` writes `.env.local` for you.

Local development does not need Resend, Firebase, Sentry, Cloudinary or
PostHog keys (see «Dev senza servizi esterni»). Native HTTPS deep links
additionally require `APPLE_TEAM_ID`, `ANDROID_APP_LINK_SHA256`, and the
production domain in `APP_LINK_HOST` for the Android/iOS native projects. The
generated association endpoints are `/.well-known/apple-app-site-association`
and `/.well-known/assetlinks.json`.

```bash
npm run dev
npm run lint
npm run typecheck
npm run prisma:validate
npm run prisma:seed
npm run build
```

`npm run prisma:seed` inserisce quattro scuole di prova tramite upsert
idempotenti. Richiede un `DATABASE_URL` configurato e il database già migrato.

## Sviluppo su m8laserver

Il server è Ubuntu 24.04 (Intel N100) e ospita anche Immich e Nextcloud.
Si lavora in `~/dev/leonessa-app` da Cursor via Remote-SSH.
Gli agenti seguono `AGENTS.md` (perimetro e divieti). Cursor gira anche in CLI
non interattiva sul server, non solo via Remote-SSH.
I container di questo progetto si chiamano `leonessa-dev-*`.
I comandi sotto usano solo `docker-compose.dev.yml` (progetto `leonessa-dev`).

Node è la 22, da nvm (`.nvmrc`). Gli script eseguono `nvm use` prima di ogni
comando. Il Node di sistema è la 18.

In sviluppo l'app non parte se `DATABASE_URL` non ha come host `localhost` o
`127.0.0.1`. Il database di produzione (Neon) non va configurato su questo server.
Nel database di sviluppo ci sono solo dati finti.

La password di Postgres sta in `.secrets/dev-db-password` (permessi `600`,
non versionato). `.env`, `.env.local` e gli altri `.env*` restano ignorati da
git. `.env.example` è l'unico file di ambiente nel repo e contiene solo valori
fittizi.

### Porte

In ascolto solo su `127.0.0.1`. Dal portatile si aprono con il port forwarding
di Remote-SSH (pannello Ports di Cursor), non dalla LAN.
`next dev` senza `--hostname` ascolta su `0.0.0.0`: sul server passa sempre
`--hostname 127.0.0.1`.

| Porta | Ruolo                | Comportamento                                                                                                                                                                    |
| ----- | -------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 3000  | sessione interattiva | Resta libera dopo `scripts/dev/up.sh`. È la porta di default di `npm run dev` quando lo avvii a mano nel terminale di Cursor: `npm run dev -- --hostname 127.0.0.1 --port 3000`. |
| 3100  | app di sviluppo      | `scripts/dev/up.sh` avvia `next dev` su `http://127.0.0.1:3100` e lo lascia in background. È l'istanza da aprire nel browser. Il log è `.secrets/dev-app.log`.                   |
| 5433  | Postgres             | Container `leonessa-dev-db`, utente `leonessa`, database `leonessa_dev`, volume nominato `leonessa-dev-pgdata`, limite RAM 1 GB, `restart: unless-stopped`.                      |

Dopo un riavvio del server Postgres torna su da solo (`unless-stopped`).
L'app sulla 3100 no: riesegui `scripts/dev/up.sh`. La 3000 resta libera finché
non avvii un `next dev` a mano.

### Comandi

Dalla root del repo, con Docker utilizzabile dall'utente (senza sudo):

```bash
bash scripts/dev/up.sh       # Postgres + app su 127.0.0.1:3100
bash scripts/dev/status.sh   # stato di container e porte, senza stampare segreti
bash scripts/dev/down.sh     # ferma l'app e il container di dev, tiene il volume
bash scripts/dev/reset.sh    # cancella solo leonessa-dev-pgdata e riparte da vuoto
```

Gli stessi ingressi sono `npm run dev:up`, `npm run dev:status`, `npm run dev:down`
e `npm run dev:reset`.

`up` crea la password se manca e aggiorna `.env.local` con una `DATABASE_URL`
su `127.0.0.1:5433`. Se `.env.local` punta già a un host diverso da `localhost`
o `127.0.0.1`, lo script si ferma e non modifica il file.
`reset` elimina solo il volume dichiarato in `docker-compose.dev.yml`.

Le migrazioni Prisma non fanno parte di questi script: il database appena
creato è vuoto.

`npm run db:verify` applica le migrazioni e i quattro seed su un database
usa-e-getta (`leonessa_verify_<timestamp>`). Serve `leonessa-dev-db` già
acceso e la password in `.secrets/dev-db-password` oppure in
`DEV_DB_PASSWORD_FILE`. A fine corsa il database viene eliminato.
`KEEP_VERIFY_DB=1` lo tiene (utile per ispezionarlo o per un `leonessa_test`
persistente); in quel caso va poi eliminato a mano con
`docker exec leonessa-dev-db psql -U leonessa -d postgres -c "DROP DATABASE leonessa_test WITH (FORCE)"`.

Per creare `leonessa_test` (sempre usa-e-getta, cancellato alla fine):

```bash
VERIFY_DB_NAME=leonessa_test npm run db:verify
```

`leonessa_dev` è rifiutato: lo script non lo tocca.

### Account di test

`npm run dev:seed` esegue in sequenza `prisma:seed`, `dev:accounts` e
`economy:seed`. Gli account sotto servono solo allo sviluppo locale: lo script
rifiuta `NODE_ENV`/`VERCEL_ENV` di produzione e qualsiasi `DATABASE_URL` che
non punti a `localhost` o `127.0.0.1` (anche se compare solo in `.env`).

La password è unica per tutti. Non è nel repo: sta in
`.secrets/dev-accounts-password` (creato allo script se manca) oppure in
`DEV_ACCOUNTS_PASSWORD`. Non stamparla e non committarla.

`dev-unverified` entra comunque: `authorize()` non legge `emailVerified`, e in
dashboard compare il banner di verifica.

| Email                          | Ruolo                            | Scope                        | Scopo                                      |
| ------------------------------ | -------------------------------- | ---------------------------- | ------------------------------------------ |
| `dev-user@leonessa.test`       | USER                             | —                            | Contesto unico «Utente»                    |
| `dev-player@leonessa.test`     | PLAYER                           | CASTELLI                     | Giocatore, Fanta e storico LP/XP           |
| `dev-staff@leonessa.test`      | STAFF                            | Leonessa Cup 2026            | Staff di competition                       |
| `dev-school-rep@leonessa.test` | SCHOOL_REP                       | CASTELLI                     | Rappresentante di scuola                   |
| `dev-organizer@leonessa.test`  | ORGANIZER                        | Leonessa Cup 2026            | Organizzatore                              |
| `dev-admin@leonessa.test`      | ADMIN                            | —                            | Amministratore                             |
| `dev-multi@leonessa.test`      | PLAYER (primary), STAFF          | COPERNICO; Leonessa Cup 2026 | Menu «Visualizza come» (due contesti)      |
| `dev-revoked@leonessa.test`    | USER attivo; SCHOOL_REP revocato | —                            | `GET /api/account/contexts` vede solo USER |
| `dev-unverified@leonessa.test` | USER                             | —                            | Login ok, banner di verifica email         |

### Dev senza servizi esterni

In `development` (e non in produzione / `VERCEL_ENV=production`) l'app parte
senza chiavi dei provider. Un valore fittizio non vuoto in `.env.local`
disattiva il fallback: lascia commentate le chiavi in `.env.example`.

| Servizio                          | Senza chiavi                                                                                                                                                        |
| --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Resend                            | Nessuna email in uscita. Il link di verifica o reset è in un log pino (`link`, non `token`). La registrazione risponde `verificationEmailSent: true`.               |
| FCM                               | Dry-run come oggi: notifica in-app sì, zero rete. Una riga `FCM disattivato in sviluppo` per processo.                                                              |
| ESL                               | Se `ESL_USE_FIXTURE=true` salta la rete; altrimenti, dopo un errore o timeout (5s), usa `src/features/cup/fixtures/esl-matches.dev.json` (due partite `SCHEDULED`). |
| Sentry                            | In sviluppo, senza DSN, niente init né richieste a `ingest.sentry.io`. Il reporting browser in produzione resta sul DSN già configurato.                            |
| Google OAuth, Cloudinary, PostHog | Non servono per avviare. Il bottone «Continua con Google» non funziona senza `AUTH_GOOGLE_*`.                                                                       |

I link di verifica e reset si leggono in `.secrets/dev-app.log` se usi
`scripts/dev/up.sh`, altrimenti nel terminale di `next dev`. Il log del link
parte solo con `NODE_ENV=development`.

Flag (ignorati in produzione): `DEV_LOG_EMAILS=true` (log del link anche con
Resend configurato), `FCM_DISABLED=true` (dry-run FCM in sviluppo),
`ESL_USE_FIXTURE=true` (niente fetch ESL).

Le due migrazioni `add_referral_program` (`20260825095057`, solo
`DROP DEFAULT` su `PushDevice`; `20260825120000`, crea `ReferralCode`)
funzionano. Non rinominarle: romperebbero `_prisma_migrations` su Neon/prod.

Gli slug `leonessa-cup` e `leonessa-cup-2026` restano come oggi; nessuna
decisione di prodotto.

Tempi misurati sull'N100 il 2026-12-07, Node 22 via nvm, con `time -p`
(stesso formato POSIX di `/usr/bin/time -p`; il binario GNU `time` non è
installato). Una misura. Misurato mentre l'app di dev gira.
`npm run build` è stato misurato dopo aver cancellato `.next`. Nel worktree
non c'è `.env.local`: il comando ha richiesto variabili d'ambiente fittizie
(`DATABASE_URL` su `127.0.0.1:5433` e `AUTH_SECRET`).

| Comando             | real (s) | user (s) | sys (s) |
| ------------------- | -------- | -------- | ------- |
| `npm ci`            | 20.56    | 26.21    | 8.37    |
| `npm run typecheck` | 16.87    | 27.85    | 0.89    |
| `npm run build`     | 48.23    | 114.36   | 5.63    |
| `npm test`          | 9.37     | 11.81    | 2.17    |

## Delivery

GitHub Actions runs lint, type checking, Prisma validation and the production
build on pushes and pull requests. Vercel deploys approved changes from
`main`; `develop` is the integration branch. Use short-lived branches named
`feature/<scope>`, `fix/<scope>`, or `chore/<scope>` and merge through pull
requests with CI passing.
