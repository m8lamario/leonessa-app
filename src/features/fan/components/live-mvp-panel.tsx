"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import type { CSSProperties } from "react";

import { captureFanEvent } from "@/lib/analytics";
import { ShareCardButton } from "@/features/share/components";
import { SponsorCredit } from "@/features/sponsors";
import { shouldShowSponsorCredit } from "@/features/sponsors/lib/credit-visibility";
import type { PublishedSponsorDto } from "@/features/sponsors/lib/dto";
import { MVP_WINDOW_MS } from "../lib/mvp";
import { schoolTint } from "../lib/school-color";
import type { LiveMvpView } from "../server/live-fan-service";
import styles from "./live-fan.module.css";

function remainingLabel(closesAt: string | null, now: number | null) {
  if (now === null) return "--:--";
  if (!closesAt) return "15:00";
  const delta = Math.max(0, new Date(closesAt).getTime() - now);
  const minutes = Math.floor(delta / 60_000);
  const seconds = Math.floor((delta % 60_000) / 1000);
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

function elapsedPercent(closesAt: string | null, now: number | null) {
  if (now === null) return 0;
  if (!closesAt) return 0;
  const remaining = Math.max(0, new Date(closesAt).getTime() - now);
  return Math.min(100, Math.max(0, ((MVP_WINDOW_MS - remaining) / MVP_WINDOW_MS) * 100));
}

export function LiveMvpPanel({
  matchId,
  mvp,
  emailVerified,
  userId,
  sponsors = [],
}: {
  matchId: string;
  mvp: LiveMvpView;
  emailVerified: boolean;
  userId: string;
  sponsors?: PublishedSponsorDto[];
}) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // null fino al mount: evita mismatch di idratazione sul timer.
  const [now, setNow] = useState<number | null>(null);
  const revealed = Boolean(mvp.votedPlayerId) || mvp.status === "CLOSED";
  const winner = mvp.candidates.find((candidate) => candidate.playerId === mvp.winnerPlayerId) ?? null;
  const showCredit = shouldShowSponsorCredit(mvp.status, { hasWinner: Boolean(winner) });

  useEffect(() => {
    if (mvp.status !== "OPEN") return;
    const first = window.setTimeout(() => setNow(Date.now()), 0);
    const tick = window.setInterval(() => setNow(Date.now()), 1000);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(tick);
    };
  }, [mvp.status]);

  if (mvp.status === "AWAITING_ADMIN") {
    return (
      <section className={styles.panel}>
        <p className={styles.kicker}>MVP</p>
        <h2>In attesa dell&apos;admin</h2>
        <p className={styles.note}>I candidati automatici non bastano. Il sondaggio si apre quando l&apos;admin lo compila.</p>
        {showCredit ? <SponsorCredit sponsors={sponsors} /> : null}
      </section>
    );
  }

  if (mvp.status === "NONE" || mvp.status === "SKIPPED") {
    return (
      <section className={styles.panel}>
        <p className={styles.kicker}>MVP</p>
        <h2>Sondaggio non disponibile</h2>
      </section>
    );
  }

  async function vote(playerId: string) {
    if (pending || mvp.votedPlayerId || mvp.status !== "OPEN" || !emailVerified) return;
    setPending(true);
    setError(null);
    try {
      const response = await fetch("/api/fan/mvp/vote", {
        method: "POST",
        credentials: "same-origin",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ matchId, playerId }),
      });
      if (!response.ok) {
        const payload = (await response.json().catch(() => null)) as { message?: string } | null;
        throw new Error(payload?.message ?? "Voto non riuscito.");
      }
      captureFanEvent("mvp_vote_cast", { choice: "MVP" }, userId);
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Voto non riuscito.");
    } finally {
      setPending(false);
    }
  }

  return (
    <section className={styles.panel} aria-label="MVP della partita">
      <div className={styles.headerRow}>
        <div>
          <p className={styles.kicker}>Dopo il fischio</p>
          <h2>Chi è l&apos;MVP?</h2>
        </div>
        {mvp.status === "OPEN" && mvp.closesAt ? (
          <span
            className={styles.timer}
            style={{ "--progress": elapsedPercent(mvp.closesAt, now) } as CSSProperties}
          >
            <b>{remainingLabel(mvp.closesAt, now)}</b>
          </span>
        ) : null}
      </div>
      {mvp.status === "CLOSED" && winner ? (
        <article
          className={styles.mvpWinnerCard}
          style={{ "--school": schoolTint(winner.schoolPrimaryColor) } as CSSProperties}
        >
          <svg className={styles.mvpStar} viewBox="0 0 24 24" aria-hidden="true">
            <path
              d="M12 2.5 14.6 8l6 .5-4.6 3.9 1.5 5.8L12 15.8 6.5 18.2 8 12.4 3.4 8.5l6-.5L12 2.5Z"
              fill="currentColor"
            />
          </svg>
          <p>MVP</p>
          <strong>{winner.displayName}</strong>
          <small>
            {winner.schoolShortName}
            {winner.jerseyNumber != null ? ` · #${winner.jerseyNumber}` : ""}
          </small>
          <SponsorCredit sponsors={sponsors} />
        </article>
      ) : mvp.status === "OPEN" && showCredit ? (
        <SponsorCredit sponsors={sponsors} />
      ) : null}
      <ul className={styles.mvpList}>
        {mvp.candidates.map((candidate) => (
          <li
            key={candidate.playerId}
            style={{ "--school": schoolTint(candidate.schoolPrimaryColor) } as CSSProperties}
          >
            <span className={styles.mvpAvatar}>{candidate.initials}</span>
            <span className={styles.mvpCopy}>
              <strong>{candidate.displayName}</strong>
              <small>
                {candidate.schoolShortName}
                {candidate.jerseyNumber != null ? ` · #${candidate.jerseyNumber}` : ""}
              </small>
            </span>
            {revealed ? (
              <b className={styles.mvpPercent}>{candidate.percent}%</b>
            ) : (
              <button disabled={pending || !emailVerified} onClick={() => vote(candidate.playerId)} type="button">
                Vota
              </button>
            )}
          </li>
        ))}
      </ul>
      {error ? <p className={styles.note}>{error}</p> : null}
      {mvp.status === "CLOSED" ? (
        <ShareCardButton id={matchId} kind="mvp" text="MVP della partita · Leonessa Cup" userId={userId} />
      ) : null}
    </section>
  );
}
