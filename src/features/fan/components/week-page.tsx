"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { captureFanEvent } from "@/lib/analytics";
import { EmptyState, ErrorState, PageContainer } from "@/shared/components";
import { ShareCardButton } from "@/features/share/components";
import { SponsorCredit } from "@/features/sponsors";
import { shouldShowSponsorCredit } from "@/features/sponsors/lib/credit-visibility";
import type { PublishedSponsorDto } from "@/features/sponsors/lib/dto";

import { formatVoteCountdown } from "../lib/week-copy";
import type { GoalClipFanView } from "../server/goal-clip-service";
import type { WeeklyFanPageView } from "../server/weekly-service";
import { CandidateCard, PodiumRow, WinnerSticker } from "./candidate-card";
import { GoalClipSection } from "./goal-clip-section";
import { WeekPitch } from "./pitch";
import styles from "./week-page.module.css";

export function WeekPage({
  initial,
  goals,
  userId,
  sponsors = [],
}: {
  initial: WeeklyFanPageView;
  goals: GoalClipFanView | null;
  userId: string;
  sponsors?: PublishedSponsorDto[];
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [now, setNow] = useState<number | null>(null);
  const revealed = Boolean(initial.votedPlayerId) || initial.status === "CLOSED";
  const canVote = initial.status === "OPEN" && !initial.votedPlayerId && initial.emailVerified;
  const winner = initial.candidates.find((candidate) => candidate.playerId === initial.winnerPlayerId) ?? null;
  const podium = initial.candidates.filter((candidate) => candidate.playerId !== initial.winnerPlayerId).slice(0, 2);
  const showCredit = shouldShowSponsorCredit(initial.status, { hasWinner: Boolean(winner) });

  useEffect(() => {
    const first = window.setTimeout(() => setNow(Date.now()), 0);
    const tick = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(tick);
    };
  }, []);

  useEffect(() => {
    if (initial.status !== "OPEN") return;
    const refresh = () => {
      if (document.visibilityState !== "visible") return;
      router.refresh();
    };
    refresh();
    const timer = window.setInterval(refresh, 15_000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [initial.status, router]);

  async function vote(playerId: string) {
    if (pending || !canVote) return;
    setPending(true);
    setError(null);
    try {
      const response = await fetch("/api/fan/week/vote", {
        method: "POST",
        credentials: "same-origin",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ playerId }),
      });
      if (!response.ok) {
        const payload = (await response.json().catch(() => null)) as { message?: string } | null;
        throw new Error(payload?.message ?? "Voto non riuscito.");
      }
      captureFanEvent("weekly_vote_cast", { weekKey: initial.weekKey }, userId);
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Voto non riuscito.");
    } finally {
      setPending(false);
    }
  }

  return (
    <PageContainer className={styles.page}>
      <header className={styles.hero}>
        <p className={styles.kicker}>Leonessa Cup</p>
        <h1>
          <span>Giocatore</span>
          <span>della settimana</span>
        </h1>
        <p className={styles.weekLabel}>{initial.weekLabel}</p>
        {initial.status === "OPEN" ? (
          <p className={styles.countdown}>{now === null ? "\u00a0" : formatVoteCountdown(initial.closesAt, now)}</p>
        ) : null}
      </header>

      <div className={styles.live} aria-live="polite">
        {initial.status === "CLOSED" && initial.winnerPlayerId
          ? "Il giocatore della settimana è stato svelato."
          : revealed
            ? `Risultati aggiornati, ${initial.totalVotes} ${initial.totalVotes === 1 ? "voto" : "voti"}.`
            : null}
      </div>

      {initial.status === "AWAITING_ADMIN" ? (
        <>
          <EmptyState
            message="Le partite ci sono, ma i candidati arriveranno dall'admin."
            title="In attesa dell'admin"
          />
          {showCredit ? <SponsorCredit sponsors={sponsors} /> : null}
        </>
      ) : null}
      {initial.status === "EMPTY" || initial.status === "MISSING" ? (
        <EmptyState
          message="Nessun gol o assist questa settimana."
          title="Settimana senza shortlist"
        />
      ) : null}

      {error ? <ErrorState message={error} title="Voto non riuscito" /> : null}
      {!initial.emailVerified ? (
        <p className={styles.note}>Verifica l&apos;email per votare.</p>
      ) : null}

      {initial.status === "CLOSED" && winner ? (
        <>
          <WinnerSticker candidate={winner} />
          <SponsorCredit sponsors={sponsors} />
          <PodiumRow candidates={podium} />
          <WeekPitch candidates={initial.candidates} winnerPlayerId={initial.winnerPlayerId} />
          <ShareCardButton
            id={initial.weekKey}
            kind="week-player"
            text={`Giocatore della settimana · ${initial.weekLabel}`}
            userId={userId}
          />
        </>
      ) : initial.candidates.length > 0 ? (
        <>
          {showCredit ? <SponsorCredit sponsors={sponsors} /> : null}
          <div className={styles.grid}>
            {initial.candidates.map((candidate) => (
              <CandidateCard
                canVote={canVote}
                candidate={candidate}
                key={candidate.playerId}
                onVote={vote}
                pending={pending}
                revealed={revealed}
                voted={initial.votedPlayerId === candidate.playerId}
              />
            ))}
          </div>
          <WeekPitch candidates={initial.candidates} winnerPlayerId={initial.winnerPlayerId} />
        </>
      ) : null}

      {goals ? (
        <GoalClipSection
          initial={goals}
          onVote={async (clipId) => {
            setPending(true);
            try {
              const response = await fetch("/api/fan/goals/vote", {
                method: "POST",
                credentials: "same-origin",
                headers: { "content-type": "application/json" },
                body: JSON.stringify({ clipId }),
              });
              if (!response.ok) {
                const payload = (await response.json().catch(() => null)) as { message?: string } | null;
                throw new Error(payload?.message ?? "Voto non riuscito.");
              }
              router.refresh();
            } finally {
              setPending(false);
            }
          }}
          pending={pending}
          userId={userId}
        />
      ) : null}

      {initial.previousClosed?.winnerPlayerId ? (
        <section className={styles.previous} aria-label="Settimana scorsa">
          <h2>Settimana scorsa: vincitore</h2>
          {initial.previousClosed.candidates
            .filter((candidate) => candidate.playerId === initial.previousClosed?.winnerPlayerId)
            .map((candidate) => (
              <WinnerSticker candidate={candidate} key={candidate.playerId} />
            ))}
          <WeekPitch
            candidates={initial.previousClosed.candidates}
            title="Squadra della settimana scorsa"
            winnerPlayerId={initial.previousClosed.winnerPlayerId}
          />
        </section>
      ) : null}
    </PageContainer>
  );
}
