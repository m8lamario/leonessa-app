"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import {
  Button,
  EmptyState,
  Modal,
  PageContainer,
  PageHeader,
} from "@/shared/components";
import { clampGoalMinute, defaultGoalMinute } from "@/features/matches/lib/goal-minute";
import type { OfficialMatchSnapshot } from "@/features/matches/lib/official-types";
import {
  enqueueOfficialMutation,
  readOfficialQueue,
  shiftOfficialQueue,
  type QueuedOfficialMutation,
} from "@/features/matches/lib/official-queue";
import { matchEventLabel } from "@/features/matches/lib/event-labels";
import { reopenSecondsLeft } from "@/features/matches/lib/staff-grace";

import styles from "./staff-console.module.css";

const CONFLICT_MESSAGE =
  "Un altro staff ha aggiornato la partita. Stato ricaricato: ripeti l'azione se serve.";

export function StaffMatchConsole({ initial }: { initial: OfficialMatchSnapshot }) {
  const [match, setMatch] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [conflict, setConflict] = useState(false);
  const [finishOpen, setFinishOpen] = useState(false);
  const [homePlayer, setHomePlayer] = useState("");
  const [awayPlayer, setAwayPlayer] = useState("");
  const [ownGoal, setOwnGoal] = useState(false);
  const [minute, setMinute] = useState(() => defaultGoalMinute(initial.liveSince));
  const [minuteManual, setMinuteManual] = useState(false);
  const reopenLeft = useReopenCountdown(match);
  // Synchronous guard: React state updates too late to stop a double tap.
  const inFlight = useRef(false);
  const lastGoalAt = useRef(0);

  useEffect(() => {
    if (minuteManual) return;
    function tick() {
      setMinute(defaultGoalMinute(match.liveSince));
    }
    tick();
    const timer = window.setInterval(tick, 30_000);
    return () => window.clearInterval(timer);
  }, [match.liveSince, minuteManual]);

  const flushQueue = useCallback(async () => {
    const queued = readOfficialQueue(match.id);
    if (queued.length === 0 || inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    try {
      const outcome = await sendOne(match, queued[0]!, setMatch, setError, setConflict);
      // Keep only network / 5xx failures for retry; a definitive answer (ok, 409, 4xx) leaves the queue.
      if (outcome !== "retry") shiftOfficialQueue(match.id);
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }, [match]);

  useEffect(() => {
    function drain() {
      void flushQueue();
    }
    const timer = window.setInterval(() => {
      if (readOfficialQueue(match.id).length > 0) {
        drain();
        return;
      }
      void refresh();
    }, 15_000);
    window.addEventListener("online", drain);
    const kick = window.setTimeout(drain, 0);
    return () => {
      window.clearInterval(timer);
      window.clearTimeout(kick);
      window.removeEventListener("online", drain);
    };

    async function refresh() {
      const response = await fetch(`/api/staff/matches/${match.id}`);
      if (!response.ok) return;
      const data = (await response.json()) as { match: OfficialMatchSnapshot };
      setMatch(data.match);
    }
  }, [match.id, flushQueue]);

  async function run(kind: QueuedOfficialMutation["kind"], extra: Partial<QueuedOfficialMutation> = {}) {
    if (busy || inFlight.current) return;
    const isGoal = kind === "GOAL" || kind === "OWN_GOAL";
    // A second goal tap within 1.5s of the last accepted one is treated as a double tap.
    if (isGoal && Date.now() - lastGoalAt.current < 1500) return;
    inFlight.current = true;
    const item: QueuedOfficialMutation = {
      clientMutationId: crypto.randomUUID(),
      kind,
      expectedVersion: match.version,
      ...extra,
    };
    enqueueOfficialMutation(match.id, item);
    setBusy(true);
    setError(null);
    setConflict(false);
    try {
      const outcome = await sendOne(match, item, setMatch, setError, setConflict);
      if (outcome !== "retry") shiftOfficialQueue(match.id);
      if (isGoal && outcome === "ok") {
        lastGoalAt.current = Date.now();
        setMinuteManual(false);
        setMinute(defaultGoalMinute(match.liveSince));
      }
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  const staffOwned = match.managedBy === "STAFF";
  const live = match.status === "LIVE";
  const scheduled = match.status === "SCHEDULED";

  return (
    <PageContainer>
      <PageHeader
        title={`${match.homeTeam.name} – ${match.awayTeam.name}`}
        description={match.venue ?? "Sede da comunicare"}
      />
      {conflict ? (
        <p className={styles.banner}>{CONFLICT_MESSAGE}</p>
      ) : error ? (
        <p className={styles.banner}>{error}</p>
      ) : null}

      <div className={styles.score}>
        <strong>
          {match.homeScore}–{match.awayScore}
        </strong>
        <p>
          {match.status === "LIVE"
            ? "In corso"
            : match.status === "FINISHED"
              ? "Finita"
              : match.status === "SCHEDULED"
                ? "In programma"
                : match.status}
          {staffOwned ? " · staff" : " · ESL"}
        </p>
      </div>

      {!staffOwned ? (
        <div className={styles.section}>
          {match.takeoverRequiresAdmin ? (
            <p className={styles.warn}>
              Ci sono già eventi ESL. La presa in carico parte da tabellino staff vuoto e richiede un
              admin.
            </p>
          ) : null}
          <Button disabled={busy} onClick={() => void run("TAKEOVER")} type="button">
            Prendi in carico
          </Button>
        </div>
      ) : null}

      {staffOwned && scheduled ? (
        <div className={styles.section}>
          <Button disabled={busy} onClick={() => void run("START")} type="button">
            Avvia partita
          </Button>
        </div>
      ) : null}

      {staffOwned && live ? (
        <div className={styles.section}>
          <label className={styles.warn}>
            <input
              checked={ownGoal}
              onChange={(event) => setOwnGoal(event.target.checked)}
              type="checkbox"
            />{" "}
            Autogol
          </label>
          <GoalPicker
            label="Casa"
            players={match.homeRoster}
            value={homePlayer}
            onChange={setHomePlayer}
          />
          <GoalPicker
            label="Ospiti"
            players={match.awayRoster}
            value={awayPlayer}
            onChange={setAwayPlayer}
          />
          <MinuteStepper
            value={minute}
            onChange={(value) => {
              setMinuteManual(true);
              setMinute(value);
            }}
          />
          <div className={styles.grid2}>
            <Button
              disabled={busy}
              onClick={() =>
                void run(ownGoal ? "OWN_GOAL" : "GOAL", {
                  teamSide: "HOME",
                  playerId: homePlayer || null,
                  minute,
                })
              }
              type="button"
            >
              Gol casa
            </Button>
            <Button
              disabled={busy}
              onClick={() =>
                void run(ownGoal ? "OWN_GOAL" : "GOAL", {
                  teamSide: "AWAY",
                  playerId: awayPlayer || null,
                  minute,
                })
              }
              type="button"
            >
              Gol ospiti
            </Button>
          </div>
          <Button disabled={busy} onClick={() => setFinishOpen(true)} type="button" variant="secondary">
            Fine partita
          </Button>
        </div>
      ) : null}

      {staffOwned && reopenLeft > 0 ? (
        <div className={styles.section}>
          <Button disabled={busy} onClick={() => void run("REOPEN")} type="button" variant="secondary">
            Riapri ({reopenLeft}s)
          </Button>
        </div>
      ) : null}

      <div className={styles.section}>
        <h2>Eventi</h2>
        {match.events.length === 0 ? (
          <EmptyState title="Nessun evento" message="Il tabellino staff è vuoto." />
        ) : (
          <ul className={styles.eventList}>
            {match.events.map((event) => (
              <li className={styles.eventRow} key={event.id}>
                <span>
                  {event.minute}&apos; {matchEventLabel(event.type)}
                  {event.teamSide === "HOME" ? " · casa" : event.teamSide === "AWAY" ? " · ospiti" : ""}
                  {event.playerName ? ` · ${event.playerName}` : " · senza marcatore"}
                </span>
                {staffOwned && live && !event.voidedAt ? (
                  <Button
                    disabled={busy}
                    onClick={() => void run("VOID_EVENT", { eventId: event.id })}
                    size="sm"
                    type="button"
                    variant="danger"
                  >
                    Annulla
                  </Button>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </div>

      <Modal
        onClose={() => setFinishOpen(false)}
        open={finishOpen}
        title="Conferma fine partita"
      >
        <p>
          Chiudi con il punteggio {match.homeScore}–{match.awayScore}. Entro 5 minuti potrai riaprire.
        </p>
        <Button
          disabled={busy}
          onClick={() => {
            setFinishOpen(false);
            void run("FINISH");
          }}
          type="button"
        >
          Conferma {match.homeScore}–{match.awayScore}
        </Button>
      </Modal>
    </PageContainer>
  );
}

function useReopenCountdown(match: OfficialMatchSnapshot) {
  const { finishedAt, managedBy, status } = match;
  const [seconds, setSeconds] = useState(() => secondsLeft({ finishedAt, managedBy, status }));

  useEffect(() => {
    function tick() {
      setSeconds(secondsLeft({ finishedAt, managedBy, status }));
    }
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [finishedAt, managedBy, status]);

  return seconds;
}

function secondsLeft(match: Pick<OfficialMatchSnapshot, "finishedAt" | "managedBy" | "status">) {
  if (match.status !== "FINISHED") return 0;
  return reopenSecondsLeft(
    {
      managedBy: match.managedBy,
      finishedAt: match.finishedAt ? new Date(match.finishedAt) : null,
    },
    new Date(),
  );
}

function MinuteStepper({
  value,
  onChange,
}: {
  value: number;
  onChange: (value: number) => void;
}) {
  return (
    <div className={styles.minuteBlock}>
      <span className={styles.warn}>Minuto</span>
      <div className={styles.minuteRow}>
        <button
          aria-label="Diminuisci minuto"
          className={styles.minuteBtn}
          onClick={() => onChange(clampGoalMinute(value - 1))}
          type="button"
        >
          −
        </button>
        <input
          aria-label="Minuto"
          className={styles.input}
          inputMode="numeric"
          max={130}
          min={1}
          onChange={(event) => {
            const parsed = Number(event.target.value);
            if (!Number.isFinite(parsed)) return;
            onChange(clampGoalMinute(parsed));
          }}
          type="number"
          value={value}
        />
        <button
          aria-label="Aumenta minuto"
          className={styles.minuteBtn}
          onClick={() => onChange(clampGoalMinute(value + 1))}
          type="button"
        >
          +
        </button>
      </div>
    </div>
  );
}

function GoalPicker({
  label,
  players,
  value,
  onChange,
}: {
  label: string;
  players: OfficialMatchSnapshot["homeRoster"];
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <label>
      <span className={styles.warn}>Marcatore {label}</span>
      <select className={styles.select} onChange={(event) => onChange(event.target.value)} value={value}>
        <option value="">Senza marcatore</option>
        {players.map((player) => (
          <option key={player.id} value={player.id}>
            {player.jerseyNumber != null ? `#${player.jerseyNumber} ` : ""}
            {player.name}
          </option>
        ))}
      </select>
    </label>
  );
}

async function sendOne(
  current: OfficialMatchSnapshot,
  item: QueuedOfficialMutation,
  setMatch: (match: OfficialMatchSnapshot) => void,
  setError: (message: string | null) => void,
  setConflict: (value: boolean) => void,
): Promise<"ok" | "drop" | "retry"> {
  try {
    const response = await fetch(`/api/staff/matches/${current.id}/official`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        clientMutationId: item.clientMutationId,
        expectedVersion: item.expectedVersion,
        kind: item.kind,
        teamSide: item.teamSide,
        playerId: item.playerId,
        minute: item.minute,
        eventId: item.eventId,
      }),
    });
    const data = (await response.json()) as {
      match?: OfficialMatchSnapshot;
      message?: string;
    };
    if (response.status === 409 && data.match) {
      setMatch(data.match);
      setConflict(true);
      setError(null);
      return "drop";
    }
    if (response.status >= 500) {
      setError("Server non disponibile. Resta in coda e verrà ritentata.");
      return "retry";
    }
    if (!response.ok) {
      setError(data.message ?? "Operazione non riuscita.");
      return "drop";
    }
    if (data.match) setMatch(data.match);
    setConflict(false);
    return "ok";
  } catch {
    setError("Rete non disponibile. Resta in coda e verrà ritentata.");
    return "retry";
  }
}
