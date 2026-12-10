"use client";

import Link from "next/link";
import type { Route } from "next";

import { EmptyState, PageContainer } from "@/shared/components";
import { ShareCardButton } from "@/features/share/components";

import type { PredictionsPageData } from "../types";
import { MatchPredictionCard } from "./match-prediction-card";
import styles from "../predictions.module.css";

type PredictionsPageProps = {
  data: PredictionsPageData;
  userId: string;
};

function resultLabel(status: PredictionsPageData["lastMatchday"][number]["status"]) {
  if (status === "SETTLED_CORRECT") return "Pronostico corretto";
  if (status === "SETTLED_WRONG") return "Pronostico errato";
  if (status === "VOID") return "Pareggio: pronostico annullato";
  if (status === "NONE") return "Non hai pronosticato";
  return "In attesa di liquidazione";
}

export function PredictionsPage({ data, userId }: PredictionsPageProps) {
  return (
    <PageContainer className={styles.page}>
      <header className={styles.header}>
        <div>
          <p className={styles.kicker}>Gioco</p>
          <h1>Pronostici</h1>
        </div>
        <nav className={styles.nav} aria-label="Pronostici">
          <Link className={styles.navLink} href={"/pronostici/classifica" as Route}>
            Classifica
          </Link>
        </nav>
      </header>

      <section aria-labelledby="open-title">
        <div className={styles.sectionHeading}>
          <div>
            <p className={styles.kicker}>Aperti</p>
            <h2 id="open-title">Partite della Coppa</h2>
          </div>
        </div>
        {data.openMatches.length === 0 ? (
          <EmptyState title="Nessuna partita aperta" message="Torna quando ci sarà il prossimo turno." />
        ) : (
          <div className={styles.list}>
            {data.openMatches.map((prediction) => (
              <MatchPredictionCard key={prediction.matchId} prediction={prediction} userId={userId} />
            ))}
          </div>
        )}
      </section>

      {data.lastMatchday.length > 0 ? (
        <section aria-labelledby="last-title">
          <div className={styles.sectionHeading}>
            <div>
              <p className={styles.kicker}>Ultima giornata</p>
              <h2 id="last-title">Esiti</h2>
            </div>
          </div>
          <div className={styles.list}>
            {data.lastMatchday.map((match) => (
              <article className={styles.resultCard} key={match.matchId}>
                <div className={styles.score}>
                  <span>
                    {match.homeTeam} {match.homeScore}–{match.awayScore} {match.awayTeam}
                  </span>
                </div>
                <p className={styles.outcome}>{resultLabel(match.status)}</p>
                <ShareCardButton
                  id={match.matchId}
                  kind="match"
                  text={`${match.homeTeam} ${match.homeScore}–${match.awayScore} ${match.awayTeam} · Leonessa Cup`}
                  userId={userId}
                />
              </article>
            ))}
          </div>
        </section>
      ) : null}
    </PageContainer>
  );
}
