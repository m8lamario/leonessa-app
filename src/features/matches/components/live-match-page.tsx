"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { ArrowLeft, Radio } from "lucide-react";

import { LiveMvpPanel } from "@/features/fan/components/live-mvp-panel";
import { LiveSupportBar } from "@/features/fan/components/live-support-bar";
import type { LiveMvpView, LiveSupportView } from "@/features/fan/server/live-fan-service";
import { MatchFollowButton } from "@/features/notifications";
import { ShareCardButton } from "@/features/share/components";
import { SponsorStrip } from "@/features/sponsors";
import type { PublishedSponsorDto } from "@/features/sponsors/lib/dto";
import { PageContainer } from "@/shared/components";
import type { LiveMatchView } from "../server/live-service";
import styles from "./live-match-page.module.css";

const statusLabel: Record<LiveMatchView["status"], string> = {
  SCHEDULED: "In programma",
  LIVE: "LIVE",
  FINISHED: "Terminata",
  CANCELLED: "Cancellata",
};

export function LiveMatchPage({
  match,
  support,
  mvp,
  emailVerified,
  userId,
  liveSponsors = [],
  mvpSponsors = [],
}: {
  match: LiveMatchView;
  support: LiveSupportView | null;
  mvp: LiveMvpView;
  emailVerified: boolean;
  userId: string;
  liveSponsors?: PublishedSponsorDto[];
  mvpSponsors?: PublishedSponsorDto[];
}) {
  const isLive = match.status === "LIVE";
  const mvpOpen = mvp.status === "OPEN";
  const router = useRouter();

  useEffect(() => {
    if (!isLive && !mvpOpen) return;
    const refresh = () => {
      if (document.visibilityState !== "visible") return;
      router.refresh();
    };
    refresh();
    const timer = window.setInterval(refresh, 15_000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [isLive, mvpOpen, router]);

  return (
    <PageContainer className={styles.page}>
      <div className={styles.masthead}>
        <header className={styles.header}>
          <Link className={styles.back} href="/dashboard" transitionTypes={["nav-back"]}>
            <ArrowLeft size={18} aria-hidden="true" /> Dashboard
          </Link>
          <span className={isLive ? styles.liveBadge : styles.statusBadge}>
            {isLive && <Radio size={14} aria-hidden="true" />}
            {statusLabel[match.status]}
          </span>
        </header>
        {liveSponsors.length > 0 ? (
          <SponsorStrip className={styles.liveStrip} sponsors={liveSponsors} />
        ) : null}
      </div>

      <MatchFollowButton
        matchId={match.id}
        status={match.status}
        startAt={match.startAt}
        initialFollowing={match.following}
        onLivePage
      />

      {support && match.status === "SCHEDULED" ? (
        <LiveSupportBar emailVerified={emailVerified} matchId={match.id} support={support} userId={userId} />
      ) : null}

      {match.status === "FINISHED" ? (
        <ShareCardButton
          id={match.id}
          kind="match"
          text={`${match.homeTeam} ${match.homeScore}–${match.awayScore} ${match.awayTeam} · Leonessa Cup`}
        />
      ) : null}

      <section className={styles.scoreboard} aria-label="Risultato">
        <div className={styles.team}>
          <strong>{match.homeTeam}</strong>
          <b>{match.homeScore}</b>
        </div>
        <span className={styles.vs}>–</span>
        <div className={styles.team}>
          <strong>{match.awayTeam}</strong>
          <b>{match.awayScore}</b>
        </div>
      </section>

      <dl className={styles.meta}>
        <div>
          <dt>Quando</dt>
          <dd>{match.schedule}</dd>
        </div>
        <div>
          <dt>Dove</dt>
          <dd>{match.venue}</dd>
        </div>
      </dl>

      {match.status === "FINISHED" ? (
        <LiveMvpPanel
          emailVerified={emailVerified}
          matchId={match.id}
          mvp={mvp}
          sponsors={mvpSponsors}
          userId={userId}
        />
      ) : null}

      <section className={styles.events} aria-labelledby="events-title">
        <h2 id="events-title">Cronaca</h2>
        {match.events.length === 0 ? (
          <p className={styles.empty}>Nessun evento ancora.</p>
        ) : (
          <ul>
            {match.events.map((event) => (
              <li key={event.id}>
                <span>{event.minute}&apos;</span>
                <strong>{event.type.replaceAll("_", " ")}</strong>
                {event.playerName ? <em>{event.playerName}</em> : null}
              </li>
            ))}
          </ul>
        )}
      </section>
    </PageContainer>
  );
}
