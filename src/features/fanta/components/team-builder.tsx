"use client";

import { AnimatePresence, m, useReducedMotion } from "framer-motion";
import { Check, ChevronLeft, Crown, Search, Shield, Sparkles, Users } from "lucide-react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";

import { markRouteStale } from "@/shared/lib/route-bust";
import {
  BENCH_LIMITS,
  CAPTAIN_MULTIPLIER,
  INITIAL_BUDGET,
  MIN_BENCH_SIZE,
  STARTER_LIMITS,
  STARTER_SIZE,
  TEAM_SIZE,
} from "../constants/fanta";
import {
  filterBuilderPlayers,
  PRICE_FILTERS,
  SORT_OPTIONS,
  type PriceFilterId,
  type SortId,
} from "../lib/builder-player-filters";
import type { FantasyPlayer, FantasyRole } from "../types";
import styles from "./team-builder.module.css";

const roleLabels: Record<FantasyRole, string> = {
  PORTIERE: "Portiere",
  DIFENSORE: "Difensori",
  CENTROCAMPISTA: "Centrocampisti",
  ATTACCANTE: "Attaccanti",
};

const roleShort: Record<FantasyRole, string> = {
  PORTIERE: "POR",
  DIFENSORE: "DIF",
  CENTROCAMPISTA: "CEN",
  ATTACCANTE: "ATT",
};

type StepKind = "name" | "starter" | "bench" | "captain" | "ready";

const steps: Array<{ label: string; kind: StepKind; role?: FantasyRole }> = [
  { label: "Nome", kind: "name" },
  { label: "POR", kind: "starter", role: "PORTIERE" },
  { label: "DIF", kind: "starter", role: "DIFENSORE" },
  { label: "CEN", kind: "starter", role: "CENTROCAMPISTA" },
  { label: "ATT", kind: "starter", role: "ATTACCANTE" },
  { label: "POR+", kind: "bench", role: "PORTIERE" },
  { label: "DIF+", kind: "bench", role: "DIFENSORE" },
  { label: "CEN+", kind: "bench", role: "CENTROCAMPISTA" },
  { label: "ATT+", kind: "bench", role: "ATTACCANTE" },
  { label: "Cap", kind: "captain" },
  { label: "OK", kind: "ready" },
];

function initialsOf(name: string) {
  return (
    name
      .split(" ")
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0])
      .join("")
      .toUpperCase() || "LC"
  );
}

export function TeamBuilder() {
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [name, setName] = useState("");
  const [players, setPlayers] = useState<FantasyPlayer[]>([]);
  const [starters, setStarters] = useState<string[]>([]);
  const [bench, setBench] = useState<string[]>([]);
  const [captainId, setCaptainId] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const previousHtmlOverflow = document.documentElement.style.overflow;
    const previousBodyOverflow = document.body.style.overflow;
    document.documentElement.style.overflow = "hidden";
    document.body.style.overflow = "hidden";

    void fetch("/api/fanta/players")
      .then(async (response) => {
        if (!response.ok) throw new Error("Impossibile caricare i giocatori.");
        return response.json() as Promise<{ players: FantasyPlayer[] }>;
      })
      .then((data) => setPlayers(data.players))
      .catch((requestError: Error) => setError(requestError.message));

    return () => {
      document.documentElement.style.overflow = previousHtmlOverflow;
      document.body.style.overflow = previousBodyOverflow;
    };
  }, []);

  const current = steps[step]!;
  const allSelected = useMemo(() => new Set([...starters, ...bench]), [starters, bench]);
  const starterPlayers = useMemo(
    () =>
      starters
        .map((id) => players.find((player) => player.id === id))
        .filter(Boolean) as FantasyPlayer[],
    [players, starters],
  );
  const benchPlayers = useMemo(
    () =>
      bench
        .map((id) => players.find((player) => player.id === id))
        .filter(Boolean) as FantasyPlayer[],
    [players, bench],
  );
  const spent = [...starterPlayers, ...benchPlayers].reduce(
    (total, player) => total + player.fantasyValue,
    0,
  );
  const remaining = INITIAL_BUDGET - spent;
  const activeRole = current.role;
  const limit =
    current.kind === "starter" && activeRole
      ? STARTER_LIMITS[activeRole]
      : current.kind === "bench" && activeRole
        ? BENCH_LIMITS[activeRole]
        : 0;
  const selectedForStep =
    current.kind === "starter" && activeRole
      ? starterPlayers.filter((player) => player.role === activeRole)
      : current.kind === "bench" && activeRole
        ? benchPlayers.filter((player) => player.role === activeRole)
        : [];
  const rolePlayers = players.filter((player) => {
    if (player.role !== activeRole) return false;
    if (current.kind === "starter" && bench.includes(player.id)) return false;
    if (current.kind === "bench" && starters.includes(player.id)) return false;
    return true;
  });
  const isPlayerStep = current.kind === "starter" || current.kind === "bench";

  function togglePlayer(player: FantasyPlayer) {
    setError("");
    const inStarters = starters.includes(player.id);
    const inBench = bench.includes(player.id);
    if (inStarters || inBench) {
      setStarters((currentIds) => currentIds.filter((id) => id !== player.id));
      setBench((currentIds) => currentIds.filter((id) => id !== player.id));
      if (captainId === player.id) setCaptainId("");
      return;
    }
    if (allSelected.has(player.id)) return;
    if (selectedForStep.length >= limit) {
      setError(
        current.kind === "bench"
          ? `Hai già la riserva ${roleLabels[player.role].toLowerCase()}.`
          : `Hai già scelto tutti i titolari ${roleLabels[player.role].toLowerCase()}.`,
      );
      return;
    }
    if (remaining < player.fantasyValue) {
      setError("Budget insufficiente per questo giocatore.");
      return;
    }
    if (current.kind === "starter") {
      setStarters((currentIds) => [...currentIds, player.id]);
    } else if (current.kind === "bench") {
      setBench((currentIds) => [...currentIds, player.id]);
    }
  }

  function next() {
    setError("");
    if (current.kind === "name" && (name.trim().length < 3 || name.trim().length > 30)) {
      setError("Scegli un nome da 3 a 30 caratteri per la tua squadra.");
      return;
    }
    if (current.kind === "starter" && selectedForStep.length !== limit) {
      setError(`Completa i titolari: servono ${limit} ${roleLabels[activeRole!].toLowerCase()}.`);
      return;
    }
    if (current.kind === "bench") {
      const isLastBenchStep = steps[step + 1]?.kind === "captain";
      if (isLastBenchStep && bench.length < MIN_BENCH_SIZE) {
        setError("Seleziona almeno 1 riserva (massimo 4).");
        return;
      }
    }
    if (current.kind === "captain" && !captainId) {
      setError("Scegli il capitano tra i titolari.");
      return;
    }
    setStep((currentStep) => Math.min(steps.length - 1, currentStep + 1));
  }

  async function save() {
    setSaving(true);
    setError("");
    try {
      const response = await fetch("/api/fanta/team", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, starterIds: starters, benchIds: bench, captainId }),
      });
      const data = (await response.json()) as { message?: string };
      if (!response.ok) throw new Error(data.message ?? "Impossibile salvare la squadra.");
      markRouteStale("/fanta");
      router.push("/fanta");
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Impossibile salvare la squadra.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className={styles.builderExperience} aria-labelledby="builder-title">
      <header className={styles.builderHeader}>
        <div className={styles.builderBrand}>
          <Shield aria-hidden="true" size={18} />
          <span>Fanta Leonessa</span>
        </div>
        <div className={styles.builderMetrics}>
          <span>
            <b>{remaining}</b> LP
          </span>
          <span>
            <b>{starters.length + bench.length}</b>/{TEAM_SIZE}{" "}
            <Users aria-hidden="true" size={14} />
          </span>
        </div>
      </header>

      <nav className={styles.timeline} aria-label="Progresso creazione squadra">
        <ol className={styles.timelineDots}>
          {steps.map((item, index) => {
            const state = index < step ? "done" : index === step ? "current" : "todo";
            return (
              <li key={item.label}>
                <span
                  aria-current={index === step ? "step" : undefined}
                  className={
                    state === "done"
                      ? styles.dotDone
                      : state === "current"
                        ? styles.dotCurrent
                        : styles.dot
                  }
                  title={item.label}
                >
                  <span className={styles.visuallyHidden}>
                    {item.label}
                    {index < step ? ", completato" : index === step ? ", attuale" : ""}
                  </span>
                  {index < step ? <Check aria-hidden="true" size={8} /> : null}
                </span>
              </li>
            );
          })}
        </ol>
        <div className={styles.timelineBar}>
          <span style={{ width: `${((step + 1) / steps.length) * 100}%` }} />
        </div>
      </nav>

      <AnimatePresence mode="wait">
        <m.div
          animate={{ opacity: 1, x: 0 }}
          className={`${styles.stepScene} ${isPlayerStep ? styles.stepScenePlayers : styles.stepSceneStatic}`}
          exit={{ opacity: 0, x: -18 }}
          initial={{ opacity: 0, x: 18 }}
          key={step}
          transition={{ duration: 0.22, ease: "easeOut" }}
        >
          {current.kind === "name" && <NameStep name={name} onChange={setName} />}
          {(current.kind === "starter" || current.kind === "bench") && activeRole && (
            <PlayerStep
              kind={current.kind}
              limit={limit}
              onToggle={togglePlayer}
              players={rolePlayers}
              remaining={remaining}
              role={activeRole}
              selectedCount={selectedForStep.length}
              selectedIds={allSelected}
              stepNumber={step + 1}
            />
          )}
          {current.kind === "captain" && (
            <CaptainStep captainId={captainId} onSelect={setCaptainId} players={starterPlayers} />
          )}
          {current.kind === "ready" && (
            <FinalStep
              bench={benchPlayers}
              captainId={captainId}
              name={name}
              remaining={remaining}
              starters={starterPlayers}
            />
          )}
        </m.div>
      </AnimatePresence>

      {error && (
        <p className={styles.builderError} role="alert">
          {error}
        </p>
      )}

      <footer className={styles.builderFooter}>
        <button
          aria-label={step > 0 ? "Torna allo step precedente" : "Torna alla dashboard Fanta"}
          className={styles.backButton}
          onClick={() => {
            setError("");
            if (step === 0) {
              router.push("/fanta");
            } else {
              setStep((currentStep) => currentStep - 1);
            }
          }}
          type="button"
        >
          <ChevronLeft aria-hidden="true" size={20} /> {step > 0 ? "Indietro" : "Esci"}
        </button>
        <button
          className={styles.continueButton}
          disabled={saving}
          onClick={current.kind === "ready" ? () => void save() : next}
          type="button"
        >
          {current.kind === "ready"
            ? saving
              ? "La squadra entra in campo..."
              : "Conferma la squadra"
            : current.kind === "bench" && selectedForStep.length === 0
              ? "Salta"
              : "Continua"}
        </button>
      </footer>
    </section>
  );
}

function NameStep({ name, onChange }: { name: string; onChange: (name: string) => void }) {
  return (
    <div>
      <div className={styles.sceneIcon}>
        <Sparkles aria-hidden="true" size={30} />
      </div>
      <p className={styles.sceneEyebrow}>Passo 1 · La tua identità</p>
      <h1 id="builder-title">Nome squadra?</h1>
      <p className={styles.sceneLead}>Il nome con cui scenderai in campo.</p>
      <label className={styles.nameField}>
        <span>Nome squadra</span>
        <input
          autoFocus
          maxLength={30}
          onChange={(event) => onChange(event.target.value)}
          placeholder="Es. Leonessa Legends"
          value={name}
        />
        <small>{name.length}/30</small>
      </label>
      <div className={styles.namePreview}>
        <span>LA TUA MAGLIA</span>
        <strong>{name || "LA TUA SQUADRA"}</strong>
      </div>
    </div>
  );
}

function PlayerStep({
  kind,
  limit,
  players,
  remaining,
  role,
  selectedIds,
  selectedCount,
  stepNumber,
  onToggle,
}: {
  kind: "starter" | "bench";
  limit: number;
  players: FantasyPlayer[];
  remaining: number;
  role: FantasyRole;
  selectedIds: Set<string>;
  selectedCount: number;
  stepNumber: number;
  onToggle: (player: FantasyPlayer) => void;
}) {
  const reduceMotion = useReducedMotion();
  const [search, setSearch] = useState("");
  const [priceFilter, setPriceFilter] = useState<PriceFilterId>("all");
  const [schoolFilter, setSchoolFilter] = useState("all");
  const [sort, setSort] = useState<SortId>("price-asc");

  const schools = useMemo(
    () => [...new Set(players.map((player) => player.school))].sort((a, b) => a.localeCompare(b, "it")),
    [players],
  );

  const visiblePlayers = useMemo(
    () => filterBuilderPlayers(players, { search, priceFilter, schoolFilter, sort }),
    [players, priceFilter, schoolFilter, search, sort],
  );

  const roleFull = selectedCount >= limit;

  return (
    <div className={styles.playerPhase}>
      <header className={styles.phaseHeader}>
        <p className={styles.sceneEyebrow}>
          Passo {stepNumber} · {kind === "bench" ? "Panchina" : "Titolari"}
        </p>
        <div className={styles.phaseTitleRow}>
          <h1 id="builder-title">
            {kind === "bench"
              ? `Riserva ${roleLabels[role].toLowerCase()}`
              : roleLabels[role]}
          </h1>
          <m.b
            animate={{ scale: 1 }}
            aria-live="polite"
            className={styles.roleCount}
            initial={reduceMotion ? false : { scale: 1.12 }}
            key={selectedCount}
            transition={{ duration: 0.18 }}
          >
            {selectedCount}/{limit}
          </m.b>
        </div>
        {kind === "bench" && (
          <p className={styles.sceneLead}>Facoltativa se hai già almeno una riserva (massimo 4).</p>
        )}
      </header>

      <div className={styles.playerToolbar}>
        <label className={styles.searchField}>
          <Search aria-hidden="true" size={18} />
          <input
            aria-label="Cerca giocatore o scuola"
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Cerca giocatore o scuola"
            value={search}
          />
        </label>
        <div className={styles.filterRow}>
          <label className={styles.filterField}>
            <span className={styles.visuallyHidden}>Filtro prezzo</span>
            <select
              aria-label="Filtro prezzo"
              onChange={(event) => setPriceFilter(event.target.value as PriceFilterId)}
              value={priceFilter}
            >
              {PRICE_FILTERS.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
          <label className={styles.filterField}>
            <span className={styles.visuallyHidden}>Filtro scuola</span>
            <select
              aria-label="Filtro scuola"
              onChange={(event) => setSchoolFilter(event.target.value)}
              value={schoolFilter}
            >
              <option value="all">Tutte le scuole</option>
              {schools.map((school) => (
                <option key={school} value={school}>
                  {school}
                </option>
              ))}
            </select>
          </label>
          <label className={styles.filterField}>
            <span className={styles.visuallyHidden}>Ordinamento</span>
            <select
              aria-label="Ordinamento"
              onChange={(event) => setSort(event.target.value as SortId)}
              value={sort}
            >
              {SORT_OPTIONS.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>

      <div className={styles.playerDeck}>
        {visiblePlayers.length === 0 && (
          <p className={styles.helper}>Nessun giocatore corrisponde a ricerca e filtri.</p>
        )}
        {visiblePlayers.map((player) => {
          const chosen = selectedIds.has(player.id);
          const unaffordable = !chosen && remaining < player.fantasyValue;
          const roleLocked = !chosen && roleFull;
          const blocked = unaffordable || roleLocked;
          const reason = unaffordable
            ? "Non hai abbastanza LP"
            : roleLocked
              ? "Ruolo completo"
              : null;

          return (
            <PlayerCard
              blocked={blocked}
              chosen={chosen}
              key={player.id}
              onToggle={onToggle}
              player={player}
              reason={reason}
              reduceMotion={Boolean(reduceMotion)}
            />
          );
        })}
      </div>
    </div>
  );
}

function PlayerCard({
  blocked,
  chosen,
  onToggle,
  player,
  reason,
  reduceMotion,
}: {
  blocked: boolean;
  chosen: boolean;
  onToggle: (player: FantasyPlayer) => void;
  player: FantasyPlayer;
  reason: string | null;
  reduceMotion: boolean;
}) {
  const stats = [
    player.totalPoints != null ? { label: "PT", value: player.totalPoints } : null,
    player.matches != null ? { label: "PRE", value: player.matches } : null,
    player.goals != null ? { label: "GOL", value: player.goals } : null,
    player.assists != null ? { label: "AST", value: player.assists } : null,
  ].filter((item): item is { label: string; value: number } => Boolean(item));

  const extras = [
    player.preferredFoot ? `Piede ${player.preferredFoot}` : null,
    player.secondaryRole ? player.secondaryRole : null,
  ].filter(Boolean);

  return (
    <m.button
      aria-pressed={chosen}
      className={[
        styles.playerCard,
        chosen ? styles.playerCardSelected : "",
        blocked ? styles.playerCardDisabled : "",
      ]
        .filter(Boolean)
        .join(" ")}
      disabled={blocked}
      onClick={() => onToggle(player)}
      type="button"
      whileTap={reduceMotion || blocked ? undefined : { scale: 0.97 }}
    >
      <span className={styles.portrait}>
        {player.photoUrl ? (
          <Image
            alt=""
            className={styles.portraitImage}
            fill
            sizes="40vw"
            src={player.photoUrl}
            unoptimized
          />
        ) : (
          <span className={styles.portraitFallback}>{initialsOf(player.name)}</span>
        )}
        {player.jerseyNumber != null && (
          <span className={styles.jersey}>N°{player.jerseyNumber}</span>
        )}
      </span>

      <span className={styles.playerBody}>
        <span className={styles.playerTop}>
          <b className={styles.playerName}>{player.name}</b>
          <strong className={styles.playerPrice}>{player.fantasyValue} LP</strong>
        </span>
        <small className={styles.playerMeta}>
          {player.school}
          <span aria-hidden="true"> · </span>
          {roleShort[player.role]}
        </small>
        {extras.length > 0 && <small className={styles.playerExtras}>{extras.join(" · ")}</small>}
        {stats.length > 0 && (
          <span className={styles.playerStats}>
            {stats.map((stat) => (
              <span key={stat.label}>
                <em>{stat.label}</em>
                <b>{stat.value}</b>
              </span>
            ))}
          </span>
        )}
        {player.badges.length > 0 && (
          <span className={styles.playerBadges}>
            {player.badges.map((badge) => (
              <span key={badge}>{badge}</span>
            ))}
          </span>
        )}
        {chosen && (
          <span className={styles.playerStatus}>
            <Check aria-hidden="true" size={14} /> Selezionato
          </span>
        )}
        {reason && <span className={styles.playerStatusMuted}>{reason}</span>}
      </span>
    </m.button>
  );
}

function CaptainStep({
  captainId,
  players,
  onSelect,
}: {
  captainId: string;
  players: FantasyPlayer[];
  onSelect: (id: string) => void;
}) {
  return (
    <>
      <div className={styles.sceneIcon}>
        <Crown aria-hidden="true" size={30} />
      </div>
      <p className={styles.sceneEyebrow}>Passo 10 · Il leader</p>
      <h1 id="builder-title">Chi indossa la fascia?</h1>
      <p className={styles.sceneLead}>Solo tra i titolari. Bonus x{CAPTAIN_MULTIPLIER}.</p>
      <div className={styles.captainDeck}>
        {players.map((player) => (
          <button
            className={captainId === player.id ? styles.captainCardSelected : styles.captainCard}
            key={player.id}
            onClick={() => onSelect(player.id)}
            type="button"
          >
            <span>
              {captainId === player.id ? <Crown aria-hidden="true" size={14} /> : "C"}
            </span>
            <b>{player.name}</b>
            <small>
              {player.school} · {player.role.slice(0, 3)}
            </small>
          </button>
        ))}
      </div>
    </>
  );
}

function FinalStep({
  captainId,
  name,
  starters,
  bench,
  remaining,
}: {
  captainId: string;
  name: string;
  starters: FantasyPlayer[];
  bench: FantasyPlayer[];
  remaining: number;
}) {
  const captain = starters.find((player) => player.id === captainId);
  return (
    <div className={styles.finalReveal}>
      <div className={styles.finalCrest}>
        <Shield aria-hidden="true" size={44} />
      </div>
      <p className={styles.sceneEyebrow}>Passo 11 · Squadra completa</p>
      <h1 id="builder-title">{name}</h1>
      <p className={styles.sceneLead}>11 titolari e da 1 a 4 riserve, pronti per la Cup.</p>
      <div className={styles.finalScore}>
        <span>
          <b>
            {STARTER_SIZE}+{bench.length}
          </b>{" "}
          rosa
        </span>
        <span>
          <b>{remaining}</b> LP rimasti
        </span>
        <span>
          <b>
            <Crown aria-hidden="true" size={18} />
          </b>{" "}
          {captain?.name ?? "Capitano"}
        </span>
      </div>
      <div className={styles.finalRoster}>
        <strong>Titolari</strong>
        {starters.map((player) => (
          <span key={player.id}>
            {player.id === captainId ? (
              <>
                <Crown aria-hidden="true" size={12} />{" "}
              </>
            ) : null}
            {player.name}
          </span>
        ))}
        <strong>Panchina</strong>
        {bench.map((player) => (
          <span key={player.id}>{player.name}</span>
        ))}
      </div>
    </div>
  );
}
