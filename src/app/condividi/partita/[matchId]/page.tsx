import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { getPublicMatchShare } from "@/features/share/server/share-card-service";

import styles from "./public-match.module.css";

export const dynamic = "force-dynamic";

type PageProps = { params: Promise<{ matchId: string }> };

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { matchId } = await params;
  const match = await getPublicMatchShare(matchId);
  if (!match) {
    return { title: "Partita | Leonessa Cup" };
  }
  return {
    title: `${match.homeTeam}–${match.awayTeam} | ${match.competition}`,
    description: `Risultato ${match.homeScore}–${match.awayScore} · ${match.competition}`,
    openGraph: {
      title: `${match.homeTeam} ${match.homeScore}–${match.awayScore} ${match.awayTeam}`,
      description: match.competition,
    },
  };
}

export default async function PublicMatchSharePage({ params }: PageProps) {
  const { matchId } = await params;
  const match = await getPublicMatchShare(matchId);
  if (!match) {
    notFound();
  }

  return (
    <main className={styles.page}>
      <p className={styles.kicker}>{match.competition}</p>
      <h1>
        {match.homeTeam} <span>{match.homeScore}</span>–<span>{match.awayScore}</span> {match.awayTeam}
      </h1>
      <p className={styles.note}>Leonessa Cup · risultato ufficiale</p>
    </main>
  );
}
