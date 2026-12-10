# Leonessa Cup

Official app for Leonessa Cup: dashboard, Fanta, ranking, XP/LP rewards, live matches, and account.

## Stack

- Next.js 16 (App Router), React 19, TypeScript
- Prisma and PostgreSQL
- Auth.js (`next-auth`)
- CSS Modules and Framer Motion
- Capacitor for the Android/iOS shell

## Setup

Node 26 is required (see `.nvmrc`).

```bash
nvm use
npm ci
npm run dev:up      # local Postgres and the app
npm run dev:seed    # fake schools, accounts, and economy
npm run dev         # interactive `next dev`
```

Copy `.env.example` only if you are not using `dev:up`; that script writes `.env.local`. Never commit environment files.
To seed development accounts on the Neon preview database, set `DEV_ACCOUNTS_ALLOWED_DB_HOST` to that hostname (it must end with `.neon.tech`).

## Commands

```bash
npm run lint
npm run typecheck
npm run test
npm run build
```

Production migrations run during the Vercel build only when `VERCEL_ENV=production`. If Production `DATABASE_URL` points at the Neon pooler, use a direct (non-pooler) URL for migrate — the Prisma schema has no `directUrl`.

## Git

Trunk-based development on `main`. Merging a pull request to `main` is the Vercel deploy. Feature branches follow `<fase>/<n>-<slug>` (for example `f1/31-fluidita-navigazione`).

Product and architecture live in `ProjectPlan/`. Agent operating rules live in `AGENTS.md`.
