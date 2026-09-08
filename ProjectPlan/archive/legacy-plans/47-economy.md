# Piano — Economy, XP, LP & Reward System

## Obiettivo

Ristrutturare e completare l'economia della Leonessa App introducendo una separazione chiara tra:

- **XP** → esperienza cumulativa, livelli e progressione.
- **LP** → valuta spendibile per rewards e vantaggi.
- **Fanta Points** → punteggio competitivo della propria rosa.
- **Fanta Budget** → budget esclusivo per il mercato Fanta.

XP e LP sono collegati alle attività dell'utente: una stessa azione può assegnare XP, LP, entrambi oppure nessuno dei due.

Il sistema deve essere **centralizzato, configurabile dal Control Center e non dipendente da valori hardcoded nel codice**.

---

# FASE 0 — Audit obbligatorio

Prima di modificare il codice, analizzare l'intero sistema attuale.

Verificare:

- Prisma schema;
- modello utente;
- saldo LP attuale;
- `PointTransaction`;
- XP/progressione già esistente;
- livelli;
- badge;
- missioni;
- referral;
- pronostico della partita nella Home;
- Fanta;
- rewards;
- notifiche;
- Control Center;
- componenti top navigation;
- eventuali sistemi di achievement/eventi già esistenti.

Cercare esplicitamente tutte le occorrenze di:

```text
LP
XP
points
balance
PointTransaction
reward
level
badge
mission
referral
prediction
Fanta
```

Individuare soprattutto **ogni valore numerico hardcoded** relativo a ricompense, livelli o XP/LP.

### Regola

Non creare una seconda Economy parallela.

Se esiste già una funzionalità equivalente, estenderla e normalizzarla.

Prima di procedere, produrre internamente una mappa:

```text
FEATURE → CURRENT REWARD LOGIC → CURRENT STORAGE → TARGET ECONOMY SYSTEM
```

Poi procedere autonomamente con l'implementazione.

---

# FASE 1 — Definizione dei quattro valori

Formalizzare definitivamente:

### XP

Esperienza cumulativa.

Serve per:

- livello;
- progressione;
- badge;
- achievement futuri.

Gli XP **non vengono mai consumati**.

Se l'utente ha:

```text
8.420 XP
```

e spende:

```text
500 LP
```

rimane a:

```text
8.420 XP
```

---

### LP

Valuta spendibile.

Serve per:

- rewards;
- vantaggi;
- eventuali premi partner;
- altre funzionalità dell'ecosistema.

Il saldo LP può aumentare e diminuire.

Tutti i movimenti LP devono essere tracciati tramite il sistema transazionale esistente.

---

### Fanta Points

Rimangono esclusivamente il punteggio competitivo del Fanta.

Sono determinati dal funzionamento del Fanta e dalla performance della rosa.

**Non sono LP.**

Non implementare conversioni automatiche del tipo:

```text
1 Fanta Point = 1 LP
```

---

### Fanta Budget

Rimane esclusivamente il budget utilizzato per:

- mercato;
- acquisto giocatori;
- gestione della rosa.

Non deve essere collegato a XP o LP.

---

# FASE 2 — Economy Core

Creare o normalizzare un unico livello server-side:

```text
Economy
```

responsabile delle operazioni economiche.

Deve gestire almeno:

```text
awardXP()
awardLP()
spendLP()
getBalance()
getXP()
createTransaction()
```

I nomi possono essere adattati all'architettura esistente.

### Regola fondamentale

Nessuna feature deve fare direttamente:

```ts
user.lp += 20
```

o equivalente.

Deve passare dall'Economy.

---

# FASE 3 — Sistema delle Reward Sources

Creare una struttura configurabile che rappresenti **perché un utente riceve XP/LP**.

Esempi:

```text
MISSION_COMPLETED
REFERRAL_COMPLETED
PREDICTION_CORRECT
PREDICTION_WRONG
BADGE_UNLOCKED
ACHIEVEMENT_UNLOCKED
FANTA_REWARD
SPECIAL_EVENT
ADMIN_ADJUSTMENT
```

Non è necessario utilizzare esattamente questi codici: riutilizzare quelli già presenti quando esistono.

Ogni fonte deve poter definire:

```text
Nome
Codice
Descrizione
XP reward
LP reward
Attiva/disattiva
Limite per utente
Cooldown
Data inizio
Data fine
```

Dove una ricompensa può essere:

```text
XP: 50
LP: 20
```

oppure:

```text
XP: 50
LP: 0
```

oppure:

```text
XP: 0
LP: 100
```

---

# FASE 4 — Control Center → Economy

Creare una sezione dedicata:

```text
Control Center
└── Economy
    ├── Overview
    ├── Sources
    ├── Levels
    ├── Rewards
    ├── Fanta Rewards
    └── Transactions
```

La struttura può essere adattata alla navigazione attuale del Control Center.

---

## 4.1 Overview

Dashboard sintetica con:

- LP in circolazione;
- XP generati;
- LP spesi;
- rewards riscattate;
- utenti con attività recente;
- ultime transazioni.

Non costruire analytics inutilmente complesse in questa fase.

---

# FASE 5 — Gestione livelli

Pagina:

```text
Economy → Levels
```

Permettere di gestire ordinatamente tutti i livelli.

Ogni livello deve avere almeno:

```text
Level
XP required
Name
Badge opzionale
Active
```

Esempio:

```text
Livello 1    0 XP
Livello 2    100 XP
Livello 3    250 XP
Livello 4    500 XP
...
```

Da admin devo poter:

- creare;
- modificare;
- eliminare/disattivare;
- riordinare;
- modificare la soglia XP;
- modificare il nome;
- associare un badge.

### Importante

Le soglie **non devono essere hardcoded**.

Il calcolo:

```text
XP → livello
```

deve leggere la configurazione dal sistema.

Lo storico dell'utente non deve rompersi se le soglie vengono successivamente modificate.

---

# FASE 6 — Gestione fonti XP/LP

Pagina:

```text
Economy → Sources
```

Tabella amministrativa:

| Fonte | XP | LP | Stato |
|---|---:|---:|---|
| Missione completata | 50 | 20 | ON |
| Referral | 50 | 100 | ON |
| Pronostico corretto | 0 | 5 | ON |
| Pronostico errato | 0 | -5 | ON |

Da qui devo poter modificare i valori.

### Esempio

Cambio:

```text
Missione completata
50 XP / 20 LP
```

in:

```text
Missione completata
75 XP / 30 LP
```

senza modificare il codice.

---

# FASE 7 — Integrare le feature esistenti

Migrare le feature già presenti verso il sistema Economy.

### Missioni

Completamento missione:

```text
Mission
↓
Economy
↓
XP + LP configurati
↓
Reward Event
```

---

### Referral

Mantenere il comportamento referral già esistente.

La ricompensa deve essere presa dalla configurazione Economy, non da valori sparsi nel codice.

Mantenere:

- idempotenza;
- antifrode già presente;
- stati referral;
- transazioni.

---

### Pronostico Home

Questa è la feature:

> pronostico della partita → corretto/errato.

Non confonderla con il Fanta.

Il sistema deve permettere di configurare:

```text
PREDICTION_CORRECT
PREDICTION_WRONG
```

ad esempio:

```text
+5 LP
-5 LP
```

ma i valori devono essere amministrabili dal Control Center.

---

### Badge / Achievement

Quando un badge o achievement assegna XP/LP:

```text
Achievement
↓
Economy
↓
XP + LP
↓
Reward Event
```

Se attualmente non assegna ricompense, non inventare nuove regole: predisporre l'integrazione.

---

# FASE 8 — Fanta

**Non modificare il funzionamento del Fanta.**

Il Fanta continua ad avere:

```text
Fanta Budget
↓
Mercato
↓
Rosa
↓
Prestazioni
↓
Fanta Points
↓
Classifica
```

Non trasformare Fanta Points in LP.

### Fanta Rewards

Creare però una sezione:

```text
Economy → Fanta Rewards
```

che permetta in futuro di configurare ricompense basate sui risultati Fanta.

Esempio:

```text
1° posto giornata
+100 XP
+50 LP
```

oppure:

```text
Top 10
+50 XP
+20 LP
```

Queste regole devono essere **disattivate/non definite finché non vengono configurate dall'admin**.

Non inventare regole Fanta che non esistono attualmente.

---

# FASE 9 — Rewards Catalog

Separare completamente:

### Sources

> Come guadagno LP?

da:

### Rewards

> Come spendo LP?

Pagina:

```text
Economy → Rewards
```

Ogni reward deve supportare almeno:

```text
Nome
Descrizione
Categoria
Costo LP
Stock
Unlimited stock
Active
Start date
End date
Limite per utente
Condizioni
Immagine/media opzionale
Ordine
```

Categorie predisposte per:

- merchandising;
- partner;
- digitale;
- esperienze;
- eventi;
- altro.

Non serve implementare tutte le categorie con logiche differenti adesso.

---

# FASE 10 — Redemption

Quando l'utente acquista una reward:

```text
User
↓
Reward validation
↓
Balance validation
↓
Stock validation
↓
User limit validation
↓
Atomic transaction
├── Redemption
└── -LP transaction
```

Garantire:

- niente saldo negativo;
- niente doppio acquisto accidentale;
- gestione concorrenza;
- stock corretto;
- idempotenza;
- storico.

La UI non deve poter modificare direttamente il saldo.

---

# FASE 11 — Storico Economy

Pagina:

```text
Economy → Transactions
```

Mostrare almeno:

```text
User
Tipo
Motivo
XP
LP
Data
Reference
Status
```

Esempio:

```text
Mario
Missione completata
+50 XP
+20 LP
06/09/2026
```

Le transazioni passate devono essere **immutabili**.

Se modifichi una reward oggi:

```text
prima: +20 LP
dopo:  +30 LP
```

le vecchie transazioni rimangono `+20 LP`.

---

# FASE 12 — Admin adjustment

Permettere agli admin autorizzati di correggere manualmente XP/LP.

Esempio:

```text
Utente: Mario
Valore: +100 LP
Motivo: Premio evento
```

Creare una vera transazione:

```text
ADMIN_ADJUSTMENT
+100 LP
```

Mai modificare direttamente il saldo.

Salvare sempre:

- admin;
- valore;
- motivo;
- timestamp;
- riferimento.

---

# FASE 13 — Reward Event System

Creare un componente globale riutilizzabile.

Quando l'utente riceve una ricompensa:

```text
┌──────────────────────────────┐
│ +50 XP       +20 LP          │
│ Missione completata          │
└──────────────────────────────┘
```

Oppure:

```text
┌──────────────────────────────┐
│ LIVELLO 12 → 13              │
│ Nuovo livello raggiunto      │
└──────────────────────────────┘
```

Oppure:

```text
┌──────────────────────────────┐
│ NUOVO BADGE                  │
│ Veterano                     │
└──────────────────────────────┘
```

### Comportamento

- posizione superiore;
- animazione breve;
- Framer Motion;
- non invasivo;
- responsive;
- compatibile Capacitor;
- supporto reduced motion;
- nessun emoji;
- riutilizzabile globalmente.

Non creare un componente diverso per ogni feature.

---

# FASE 14 — Event Queue / Idempotenza

Il sistema di eventi deve evitare:

```text
stessa reward
↓
2 richieste
↓
2 popup
↓
2 ricompense
```

La reward deve avere una reference/idempotency key legata all'azione originale.

Questo vale soprattutto per:

- missioni;
- referral;
- pronostici;
- achievement;
- Fanta rewards;
- redemption.

---

# FASE 15 — Top Navigation

Rimuovere definitivamente la campanella dal top nav.

Nuova struttura:

### Desktop

```text
LOGO          XP 8.420     LP 2.450     AVATAR
```

### Mobile

Versione compatta:

```text
LOGO       8.4k XP   2.450 LP   AVATAR
```

Adattare dimensioni e spacing al design system attuale.

**Non creare una navbar enorme.**

LP deve essere sempre immediatamente riconoscibile.

XP deve essere visibile senza occupare troppo spazio.

---

# FASE 16 — Avatar / Account Menu

Nel menu avatar:

```text
Profilo
Notifiche
Candidature
Impostazioni
Logout
```

Le notifiche devono mostrare eventualmente:

```text
Notifiche  3
```

se ci sono notifiche non lette.

La campanella non deve più essere necessaria nella navbar.

---

# FASE 17 — Dashboard

Rimuovere la duplicazione del saldo LP dal Dashboard se già mostrato nel top nav.

Il Dashboard deve concentrarsi su:

- Fanta;
- pronostico;
- attività;
- amici;
- missioni;
- stato personale;
- contenuti rilevanti.

Gli eventi di ricompensa possono comparire globalmente in alto senza aggiungere ulteriori card permanenti.

---

# FASE 18 — Profilo

Il profilo diventa la vetrina personale.

Mostrare:

```text
Livello
XP
LP
Fanta rank
Badge
Statistiche
Attività
```

XP e LP devono essere mostrati chiaramente ma senza creare duplicazioni inutili.

---

# FASE 19 — Design / UX

Durante l'implementazione:

- mantenere CSS Modules;
- mantenere design system esistente;
- riutilizzare token;
- riutilizzare componenti;
- riutilizzare icone esistenti;
- niente emoji;
- niente nuove librerie senza necessità;
- mobile-first;
- evitare card gigantesche;
- evitare pagine eccessivamente lunghe;
- mantenere la densità visiva del Dashboard come riferimento.

Il Control Center deve essere **molto più orientato alla gestione dati** rispetto alla parte consumer dell'app.

---

# FASE 20 — Test

Aggiungere/verificare test per:

### XP

- assegnazione;
- cumulativo;
- level calculation;
- cambio soglie.

### LP

- earning;
- spending;
- saldo;
- saldo negativo;
- transazioni;
- idempotenza.

### Rewards

- reward attiva;
- reward disattiva;
- stock;
- stock illimitato;
- limite per utente;
- scadenza;
- acquisto concorrente.

### Feature

- mission;
- referral;
- prediction;
- achievement;
- Fanta reward.

### Event system

- evento corretto;
- nessun doppio evento;
- level-up;
- badge;
- XP + LP simultanei;
- solo XP;
- solo LP.

### Navigation

Verificare:

- campanella rimossa dal top nav;
- XP presente;
- LP presente;
- avatar menu;
- notifiche accessibili;
- responsive mobile.

---

# FASE 21 — Migration e compatibilità

Prima di applicare migration:

1. capire la struttura dati attuale;
2. preservare i dati esistenti;
3. creare eventuali migration Prisma;
4. fare eventuale backfill;
5. verificare che i vecchi utenti mantengano correttamente progressione e LP.

**Non azzerare XP/LP degli utenti esistenti.**

Se attualmente LP rappresenta anche la progressione, effettuare una migrazione coerente verso:

```text
XP = esperienza accumulata
LP = saldo spendibile
```

con una strategia esplicita e verificabile, non semplicemente copiando dati senza controlli.

---

# FASE 22 — Final Audit

Alla fine fare un controllo globale cercando:

```text
hardcoded LP
hardcoded XP
direct balance mutations
duplicate economy logic
duplicate reward logic
duplicate notifications
old notification bell
old LP displays
old XP calculations
```

Ogni reward deve avere una sorgente configurabile.

Ogni modifica di LP deve essere tracciabile.

Ogni modifica di XP deve essere tracciabile.

---

## Architettura finale

Il risultato deve essere concettualmente:

```text
                    LEONESSA ECONOMY
                           │
             ┌─────────────┴─────────────┐
             │                           │
          PROGRESSIONE                VALUTA
             │                           │
            XP                          LP
             │                           │
        ┌────┴────┐                ┌─────┴─────┐
        │         │                │           │
      Level     Badge           Rewards     History
                                  │
                               Redemption


                    FANTA
                      │
             ┌────────┴────────┐
             │                 │
       Fanta Budget       Fanta Points
             │                 │
          Mercato           Classifica
             │
            Rosa
```

e sopra tutto:

```text
Feature
   ↓
Economy Rule
   ↓
XP / LP Transaction
   ↓
Reward Event
   ↓
UI feedback
```

### Regola d'oro

**Tu devi poter cambiare l'economia dal Control Center senza dover aprire Cursor.**

Cambiare:

- quanto dà una missione;
- quanto dà un referral;
- quanto vale un pronostico;
- quanto XP serve per il livello 15;
- quanto costa una reward;
- quanti pezzi sono disponibili;
- attivare/disattivare una ricompensa;
- creare una nuova fonte di reward;
- creare una ricompensa Fanta;

deve essere un'operazione amministrativa, non una modifica del codice.

E allo stesso tempo il **Fanta rimane Fanta**: Budget e Fanta Points non vengono snaturati né trasformati in una seconda valuta.