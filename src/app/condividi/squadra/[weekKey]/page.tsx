import type { Metadata } from "next";
import Image from "next/image";
import { notFound } from "next/navigation";

import { getPublicTeamWeekShare } from "@/features/share/server/share-card-service";

import styles from "../../partita/[matchId]/public-match.module.css";

export const dynamic = "force-dynamic";

type PageProps = { params: Promise<{ weekKey: string }> };

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { weekKey } = await params;
  const card = await getPublicTeamWeekShare(decodeURIComponent(weekKey));
  return { title: card ? `Squadra della settimana · ${card.weekLabel}` : "Squadra della settimana" };
}

export default async function PublicTeamWeekSharePage({ params }: PageProps) {
  const { weekKey } = await params;
  const decoded = decodeURIComponent(weekKey);
  const card = await getPublicTeamWeekShare(decoded);
  if (!card) notFound();
  return (
    <main className={styles.page}>
      <p className={styles.kicker}>Squadra della settimana</p>
      <div className={styles.ogFrame}>
        <Image
          alt=""
          height={630}
          src={`/condividi/squadra/${encodeURIComponent(decoded)}/opengraph-image`}
          unoptimized
          width={1200}
        />
      </div>
      <h1>{card.weekLabel}</h1>
      <p className={styles.note}>
        {card.players
          .map((player) => `${player.initials}${player.jerseyNumber != null ? ` #${player.jerseyNumber}` : ""}`)
          .join(" · ")}
      </p>
      <a className={styles.cta} href="/login">
        Scarica l&apos;app / Vota anche tu
      </a>
    </main>
  );
}
