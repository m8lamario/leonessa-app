"use client";

import Link from "next/link";
import type { Route } from "next";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { Button, EmptyState, PageContainer, PageHeader } from "@/shared/components";

import styles from "./verifications-panel.module.css";

export type PendingApplicationRow = {
  id: string;
  teamId: string;
  kind: "PLAYER" | "STAFF";
  submittedAt: string;
  userName: string;
  teamName: string;
  schoolShortName: string;
};

export type VerifiedPlayerRow = {
  id: string;
  teamId: string;
  userName: string;
  teamName: string;
  schoolShortName: string;
  jerseyNumber: number | null;
};

function kindLabel(kind: "PLAYER" | "STAFF") {
  return kind === "PLAYER" ? "Giocatore" : "Staff";
}

export function VerificationsPanel({
  competitionName,
  pending,
  verified,
}: {
  competitionName: string;
  pending: PendingApplicationRow[];
  verified: VerifiedPlayerRow[];
}) {
  const router = useRouter();
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);

  async function post(url: string, body?: unknown) {
    setPendingId(url);
    setError(null);
    setOk(null);
    try {
      const response = await fetch(url, {
        method: "POST",
        credentials: "same-origin",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body ?? {}),
      });
      const payload = (await response.json().catch(() => null)) as { message?: string } | null;
      if (!response.ok) {
        throw new Error(payload?.message ?? "Operazione non riuscita.");
      }
      setOk("Aggiornato.");
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Operazione non riuscita.");
    } finally {
      setPendingId(null);
    }
  }

  return (
    <PageContainer className={styles.page}>
      <PageHeader
        eyebrow="Control Center"
        title="Verifiche"
        description={`Candidature e giocatori verificati di ${competitionName}. Il rappresentante di scuola non approva.`}
      />
      <p>
        <Link href={"/admin" as Route}>Torna al pannello</Link>
      </p>

      <section className={styles.card}>
        <h2>In attesa</h2>
        {pending.length === 0 ? (
          <EmptyState title="Nessuna candidatura" message="Non ci sono richieste da rivedere." />
        ) : (
          <ul className={styles.list}>
            {pending.map((row) => (
              <li key={row.id} className={styles.row}>
                <div>
                  <strong>{row.userName}</strong>
                  <span>
                    {kindLabel(row.kind)} · {row.schoolShortName} · {row.teamName}
                  </span>
                </div>
                <div className={styles.actions}>
                  <Button
                    disabled={pendingId !== null}
                    onClick={() =>
                      void post(`/api/teams/${row.teamId}/applications/${row.id}/review`, {
                        decision: "APPROVE",
                      })
                    }
                  >
                    Approva
                  </Button>
                  <Button
                    variant="danger"
                    disabled={pendingId !== null}
                    onClick={() =>
                      void post(`/api/teams/${row.teamId}/applications/${row.id}/review`, {
                        decision: "REJECT",
                      })
                    }
                  >
                    Rifiuta
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className={styles.card}>
        <h2>Giocatori verificati</h2>
        {verified.length === 0 ? (
          <EmptyState title="Nessun verificato" message="Non ci sono giocatori verificati in questo torneo." />
        ) : (
          <ul className={styles.list}>
            {verified.map((row) => (
              <li key={row.id} className={styles.row}>
                <div>
                  <strong>{row.userName}</strong>
                  <span>
                    {row.schoolShortName} · {row.teamName}
                    {row.jerseyNumber != null ? ` · #${row.jerseyNumber}` : ""}
                  </span>
                </div>
                <Button
                  variant="danger"
                  disabled={pendingId !== null}
                  onClick={() => {
                    if (
                      typeof window !== "undefined" &&
                      !window.confirm(`Revocare la verifica di ${row.userName}?`)
                    ) {
                      return;
                    }
                    void post(`/api/teams/${row.teamId}/applications/${row.id}/revoke`);
                  }}
                >
                  Revoca verifica
                </Button>
              </li>
            ))}
          </ul>
        )}
      </section>

      {error ? <p className={styles.error}>{error}</p> : null}
      {ok ? <p className={styles.ok}>{ok}</p> : null}
    </PageContainer>
  );
}
