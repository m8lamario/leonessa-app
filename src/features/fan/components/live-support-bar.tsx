"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { captureFanEvent } from "@/lib/analytics";
import type { LiveSupportView } from "../server/live-fan-service";
import styles from "./live-fan.module.css";

export function LiveSupportBar({
  matchId,
  support,
  emailVerified,
  userId,
}: {
  matchId: string;
  support: LiveSupportView;
  emailVerified: boolean;
  userId: string;
}) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [choice, setChoice] = useState(support.choice);

  async function vote(next: "HOME" | "AWAY") {
    if (pending || choice || !support.open || !emailVerified) return;
    setPending(true);
    setError(null);
    try {
      const response = await fetch("/api/fan/support", {
        method: "POST",
        credentials: "same-origin",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ matchId, choice: next }),
      });
      if (!response.ok) {
        const payload = (await response.json().catch(() => null)) as { message?: string } | null;
        throw new Error(payload?.message ?? "Scelta non riuscita.");
      }
      setChoice(next);
      // Aggiorna percentuali e conteggio dal server.
      router.refresh();
      captureFanEvent("support_choice", { choice: next }, userId);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Scelta non riuscita.");
    } finally {
      setPending(false);
    }
  }

  return (
    <section className={styles.panel} aria-label="Chi vince?">
      <p className={styles.kicker}>Prima del fischio</p>
      <h2>Chi vince?</h2>
      <div className={styles.supportSides}>
        <span className={styles.sigle}>
          {support.home.shortName}
          <small>{support.home.name}</small>
        </span>
        <span className={styles.percentBig}>{support.home.percent}%</span>
        <span className={styles.percentBig}>{support.away.percent}%</span>
        <span className={styles.sigle}>
          {support.away.shortName}
          <small>{support.away.name}</small>
        </span>
      </div>
      <div className={styles.supportTrack} aria-hidden="true">
        <span className={styles.homeFill} style={{ width: `${support.home.percent}%`, background: support.home.color }} />
        <span className={styles.awayFill} style={{ width: `${support.away.percent}%`, background: support.away.color }} />
      </div>
      <p className={styles.note}>{support.total} voti</p>
      {support.open && !choice ? (
        <div className={styles.actions}>
          <button
            disabled={pending || !emailVerified}
            onClick={() => vote("HOME")}
            style={{ background: support.home.color }}
            type="button"
          >
            {support.home.shortName}
          </button>
          <button
            disabled={pending || !emailVerified}
            onClick={() => vote("AWAY")}
            style={{ background: support.away.color }}
            type="button"
          >
            {support.away.shortName}
          </button>
        </div>
      ) : (
        <>
          {choice ? <p className={styles.choiceNote}>La tua scelta</p> : null}
          <div className={styles.actions}>
            <button className={choice === "HOME" ? styles.chosen : undefined} disabled type="button" style={{ background: support.home.color }}>
              {choice === "HOME" ? "✓ " : ""}
              {support.home.shortName}
            </button>
            <button className={choice === "AWAY" ? styles.chosen : undefined} disabled type="button" style={{ background: support.away.color }}>
              {choice === "AWAY" ? "✓ " : ""}
              {support.away.shortName}
            </button>
          </div>
        </>
      )}
      {error ? <p className={styles.note}>{error}</p> : null}
    </section>
  );
}
