"use client";

import Link from "next/link";
import type { Route } from "next";
import { useRouter } from "next/navigation";

import { EmptyState, PageContainer } from "@/shared/components";
import { selection as hapticSelection } from "@/shared/lib/haptics";

import { formatLeaderboardPositionDetail } from "../lib/prediction-domain";
import type { PredictionLeaderboard, PredictionLeaderboardScope } from "../types";
import styles from "../predictions.module.css";

const TABS: Array<{ id: PredictionLeaderboardScope; label: string }> = [
  { id: "general", label: "Generale" },
  { id: "school", label: "La mia scuola" },
  { id: "friends", label: "Amici" },
];

type PredictionsLeaderboardProps = {
  data: PredictionLeaderboard;
};

export function PredictionsLeaderboard({ data }: PredictionsLeaderboardProps) {
  const router = useRouter();

  function setScope(scope: PredictionLeaderboardScope) {
    if (scope === data.scope) return;
    void hapticSelection();
    const href = scope === "general" ? "/pronostici/classifica" : `/pronostici/classifica?scope=${scope}`;
    router.replace(href as Route, { scroll: false });
  }

  const emptyFriends = data.scope === "friends" && data.emptyReason === "no_friends";
  const emptySchool = data.scope === "school" && data.emptyReason === "no_school";

  return (
    <PageContainer className={styles.page}>
      <header className={styles.header}>
        <div>
          <p className={styles.kicker}>Pronostici</p>
          <h1>Classifica</h1>
        </div>
        <nav className={styles.nav}>
          <Link className={styles.navLink} href={"/pronostici" as Route}>
            Pronostici
          </Link>
        </nav>
      </header>

      <div className={styles.tabs} role="tablist" aria-label="Ambito classifica">
        {TABS.map((tab) => {
          const selected = data.scope === tab.id;
          return (
            <button
              aria-selected={selected}
              className={selected ? styles.tabActive : undefined}
              key={tab.id}
              onClick={() => setScope(tab.id)}
              role="tab"
              type="button"
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {emptyFriends ? (
        <EmptyState
          action={
            <Link className={styles.navLink} href={"/altro/esplora?categoria=persone" as Route}>
              Trova persone
            </Link>
          }
          message="Segui qualcuno per vedere la classifica amici."
          title="Nessun amico seguito"
        />
      ) : emptySchool ? (
        <EmptyState message="Associa una scuola al profilo per questa classifica." title="Nessuna scuola" />
      ) : data.entries.length === 0 ? (
        <EmptyState message="I pronostici corretti compariranno qui dopo le prime partite." title="Nessuna classifica" />
      ) : (
        <ol className={styles.list}>
          {data.entries.map((entry) => (
            <li key={entry.id}>
              <Link
                className={entry.isCurrentUser ? `${styles.row} ${styles.current}` : styles.row}
                href={`/u/${entry.id}` as Route}
              >
                <span className={styles.rank}>#{entry.rank}</span>
                <span className={styles.copy}>
                  <strong>{entry.name}</strong>
                  <small>{entry.school}</small>
                </span>
                <strong className={styles.points}>{entry.correct}</strong>
              </Link>
            </li>
          ))}
        </ol>
      )}

      {data.currentUser ? (
        <aside className={styles.sticky} aria-label="La tua posizione">
          <span>La tua posizione</span>
          <strong>
            {formatLeaderboardPositionDetail(data.currentUser.correct, data.currentUser.rank)}
          </strong>
        </aside>
      ) : null}
    </PageContainer>
  );
}
