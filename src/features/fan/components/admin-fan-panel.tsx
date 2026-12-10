"use client";

import Link from "next/link";
import type { Route } from "next";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";

import { PageContainer, PageHeader } from "@/shared/components";

import type { AdminFanMatchRow, AdminFanPlayer, AdminFanWeekRow } from "../server/admin-fan-service";
import styles from "./admin-fan-panel.module.css";

function statusLabel(status: string) {
  switch (status) {
    case "OPEN":
      return "Aperto";
    case "CLOSED":
      return "Chiuso";
    case "EMPTY":
      return "Vuoto";
    case "AWAITING_ADMIN":
      return "In attesa admin";
    case "SKIPPED":
      return "Saltato";
    case "NONE":
    case "MISSING":
      return "Non creato";
    default:
      return status;
  }
}

export function AdminFanPanel({
  weeks,
  matches,
  players,
  query,
  selectedWeekKey,
  selectedMatchId,
}: {
  weeks: AdminFanWeekRow[];
  matches: AdminFanMatchRow[];
  players: AdminFanPlayer[];
  query: string;
  selectedWeekKey: string | null;
  selectedMatchId: string | null;
}) {
  const router = useRouter();
  const selectedWeek = weeks.find((week) => week.weekKey === selectedWeekKey) ?? weeks[0] ?? null;
  const selectedMatch =
    matches.find((match) => match.matchId === selectedMatchId) ?? matches[0] ?? null;
  const [weekIds, setWeekIds] = useState<string[]>(selectedWeek?.candidates.map((row) => row.playerId) ?? []);
  const [mvpIds, setMvpIds] = useState<string[]>(selectedMatch?.candidates.map((row) => row.playerId) ?? []);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);

  const playerMap = useMemo(() => {
    const map = new Map(players.map((player) => [player.id, player] as const));
    for (const week of weeks) {
      for (const candidate of week.candidates) {
        if (!map.has(candidate.playerId)) {
          map.set(candidate.playerId, {
            id: candidate.playerId,
            name: candidate.name,
            initials: candidate.initials,
            jerseyNumber: candidate.jerseyNumber,
            teamName: candidate.teamName,
            schoolShortName: candidate.schoolShortName,
            schoolId: "",
            teamId: "",
          });
        }
      }
    }
    for (const match of matches) {
      for (const candidate of match.candidates) {
        if (!map.has(candidate.playerId)) {
          map.set(candidate.playerId, {
            id: candidate.playerId,
            name: candidate.name,
            initials: candidate.initials,
            jerseyNumber: candidate.jerseyNumber,
            teamName: candidate.teamName,
            schoolShortName: candidate.schoolShortName,
            schoolId: "",
            teamId: "",
          });
        }
      }
    }
    return map;
  }, [matches, players, weeks]);

  function toggle(list: string[], setList: (next: string[]) => void, id: string, max: number) {
    if (list.includes(id)) {
      setList(list.filter((item) => item !== id));
      return;
    }
    if (list.length >= max) return;
    setList([...list, id]);
  }

  async function save(kind: "week" | "mvp", open: boolean) {
    setPending(true);
    setError(null);
    setOk(null);
    try {
      const response = await fetch(kind === "week" ? "/api/admin/fan/week" : "/api/admin/fan/mvp", {
        method: "POST",
        credentials: "same-origin",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(
          kind === "week"
            ? { weekKey: selectedWeek?.weekKey, playerIds: weekIds, open }
            : { matchId: selectedMatch?.matchId, playerIds: mvpIds, open },
        ),
      });
      const payload = (await response.json().catch(() => null)) as { message?: string } | null;
      if (!response.ok) {
        throw new Error(payload?.message ?? "Salvataggio non riuscito.");
      }
      setOk(open ? "Sondaggio aperto." : "Candidati salvati.");
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Salvataggio non riuscito.");
    } finally {
      setPending(false);
    }
  }

  return (
    <PageContainer className={styles.page}>
      <PageHeader
        description="Sostituisci la shortlist automatica prima che arrivino i voti. ORGANIZER non ha accesso."
        eyebrow="Control Center"
        title="Fan extra"
      />
      <p>
        <Link href={"/admin/gol" as Route}>Gol della settimana</Link>
      </p>

      <form className={styles.search} method="get">
        <label htmlFor="fan-q">Cerca giocatore, squadra o scuola</label>
        <input defaultValue={query} id="fan-q" name="q" placeholder="Nome, scuola, numero" type="search" />
        {selectedWeek ? <input name="weekKey" type="hidden" value={selectedWeek.weekKey} /> : null}
        {selectedMatch ? <input name="matchId" type="hidden" value={selectedMatch.matchId} /> : null}
        <button type="submit">Cerca</button>
      </form>

      {error ? <p className={styles.error}>{error}</p> : null}
      {ok ? <p className={styles.ok}>{ok}</p> : null}

      <details className={styles.card} open>
        <summary>
          <h2>Settimana</h2>
        </summary>
        <SelectedChips
          ids={weekIds}
          onRemove={(id) => setWeekIds(weekIds.filter((item) => item !== id))}
          playerMap={playerMap}
        />
        <ul className={styles.pickList}>
          {weeks.map((week) => (
            <li key={week.weekKey}>
              <Link
                href={
                  (`/admin/fan?weekKey=${encodeURIComponent(week.weekKey)}${query ? `&q=${encodeURIComponent(query)}` : ""}${selectedMatch ? `&matchId=${selectedMatch.matchId}` : ""}`) as Route
                }
                onClick={() => setWeekIds(week.candidates.map((row) => row.playerId))}
              >
                <strong>{week.weekLabel}</strong>
                <span>
                  {statusLabel(week.status)} · {week.voteCount} voti
                  {week.locked ? " · bloccato" : ""}
                </span>
              </Link>
            </li>
          ))}
        </ul>
        {selectedWeek ? (
          <>
            <p className={styles.note}>
              {selectedWeek.weekKey} · max 5 · apri con almeno 3.
              {selectedWeek.locked ? " I voti già espressi bloccano le modifiche." : ""}
            </p>
            <div className={styles.actions}>
              <button disabled={pending || selectedWeek.locked} onClick={() => void save("week", false)} type="button">
                Salva bozza
              </button>
              <button disabled={pending || selectedWeek.locked} onClick={() => void save("week", true)} type="button">
                Apri voto
              </button>
            </div>
          </>
        ) : (
          <p className={styles.note}>Nessuna settimana da compilare.</p>
        )}
      </details>

      <details className={styles.card} open>
        <summary>
          <h2>MVP partita</h2>
        </summary>
        <SelectedChips
          ids={mvpIds}
          onRemove={(id) => setMvpIds(mvpIds.filter((item) => item !== id))}
          playerMap={playerMap}
        />
        <ul className={styles.pickList}>
          {matches.map((match) => (
            <li key={match.matchId}>
              <Link
                href={
                  (`/admin/fan?matchId=${encodeURIComponent(match.matchId)}${query ? `&q=${encodeURIComponent(query)}` : ""}${selectedWeek ? `&weekKey=${selectedWeek.weekKey}` : ""}`) as Route
                }
                onClick={() => setMvpIds(match.candidates.map((row) => row.playerId))}
              >
                <strong>{match.label}</strong>
                <span>
                  {statusLabel(match.pollStatus)} · {match.voteCount} voti
                  {match.locked ? " · bloccato" : ""}
                </span>
              </Link>
            </li>
          ))}
        </ul>
        {selectedMatch ? (
          <>
            <p className={styles.note}>
              2–10 candidati. Aprendo, la finestra è 15 minuti da adesso.
              {selectedMatch.locked ? " I voti già espressi bloccano le modifiche." : ""}
            </p>
            <div className={styles.actions}>
              <button disabled={pending || selectedMatch.locked} onClick={() => void save("mvp", false)} type="button">
                Salva bozza
              </button>
              <button disabled={pending || selectedMatch.locked} onClick={() => void save("mvp", true)} type="button">
                Apri MVP
              </button>
            </div>
          </>
        ) : (
          <p className={styles.note}>Nessuna partita finita su leonessa-cup.</p>
        )}
      </details>

      <section className={styles.card}>
        <h2>Risultati ricerca</h2>
        {!query.trim() ? (
          <p className={styles.note}>Cerca un nome, una scuola o un numero di maglia. Massimo 20 risultati.</p>
        ) : players.length === 0 ? (
          <p className={styles.note}>Nessun risultato. Cerca per nome, scuola o squadra.</p>
        ) : (
          <ul className={styles.players}>
            {players.map((player) => (
              <li key={player.id}>
                <span>
                  <strong>{player.name}</strong>
                  <small>
                    {player.initials} · {player.schoolShortName} · {player.teamName}
                    {player.jerseyNumber != null ? ` · #${player.jerseyNumber}` : ""}
                  </small>
                </span>
                <span className={styles.rowActions}>
                  <button onClick={() => toggle(weekIds, setWeekIds, player.id, 5)} type="button">
                    {weekIds.includes(player.id) ? "Togli settimana" : "Settimana"}
                  </button>
                  <button onClick={() => toggle(mvpIds, setMvpIds, player.id, 10)} type="button">
                    {mvpIds.includes(player.id) ? "Togli MVP" : "MVP"}
                  </button>
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </PageContainer>
  );
}

function SelectedChips({
  ids,
  playerMap,
  onRemove,
}: {
  ids: string[];
  playerMap: Map<string, AdminFanPlayer>;
  onRemove: (id: string) => void;
}) {
  if (ids.length === 0) {
    return <p className={styles.note}>Nessun candidato selezionato.</p>;
  }
  return (
    <ul className={styles.chips}>
      {ids.map((id) => {
        const player = playerMap.get(id);
        return (
          <li key={id}>
            <span>
              {player?.name ?? id}
              {player?.jerseyNumber != null ? ` #${player.jerseyNumber}` : ""}
              {player?.schoolShortName ? ` · ${player.schoolShortName}` : ""}
            </span>
            <button aria-label={`Rimuovi ${player?.name ?? id}`} onClick={() => onRemove(id)} type="button">
              ×
            </button>
          </li>
        );
      })}
    </ul>
  );
}
