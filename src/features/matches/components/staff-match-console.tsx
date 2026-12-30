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
import {
  canControlOfficialMatch,
  canTakeOverOfficialMatch,
  isStaffManagedMatch,
  staffMatchSourceBadge,
} from "@/features/matches/lib/staff-console-mode";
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
  const [homeAssist, setHomeAssist] = useState("");
  const [awayAssist, setAwayAssist] = useState("");
  const [homeCardPlayer, setHomeCardPlayer] = useState("");
  const [awayCardPlayer, setAwayCardPlayer] = useState("");
  const [ownGoal, setOwnGoal] = useState(false);
  const [minute, setMinute] = useState(() => defaultGoalMinute(initial.liveSince));
  const [minuteManual, setMinuteManual] = useState(false);
  const reopenLeft = useReopenCountdown(match);
  // Synchronous guard: React state updates too late to stop a double tap.
  const inFlight = useRef(false);
  const lastEventAt = useRef(0);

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
    const isTimedEvent =
      kind === "GOAL" || kind === "OWN_GOAL" || kind === "YELLOW_CARD" || kind === "RED_CARD";
    // A second goal/card tap within 1.5s of the last accepted one is treated as a double tap.
    if (isTimedEvent && Date.now() - lastEventAt.current < 1500) return;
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
      if (isTimedEvent && outcome === "ok") {
        lastEventAt.current = Date.now();
        setMinuteManual(false);
        setMinute(defaultGoalMinute(match.liveSince));
      }
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  const staffOwned = canControlOfficialMatch(match);
  const live = match.status === "LIVE";
  const scheduled = match.status === "SCHEDULED";
  const showTakeover = canTakeOverOfficialMatch(match.managedBy);

  return (
    <PageContainer className={styles.console}>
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
          {staffMatchSourceBadge(match.managedBy)}
        </p>
      </div>

      {showTakeover ? (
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
        <>
          <div className={styles.minuteShared}>
            <MinuteStepper
              value={minute}
              onChange={(value) => {
                setMinuteManual(true);
                setMinute(value);
              }}
            />
          </div>

          <section className={styles.section} aria-labelledby="console-goals">
            <h2 className={styles.sectionTitle} id="console-goals">
              Gol
            </h2>
            <label className={styles.warn}>
              <input
                checked={ownGoal}
                onChange={(event) => {
                  const next = event.target.checked;
                  setOwnGoal(next);
                  if (next) {
                    setHomeAssist("");
                    setAwayAssist("");
                  }
                }}
                type="checkbox"
              />{" "}
              Autogol
            </label>
            <GoalTeamCard
              assistDisabled={ownGoal}
              assistValue={homeAssist}
              busy={busy}
              buttonLabel="Gol casa"
              onAssistChange={setHomeAssist}
              onScorerChange={(value) => {
                setHomePlayer(value);
                if (homeAssist && homeAssist === value) setHomeAssist("");
              }}
              onScore={() =>
                void run(ownGoal ? "OWN_GOAL" : "GOAL", {
                  teamSide: "HOME",
                  playerId: homePlayer || null,
                  assistPlayerId: ownGoal ? null : homeAssist || null,
                  minute,
                })
              }
              players={match.homeRoster}
              scorerValue={homePlayer}
              sideLabel="Casa"
            />
            <GoalTeamCard
              assistDisabled={ownGoal}
              assistValue={awayAssist}
              busy={busy}
              buttonLabel="Gol ospiti"
              onAssistChange={setAwayAssist}
              onScorerChange={(value) => {
                setAwayPlayer(value);
                if (awayAssist && awayAssist === value) setAwayAssist("");
              }}
              onScore={() =>
                void run(ownGoal ? "OWN_GOAL" : "GOAL", {
                  teamSide: "AWAY",
                  playerId: awayPlayer || null,
                  assistPlayerId: ownGoal ? null : awayAssist || null,
                  minute,
                })
              }
              players={match.awayRoster}
              scorerValue={awayPlayer}
              sideLabel="Ospiti"
            />
          </section>

          <section className={styles.section} aria-labelledby="console-cards">
            <h2 className={styles.sectionTitle} id="console-cards">
              Cartellini
            </h2>
            <CardTeamCard
              busy={busy}
              onPlayerChange={setHomeCardPlayer}
              onRed={() =>
                void run("RED_CARD", {
                  teamSide: "HOME",
                  playerId: homeCardPlayer,
                  minute,
                })
              }
              onYellow={() =>
                void run("YELLOW_CARD", {
                  teamSide: "HOME",
                  playerId: homeCardPlayer,
                  minute,
                })
              }
              playerValue={homeCardPlayer}
              players={match.homeRoster}
              sideLabel="Casa"
            />
            <CardTeamCard
              busy={busy}
              onPlayerChange={setAwayCardPlayer}
              onRed={() =>
                void run("RED_CARD", {
                  teamSide: "AWAY",
                  playerId: awayCardPlayer,
                  minute,
                })
              }
              onYellow={() =>
                void run("YELLOW_CARD", {
                  teamSide: "AWAY",
                  playerId: awayCardPlayer,
                  minute,
                })
              }
              playerValue={awayCardPlayer}
              players={match.awayRoster}
              sideLabel="Ospiti"
            />
          </section>

          <div className={styles.section}>
            <Button disabled={busy} onClick={() => setFinishOpen(true)} type="button" variant="secondary">
              Fine partita
            </Button>
          </div>
        </>
      ) : null}

      {isStaffManagedMatch(match.managedBy) && reopenLeft > 0 ? (
        <div className={styles.section}>
          <Button disabled={busy} onClick={() => void run("REOPEN")} type="button" variant="secondary">
            Riapri ({reopenLeft}s)
          </Button>
        </div>
      ) : null}

      <div className={styles.section}>
        <h2 className={styles.sectionTitle}>Eventi</h2>
        {match.events.length === 0 ? (
          <EmptyState title="Nessun evento" message="Il tabellino staff è vuoto." />
        ) : (
          <ul className={styles.eventList}>
            {match.events.map((event) => {
              const canVoid =
                staffOwned &&
                live &&
                !event.voidedAt &&
                event.type !== "ASSIST";
              return (
                <li className={styles.eventRow} key={event.id}>
                  <span className={styles.eventCopy}>
                    <span
                      aria-hidden
                      className={styles.eventIcon}
                      data-type={event.type}
                    />
                    <span>
                      {event.minute}&apos; {matchEventLabel(event.type)}
                      {event.teamSide === "HOME"
                        ? " · casa"
                        : event.teamSide === "AWAY"
                          ? " · ospiti"
                          : ""}
                      {event.playerName
                        ? ` · ${event.playerName}`
                        : event.type === "GOAL" || event.type === "OWN_GOAL"
                          ? " · senza marcatore"
                          : ""}
                      {event.assistName ? ` · assist: ${event.assistName}` : ""}
                    </span>
                  </span>
                  {canVoid ? (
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
              );
            })}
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

function playerOptionLabel(player: OfficialMatchSnapshot["homeRoster"][number]) {
  return `${player.jerseyNumber != null ? `#${player.jerseyNumber} ` : ""}${player.name}`;
}

function GoalTeamCard({
  assistDisabled,
  assistValue,
  busy,
  buttonLabel,
  onAssistChange,
  onScorerChange,
  onScore,
  players,
  scorerValue,
  sideLabel,
}: {
  assistDisabled: boolean;
  assistValue: string;
  busy: boolean;
  buttonLabel: string;
  onAssistChange: (value: string) => void;
  onScorerChange: (value: string) => void;
  onScore: () => void;
  players: OfficialMatchSnapshot["homeRoster"];
  scorerValue: string;
  sideLabel: string;
}) {
  const assistPlayers = players.filter((player) => player.id !== scorerValue);
  return (
    <div className={styles.teamCard}>
      <h3 className={styles.teamCardTitle}>{sideLabel}</h3>
      <label>
        <span className={styles.warn}>Marcatore</span>
        <select
          className={styles.select}
          onChange={(event) => onScorerChange(event.target.value)}
          value={scorerValue}
        >
          <option value="">Senza marcatore</option>
          {players.map((player) => (
            <option key={player.id} value={player.id}>
              {playerOptionLabel(player)}
            </option>
          ))}
        </select>
      </label>
      <label>
        <span className={styles.warn}>Assist</span>
        <select
          className={styles.select}
          disabled={assistDisabled}
          onChange={(event) => onAssistChange(event.target.value)}
          value={assistDisabled ? "" : assistValue}
        >
          <option value="">Nessun assist</option>
          {assistPlayers.map((player) => (
            <option key={player.id} value={player.id}>
              {playerOptionLabel(player)}
            </option>
          ))}
        </select>
      </label>
      <Button className={styles.goalBtn} disabled={busy} onClick={onScore} type="button">
        {buttonLabel}
      </Button>
    </div>
  );
}

function CardTeamCard({
  busy,
  onPlayerChange,
  onRed,
  onYellow,
  playerValue,
  players,
  sideLabel,
}: {
  busy: boolean;
  onPlayerChange: (value: string) => void;
  onRed: () => void;
  onYellow: () => void;
  playerValue: string;
  players: OfficialMatchSnapshot["homeRoster"];
  sideLabel: string;
}) {
  const missingPlayer = !playerValue;
  return (
    <div className={styles.teamCard}>
      <h3 className={styles.teamCardTitle}>{sideLabel}</h3>
      <label>
        <span className={styles.warn}>Giocatore</span>
        <select
          className={styles.select}
          onChange={(event) => onPlayerChange(event.target.value)}
          value={playerValue}
        >
          <option value="">Scegli giocatore</option>
          {players.map((player) => (
            <option key={player.id} value={player.id}>
              {playerOptionLabel(player)}
            </option>
          ))}
        </select>
      </label>
      <div className={styles.grid2}>
        <button
          className={styles.yellowBtn}
          disabled={busy || missingPlayer}
          onClick={onYellow}
          type="button"
        >
          Giallo
        </button>
        <button className={styles.redBtn} disabled={busy || missingPlayer} onClick={onRed} type="button">
          Rosso
        </button>
      </div>
    </div>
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
        assistPlayerId: item.assistPlayerId,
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
