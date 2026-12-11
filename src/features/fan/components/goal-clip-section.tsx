"use client";

import { m, useReducedMotion } from "framer-motion";
import { useRef, useState } from "react";

import { captureFanEvent } from "@/lib/analytics";
import { ErrorState } from "@/shared/components";

import type { GoalClipFanView } from "../server/goal-clip-service";
import styles from "./goal-clip-section.module.css";

export function GoalClipSection({
  initial,
  userId,
  pending,
  onVote,
}: {
  initial: GoalClipFanView;
  userId: string;
  pending: boolean;
  onVote: (clipId: string) => Promise<void>;
}) {
  const reduce = useReducedMotion();
  const videos = useRef<Map<string, HTMLVideoElement>>(new Map());
  const [error, setError] = useState<string | null>(null);
  const revealed = Boolean(initial.votedClipId) || initial.status === "CLOSED";
  const canVote = initial.status === "OPEN" && !initial.votedClipId && initial.emailVerified;
  const winner = initial.clips.find((clip) => clip.isWinner) ?? null;
  const gridClips = initial.clips.filter((clip) => initial.status !== "CLOSED" || !clip.isWinner);

  function pauseOthers(exceptId: string) {
    for (const [id, node] of videos.current) {
      if (id !== exceptId) node.pause();
    }
  }

  async function vote(clipId: string) {
    if (pending || !canVote) return;
    setError(null);
    try {
      await onVote(clipId);
      captureFanEvent("goal_clip_vote", { weekKey: initial.weekKey }, userId);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Voto non riuscito.");
    }
  }

  return (
    <section className={styles.section} aria-labelledby="goal-week-title">
      <header className={styles.hero}>
        <p className={styles.kicker}>Leonessa Cup</p>
        <h2 id="goal-week-title">
          <span>Gol</span>
          <span>della settimana</span>
        </h2>
        <p className={styles.weekLabel}>{initial.weekLabel}</p>
      </header>

      <div className={styles.live} aria-live="polite">
        {initial.status === "CLOSED" && winner
          ? "Il gol della settimana è stato svelato."
          : revealed
            ? `Risultati aggiornati, ${initial.totalVotes} ${initial.totalVotes === 1 ? "voto" : "voti"}.`
            : null}
      </div>

      {error ? <ErrorState message={error} title="Voto non riuscito" /> : null}
      {!initial.emailVerified ? (
        <p className={styles.note}>Verifica l&apos;email per votare.</p>
      ) : null}
      {initial.status === "UPCOMING" ? (
        <p className={styles.note}>La votazione apre lunedì.</p>
      ) : null}

      {initial.status === "CLOSED" && winner ? (
        <article className={`${styles.card} ${styles.sticker}`}>
          <p className={styles.ribbon}>Gol della settimana</p>
          <ClipVideo
            clip={winner}
            onPlay={() => pauseOthers(winner.id)}
            register={(node) => {
              if (node) videos.current.set(winner.id, node);
              else videos.current.delete(winner.id);
            }}
          />
          {winner.title ? <h3 className={styles.title}>{winner.title}</h3> : null}
          <p className={styles.percent}>{winner.percent}%</p>
        </article>
      ) : null}

      {gridClips.length > 0 ? (
        <div className={styles.grid}>
          {gridClips.map((clip) => (
            <article
              className={`${styles.card} ${initial.votedClipId === clip.id ? styles.cardMine : ""}`}
              key={clip.id}
            >
              {initial.votedClipId === clip.id ? <span className={styles.stamp}>IL TUO VOTO</span> : null}
              <ClipVideo
                clip={clip}
                onPlay={() => pauseOthers(clip.id)}
                register={(node) => {
                  if (node) videos.current.set(clip.id, node);
                  else videos.current.delete(clip.id);
                }}
              />
              {clip.title ? <h3 className={styles.title}>{clip.title}</h3> : null}
              {clip.description ? <p className={styles.note}>{clip.description}</p> : null}
              {revealed ? (
                <div className={styles.barWrap}>
                  <span className={styles.barTrack}>
                    <m.span
                      className={styles.barFill}
                      initial={reduce ? false : { width: 0 }}
                      animate={{ width: `${clip.percent}%` }}
                      transition={{ duration: reduce ? 0 : 0.6 }}
                    />
                  </span>
                  <span className={styles.percent}>{clip.percent}%</span>
                </div>
              ) : (
                <button
                  className={styles.vote}
                  disabled={!canVote || pending}
                  onClick={() => void vote(clip.id)}
                  type="button"
                >
                  Vota
                </button>
              )}
            </article>
          ))}
        </div>
      ) : null}
    </section>
  );
}

function ClipVideo({
  clip,
  onPlay,
  register,
}: {
  clip: GoalClipFanView["clips"][number];
  onPlay: () => void;
  register: (node: HTMLVideoElement | null) => void;
}) {
  return (
    <video
      aria-label={clip.title ?? "Clip gol della settimana"}
      className={styles.video}
      controls
      onPlay={onPlay}
      playsInline
      poster={clip.posterUrl ?? undefined}
      preload="none"
      ref={register}
      src={clip.secureUrl}
    />
  );
}
