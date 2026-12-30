import type { Metadata } from "next";
import Image from "next/image";
import { notFound } from "next/navigation";

import { shareCardPublicHeadline } from "@/features/share/lib/share-card-domain";
import { getPublicWeekPlayerShare } from "@/features/share/server/share-card-service";

import styles from "../../partita/[matchId]/public-match.module.css";

export const dynamic = "force-dynamic";

type PageProps = { params: Promise<{ weekKey: string }> };

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { weekKey } = await params;
  const card = await getPublicWeekPlayerShare(decodeURIComponent(weekKey));
  return {
    title: card
      ? `${shareCardPublicHeadline(card)} · Giocatore della settimana`
      : "Giocatore della settimana",
    description: card ? `${card.schoolShortName} · ${card.weekLabel}` : "Leonessa Cup",
  };
}

export default async function PublicWeekSharePage({ params }: PageProps) {
  const { weekKey } = await params;
  const decoded = decodeURIComponent(weekKey);
  const card = await getPublicWeekPlayerShare(decoded);
  if (!card) notFound();
  return (
    <main className={styles.page}>
      <p className={styles.kicker}>Giocatore della settimana</p>
      <div className={styles.ogFrame}>
        <Image
          alt=""
          height={630}
          src={`/condividi/settimana/${encodeURIComponent(decoded)}/opengraph-image`}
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
        {card.schoolShortName} · {card.weekLabel}
      </p>
      <a className={styles.cta} href="/login">
        Scarica l&apos;app / Vota anche tu
      </a>
    </main>
  );
}
