import type { Metadata } from "next";
import Image from "next/image";
import { notFound } from "next/navigation";

import { shareCardPublicHeadline } from "@/features/share/lib/share-card-domain";
import { getPublicMvpShare } from "@/features/share/server/share-card-service";

import styles from "../../partita/[matchId]/public-match.module.css";

export const dynamic = "force-dynamic";

type PageProps = { params: Promise<{ matchId: string }> };

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { matchId } = await params;
  const card = await getPublicMvpShare(matchId);
  return { title: card ? `MVP ${shareCardPublicHeadline(card)}` : "MVP della partita" };
}

export default async function PublicMvpSharePage({ params }: PageProps) {
  const { matchId } = await params;
  const card = await getPublicMvpShare(matchId);
  if (!card) notFound();
  return (
    <main className={styles.page}>
      <p className={styles.kicker}>MVP della partita</p>
      <div className={styles.ogFrame}>
        <Image
          alt=""
          height={630}
          src={`/condividi/mvp/${encodeURIComponent(matchId)}/opengraph-image`}
          unoptimized
          width={1200}
        />
      </div>
      <h1>
        {card.displayLabel?.trim() ? (
          shareCardPublicHeadline(card)
        ) : (
          <>
            {card.initials} {card.jerseyNumber != null ? <span>#{card.jerseyNumber}</span> : null}
          </>
        )}
      </h1>
      <p className={styles.note}>
        {card.schoolShortName} · {card.homeTeam} – {card.awayTeam}
      </p>
      <a className={styles.cta} href="/login">
        Scarica l&apos;app / Vota anche tu
      </a>
    </main>
  );
}
