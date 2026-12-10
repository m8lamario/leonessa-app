"use client";

import { m, useReducedMotion } from "framer-motion";
import type { CSSProperties } from "react";

import { pitchPositions } from "../lib/pitch-layout";
import { schoolTint } from "../lib/school-color";
import type { WeeklyCandidateView } from "../server/weekly-service";
import styles from "./pitch.module.css";

export function WeekPitch({
  candidates,
  winnerPlayerId,
  title = "Squadra della settimana",
}: {
  candidates: WeeklyCandidateView[];
  winnerPlayerId: string | null;
  title?: string;
}) {
  const reduce = useReducedMotion();
  const spots = pitchPositions(candidates.map((candidate) => candidate.fantasyRole));

  return (
    <section className={styles.wrap} aria-label={title}>
      <h2 className={styles.heading}>{title}</h2>
      <div className={styles.stage}>
        <div className={styles.pitch}>
          <svg viewBox="0 0 100 140" aria-hidden="true">
            <rect
              fill="none"
              height="132"
              rx="4"
              stroke="rgba(244,247,255,0.45)"
              strokeWidth="1.2"
              width="84"
              x="8"
              y="4"
            />
            <line stroke="rgba(244,247,255,0.32)" strokeWidth="0.8" x1="8" x2="92" y1="70" y2="70" />
            <circle cx="50" cy="70" fill="none" r="12" stroke="rgba(244,247,255,0.38)" strokeWidth="0.8" />
            <rect fill="none" height="18" stroke="rgba(244,247,255,0.38)" strokeWidth="0.8" width="36" x="32" y="4" />
            <rect fill="none" height="18" stroke="rgba(244,247,255,0.38)" strokeWidth="0.8" width="36" x="32" y="118" />
          </svg>
          <div className={styles.tokens}>
            {candidates.map((candidate, index) => {
              const spot = spots[index] ?? { x: 50, y: 50 };
              const winner = candidate.playerId === winnerPlayerId;
              return (
                <m.div
                  animate={{ opacity: 1, y: 0 }}
                  className={winner ? `${styles.token} ${styles.tokenWinner}` : styles.token}
                  initial={reduce ? false : { opacity: 0, y: 28 }}
                  key={candidate.playerId}
                  style={
                    {
                      left: `${spot.x}%`,
                      top: `${spot.y}%`,
                      "--school": schoolTint(candidate.schoolPrimaryColor),
                    } as CSSProperties
                  }
                  title={candidate.displayName}
                  transition={{ delay: reduce ? 0 : index * 0.06, duration: reduce ? 0 : 0.32 }}
                >
                  <b>{candidate.initials}</b>
                  <small>{candidate.schoolShortName}</small>
                </m.div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
