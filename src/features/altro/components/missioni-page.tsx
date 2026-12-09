"use client";

import { m } from "framer-motion";
import { useRouter } from "next/navigation";
import { useState } from "react";

import type { DailyChallengeView } from "@/features/challenges/lib/daily-challenge-domain";
import { captureFanEvent } from "@/lib/analytics";
import { EmptyState, PageContainer } from "@/shared/components";

import styles from "../altro.module.css";
import type { HubMission } from "../types";
import { HubProgress } from "./hub-progress";
import { HubSubheader } from "./hub-subheader";

type MissioniPageProps = {
  active: HubMission[];
  completed: HubMission[];
  today?: DailyChallengeView[];
  userId?: string;
};

const reveal = { duration: 0.24, ease: "easeOut" as const };

function MissionCard({ mission, completed = false }: { mission: HubMission; completed?: boolean }) {
  return (
    <article className={styles.missionCard}>
      <div className={styles.cardTopline}>
        <span className={styles.status}>{mission.statusLabel}</span>
        <strong className={styles.reward}>+{mission.reward} LP</strong>
      </div>
      <h3>{mission.title}</h3>
      <p>{mission.description}</p>
      {completed ? (
        mission.completedAt ? (
          <p className={styles.meta}>Completata il {mission.completedAt}</p>
        ) : null
      ) : (
        <HubProgress
          label={`Progresso missione ${mission.title}`}
          percent={mission.progress > 0 ? Math.min(100, mission.progress) : 0}
          currentLabel={mission.progress > 0 ? `Progresso ${mission.progress}` : mission.statusLabel}
        />
      )}
    </article>
  );
}

function TodayChallenges({ challenges, userId }: { challenges: DailyChallengeView[]; userId?: string }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const checkin = challenges.find((item) => item.slug === "checkin");

  async function claimCheckIn() {
    if (!checkin || checkin.claimed || pending) return;
    setPending(true);
    setMessage(null);
    try {
      const response = await fetch("/api/challenges/daily/check-in", {
        method: "POST",
        credentials: "same-origin",
      });
      const body = (await response.json()) as { result?: { applied?: boolean }; message?: string };
      if (!response.ok) {
        setMessage(body.message ?? "Check-in non riuscito.");
        return;
      }
      if (body.result?.applied) {
        captureFanEvent("daily_challenge_completed", { slug: "checkin" }, userId);
      }
      router.refresh();
    } catch {
      setMessage("Check-in non riuscito. Riprova.");
    } finally {
      setPending(false);
    }
  }

  return (
    <m.section
      aria-labelledby="today-challenges-title"
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={reveal}
    >
      <div className={styles.sectionHeading}>
        <div>
          <p className={styles.kicker}>Oggi</p>
          <h2 id="today-challenges-title">Sfide del giorno</h2>
        </div>
      </div>
      <div className={styles.cardList}>
        {challenges.map((challenge) => (
          <article className={styles.missionCard} key={challenge.slug}>
            <div className={styles.cardTopline}>
              <span className={styles.status}>{challenge.claimed ? "Completata" : "Disponibile"}</span>
              <strong className={styles.reward}>
                {challenge.rewardLp > 0 ? `+${challenge.rewardLp} LP` : `+${challenge.rewardXp} XP`}
              </strong>
            </div>
            <h3>{challenge.title}</h3>
            <p>{challenge.description}</p>
            {challenge.slug === "checkin" && !challenge.claimed ? (
              <button
                className={styles.primaryButton}
                disabled={pending}
                onClick={() => void claimCheckIn()}
                type="button"
              >
                {pending ? "Check-in..." : "Fai il check-in"}
              </button>
            ) : null}
            {challenge.slug === "prediction" && !challenge.claimed ? (
              <p className={styles.meta}>Si accredita al primo pronostico di oggi.</p>
            ) : null}
          </article>
        ))}
      </div>
      {message ? <p className={styles.meta}>{message}</p> : null}
    </m.section>
  );
}

export function MissioniPage({ active, completed, today = [], userId }: MissioniPageProps) {
  return (
    <PageContainer className={styles.page}>
      <HubSubheader
        kicker="Guadagna LP"
        lead="Le missioni già assegnate al tuo account, con progresso e ricompensa."
        title="Missioni"
      />
      <div className={styles.content}>
        {today.length > 0 ? <TodayChallenges challenges={today} userId={userId} /> : null}
        <m.section
          aria-labelledby="active-missions-title"
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={reveal}
        >
          <div className={styles.sectionHeading}>
            <div>
              <p className={styles.kicker}>In corso</p>
              <h2 id="active-missions-title">Missioni attive</h2>
            </div>
          </div>
          {active.length === 0 ? (
            <EmptyState
              title="Nessuna missione attiva"
              message="Quando avrai missioni da completare le troverai qui."
            />
          ) : (
            <div className={styles.cardList}>
              {active.map((mission) => (
                <MissionCard key={mission.id} mission={mission} />
              ))}
            </div>
          )}
        </m.section>

        <section aria-labelledby="completed-missions-title">
          <div className={styles.sectionHeading}>
            <div>
              <p className={styles.kicker}>Percorso</p>
              <h2 id="completed-missions-title">Completate</h2>
            </div>
          </div>
          {completed.length === 0 ? (
            <EmptyState
              title="Nessuna missione completata"
              message="Le missioni concluse compariranno in questa lista."
            />
          ) : (
            <div className={styles.cardList}>
              {completed.map((mission) => (
                <MissionCard completed key={mission.id} mission={mission} />
              ))}
            </div>
          )}
        </section>
      </div>
    </PageContainer>
  );
}
