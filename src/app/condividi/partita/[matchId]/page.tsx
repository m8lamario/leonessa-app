import type { Metadata } from "next";
import { notFound } from "next/navigation";

import {
  matchShareHeadline,
  matchShareMetaDescription,
  matchShareMetaTitle,
  matchShareOgTitle,
  matchSharePageNote,
  matchShareShowsScore,
} from "@/features/share/lib/share-card-domain";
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
    title: matchShareMetaTitle(match),
    description: matchShareMetaDescription(match),
    openGraph: {
      title: matchShareOgTitle(match),
      description: matchShareMetaDescription(match),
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
        {matchShareShowsScore(match.status) ? (
          <>
            {match.homeTeam} <span>{match.homeScore}</span>–<span>{match.awayScore}</span> {match.awayTeam}
          </>
        ) : (
          matchShareHeadline(match)
        )}
      </h1>
      <p className={styles.note}>{matchSharePageNote(match)}</p>
    </main>
  );
}
