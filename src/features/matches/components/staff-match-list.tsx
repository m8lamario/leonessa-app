"use client";

import Link from "next/link";
import type { Route } from "next";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { canTakeOverOfficialMatch, staffMatchSourceLabel } from "@/features/matches/lib/staff-console-mode";
import { Button, EmptyState, PageContainer, PageHeader } from "@/shared/components";

import styles from "./staff-console.module.css";

export type StaffMatchListItem = {
  id: string;
  status: string;
  managedBy: string;
  version: number;
  startAt: string;
  finishedAt: string | null;
  homeScore: number;
  awayScore: number;
  venue: string | null;
  homeTeam: { name: string };
  awayTeam: { name: string };
  canTakeOver: boolean;
  canReopen: boolean;
};

const STATUS_LABEL: Record<string, string> = {
  SCHEDULED: "In programma",
  LIVE: "In corso",
  FINISHED: "Finita",
  CANCELLED: "Annullata",
};

function formatKickoff(iso: string) {
  return new Intl.DateTimeFormat("it-IT", {
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Europe/Rome",
  }).format(new Date(iso));
}

export function StaffMatchList({ matches }: { matches: StaffMatchListItem[] }) {
  const router = useRouter();
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function takeOver(match: StaffMatchListItem) {
    setPendingId(match.id);
    setError(null);
    try {
      const response = await fetch(`/api/staff/matches/${match.id}/official`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          clientMutationId: crypto.randomUUID(),
          expectedVersion: match.version,
          kind: "TAKEOVER",
        }),
      });
      const data = (await response.json()) as { message?: string };
      if (!response.ok) {
        setError(data.message ?? "Impossibile prendere in carico.");
        return;
      }
      router.push(`/staff/match/${match.id}` as Route);
      router.refresh();
    } catch {
      setError("Rete non disponibile. Riprova.");
    } finally {
      setPendingId(null);
    }
  }

  return (
    <PageContainer>
      <PageHeader title="Console partite" description="Oggi, in corso e prossime di Leonessa Cup." />
      {error ? <p className={styles.banner}>{error}</p> : null}
      {matches.length === 0 ? (
        <EmptyState title="Nessuna partita" message="Non ci sono partite da seguire oggi." />
      ) : (
        <ul className={styles.list}>
          {matches.map((match) => (
            <li className={styles.card} key={match.id}>
              <p className={styles.meta}>
                {STATUS_LABEL[match.status] ?? match.status} · {formatKickoff(match.startAt)}
              </p>
              <h2>
                {match.homeTeam.name} {match.homeScore}–{match.awayScore} {match.awayTeam.name}
              </h2>
              <p className={styles.meta}>
                {staffMatchSourceLabel(match.managedBy)}
                {match.venue ? ` · ${match.venue}` : ""}
              </p>
              <div className={styles.actions}>
                {match.canTakeOver && canTakeOverOfficialMatch(match.managedBy) ? (
                  <Button
                    disabled={pendingId === match.id}
                    onClick={() => void takeOver(match)}
                    type="button"
                  >
                    {pendingId === match.id ? "Attendi…" : "Prendi in carico"}
                  </Button>
                ) : (
                  <Link className={styles.linkButton} href={`/staff/match/${match.id}` as Route}>
                    Apri console
                  </Link>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </PageContainer>
  );
}
