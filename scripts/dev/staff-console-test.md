# Test console staff (PR B / #46)

Ambiente: `scripts/dev/up.sh` (Postgres `127.0.0.1:5433`, app su 3100) oppure `npm run dev -- --hostname 127.0.0.1 --port 3000` con DB locale.

## Seed

Dopo `npm run prisma:seed` (include `prisma/dev-accounts.mjs`):

- Account `dev-staff` e `dev-multi` (STAFF su `leonessa-cup`).
- Partita `dev-staff-scheduled`: SCHEDULED a breve, `managedBy=ESL` finché non si prende in carico.
- Partita `dev-staff-live`: LIVE, già `managedBy=STAFF`.

Lo seed è idempotente (upsert sugli id fissi).

## Flusso mobile (390px)

1. Login `dev-staff` → workspace Staff → `/staff`.
2. «Prendi in carico» sulla scheduled: `managedBy=STAFF`, tabellino vuoto.
3. `/staff/match/[id]`: Avvia → LIVE.
4. Gol Casa / Ospiti: marcatore dalla rosa o «senza marcatore». Autogol opzionale.
5. Annulla evento: punteggio ricalcolato.
6. Fine partita: conferma con punteggio → FINISHED + `finishedAt`.
7. Riapri visibile solo per 5 minuti (countdown). Dopo: nascosto.
8. Doppio tap: bottone disabilitato in invio; retry usa lo stesso `clientMutationId` (niente gol duplicati).
9. Conflitto 409: banner «Stato aggiornato, ricarica» e snapshot riallineato.

## Rappresentante e giocatore

- `/representative` (`dev-school-rep`): aggiungi placeholder (nome, cognome, numero), collega a utente della scuola (crea TeamApplication PENDING), rimuovi (`leftAt`).
- `/player-workspace`: squadra, prossime partite, gol ufficiali, stato verifica.

## Offline

Coda in `localStorage` (`leonessa-official:*`). Al logout la coda viene svuotata (`signOut` in `src/features/auth/components`).

## API

POST same-origin, Zod, `clientMutationId`, `expectedVersion`:

- `/api/staff/matches`
- `/api/staff/matches/[matchId]`
- `/api/staff/matches/[matchId]/official`
- `/api/representative/roster`
- `/api/representative/roster/[memberId]`
