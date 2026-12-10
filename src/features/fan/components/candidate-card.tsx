"use client";

import { m, useReducedMotion } from "framer-motion";
import type { CSSProperties } from "react";

import { schoolTint } from "../lib/school-color";
import type { WeeklyCandidateView } from "../server/weekly-service";
import styles from "./candidate-card.module.css";

const CONFETTI = Array.from({ length: 24 }, (_, index) => index);

function CardStats({ candidate }: { candidate: WeeklyCandidateView }) {
  return (
    <div className={styles.stats}>
      {candidate.goals > 0 ? (
        <span className={styles.stat}>
          <i className={styles.iconBall} aria-hidden="true" />
          {candidate.goals} gol
        </span>
      ) : null}
      {candidate.assists > 0 ? (
        <span className={styles.stat}>
          <i className={styles.iconBoot} aria-hidden="true" />
          {candidate.assists} assist
        </span>
      ) : null}
      {candidate.yellowCards > 0 ? (
        <span className={styles.stat}>
          <i className={styles.iconCard} aria-hidden="true" />
          {candidate.yellowCards}
        </span>
      ) : null}
      {candidate.redCards > 0 ? (
        <span className={styles.stat}>
          <i className={`${styles.iconCard} ${styles.iconCardRed}`} aria-hidden="true" />
          {candidate.redCards}
        </span>
      ) : null}
    </div>
  );
}

export function CandidateCard({
  candidate,
  voted,
  canVote,
  pending,
  revealed,
  onVote,
}: {
  candidate: WeeklyCandidateView;
  voted: boolean;
  canVote: boolean;
  pending: boolean;
  revealed: boolean;
  onVote: (playerId: string) => void;
}) {
  const reduce = useReducedMotion();
  const tint = schoolTint(candidate.schoolPrimaryColor);
  return (
    <article
      className={`${styles.card} ${voted ? styles.cardMine : ""}`}
      style={{ "--school": tint } as CSSProperties}
    >
      {candidate.jerseyNumber != null ? (
        <p className={styles.jerseyGhost} aria-hidden="true">
          {candidate.jerseyNumber}
        </p>
      ) : null}
      {voted ? <span className={styles.stamp}>IL TUO VOTO</span> : null}
      <span className={styles.avatar} aria-hidden="true">
        {candidate.initials}
      </span>
      <h2 className={styles.name}>{candidate.displayName}</h2>
      <span className={styles.school}>{candidate.schoolShortName}</span>
      <CardStats candidate={candidate} />
      {revealed ? (
        <div className={styles.barWrap}>
          <span className={styles.barTrack}>
            <m.span
              className={styles.barFill}
              initial={reduce ? false : { width: 0 }}
              animate={{ width: `${candidate.percent}%` }}
              transition={{ duration: reduce ? 0 : 0.6 }}
            />
          </span>
          <span className={styles.percent}>{candidate.percent}%</span>
        </div>
      ) : (
        <button
          className={styles.vote}
          disabled={!canVote || pending}
          onClick={() => onVote(candidate.playerId)}
          type="button"
        >
          Vota
        </button>
      )}
    </article>
  );
}

export function WinnerSticker({ candidate }: { candidate: WeeklyCandidateView }) {
  const reduce = useReducedMotion();
  const tint = schoolTint(candidate.schoolPrimaryColor);
  return (
    <article className={styles.sticker} style={{ "--school": tint } as CSSProperties}>
      {!reduce ? (
        <div className={styles.confetti} aria-hidden="true">
          {CONFETTI.map((piece) => (
            <span key={piece} />
          ))}
        </div>
      ) : null}
      <p className={styles.ribbon}>Giocatore della settimana</p>
      <svg className={styles.crown} viewBox="0 0 48 48" aria-hidden="true">
        <path
          d="M6 34 10 16l9 10 5-16 5 16 9-10 4 18H6Z"
          fill="currentColor"
        />
        <path d="M8 36h32v4H8z" fill="currentColor" />
        <circle cx="24" cy="12" fill="#fff" r="2.4" />
      </svg>
      <span className={styles.avatar}>{candidate.initials}</span>
      <h2 className={styles.stickerName}>{candidate.displayName}</h2>
      <div className={styles.stickerMeta}>
        <span className={styles.school}>{candidate.schoolShortName}</span>
        {candidate.jerseyNumber != null ? <span className={styles.school}>#{candidate.jerseyNumber}</span> : null}
      </div>
      <p className={styles.stickerPercent}>{candidate.percent}%</p>
    </article>
  );
}

export function PodiumRow({ candidates }: { candidates: WeeklyCandidateView[] }) {
  if (candidates.length === 0) return null;
  return (
    <ol className={styles.podium}>
      {candidates.map((candidate, index) => (
        <li className={styles.podiumCard} key={candidate.playerId}>
          <small>
            {index + 2}° · {candidate.schoolShortName}
            {candidate.jerseyNumber != null ? ` · #${candidate.jerseyNumber}` : ""}
          </small>
          <b>{candidate.displayName}</b>
          <span className={styles.percent}>{candidate.percent}%</span>
        </li>
      ))}
    </ol>
  );
}
