"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { Button, EmptyState, Input, PageContainer, PageHeader } from "@/shared/components";
import { maskEmail } from "@/features/team/lib/mask-email";

import styles from "./representative-roster.module.css";

type Member = {
  id: string;
  name: string;
  jerseyNumber: number | null;
  userId: string | null;
  isPlaceholder: boolean;
  isVerifiedPlayer: boolean;
  email: string | null;
};

type Pending = { id: string; userId: string; name: string; submittedAt: string };

const LINK_GENERIC_MESSAGE =
  "Se l'indirizzo corrisponde a un utente della tua scuola, la richiesta di verifica è stata inviata.";

export function RepresentativeRoster({
  teamName,
  schoolName,
  members,
  pending,
  rosterLocked = false,
}: {
  teamName: string;
  schoolName: string;
  members: Member[];
  pending: Pending[];
  rosterLocked?: boolean;
}) {
  const router = useRouter();
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [jersey, setJersey] = useState("");
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  const [linkEmail, setLinkEmail] = useState<Record<string, string>>({});

  async function post(url: string, body?: unknown) {
    setError(null);
    setOk(null);
    const response = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const data = (await response.json()) as { message?: string };
    if (!response.ok) {
      setError(data.message ?? "Operazione non riuscita.");
      return false;
    }
    router.refresh();
    return data.message ?? true;
  }

  return (
    <PageContainer>
      <PageHeader title={teamName} description={`Rosa ${schoolName} · Leonessa Cup`} />
      {error ? <p className={styles.banner}>{error}</p> : null}
      {ok ? <p className={styles.ok}>{ok}</p> : null}
      {rosterLocked ? (
        <p className={styles.banner}>
          Rosa ufficiale gestita su Piattaforma LCS / LegaCalcioStudenti. Puoi collegare gli
          account, ma non aggiungere o rimuovere giocatori.
        </p>
      ) : null}

      {rosterLocked ? null : (
      <section className={styles.section}>
        <h2>Aggiungi giocatore senza account</h2>
        <form
          className={styles.form}
          onSubmit={(event) => {
            event.preventDefault();
            setPendingId("add");
            void post("/api/representative/roster", {
              firstName,
              lastName,
              jerseyNumber: jersey ? Number(jersey) : null,
            }).then((done) => {
              if (done) {
                setFirstName("");
                setLastName("");
                setJersey("");
                setOk("Giocatore aggiunto. Collegalo a un account per richiedere la verifica.");
              }
              setPendingId(null);
            });
          }}
        >
          <Input
            name="firstName"
            onChange={(event) => setFirstName(event.target.value)}
            placeholder="Nome"
            required
            value={firstName}
          />
          <Input
            name="lastName"
            onChange={(event) => setLastName(event.target.value)}
            placeholder="Cognome"
            required
            value={lastName}
          />
          <Input
            inputMode="numeric"
            name="jersey"
            onChange={(event) => setJersey(event.target.value)}
            placeholder="Numero (opzionale)"
            value={jersey}
          />
          <Button disabled={pendingId === "add"} type="submit">
            Aggiungi
          </Button>
        </form>
      </section>
      )}

      <section className={styles.section}>
        <h2>Rosa</h2>
        {members.length === 0 ? (
          <EmptyState title="Rosa vuota" message="Aggiungi un giocatore per iniziare." />
        ) : (
          <ul className={styles.list}>
            {members.map((member) => (
              <li className={styles.card} key={member.id}>
                <p>
                  {member.jerseyNumber != null ? `#${member.jerseyNumber} ` : ""}
                  {member.name}
                </p>
                <p className={styles.meta}>
                  {member.isVerifiedPlayer
                    ? "Verificato"
                    : member.userId
                      ? "In attesa di verifica"
                      : "Senza account"}
                  {member.email ? ` · ${member.email}` : ""}
                </p>
                {member.isPlaceholder ? (
                  <div className={styles.row}>
                    <Input
                      autoComplete="email"
                      name={`link-email-${member.id}`}
                      onChange={(event) =>
                        setLinkEmail((current) => ({ ...current, [member.id]: event.target.value }))
                      }
                      placeholder="Email esatta dell'utente"
                      type="email"
                      value={linkEmail[member.id] ?? ""}
                    />
                    <Button
                      disabled={!linkEmail[member.id]?.trim() || pendingId === member.id}
                      onClick={() => {
                        const email = linkEmail[member.id]?.trim();
                        if (!email) return;
                        setPendingId(member.id);
                        void post(`/api/representative/roster/${member.id}/link`, { email }).then(
                          (done) => {
                            if (done) {
                              setOk(`${LINK_GENERIC_MESSAGE} (${maskEmail(email)})`);
                              setLinkEmail((current) => ({ ...current, [member.id]: "" }));
                            }
                            setPendingId(null);
                          },
                        );
                      }}
                      type="button"
                      variant="secondary"
                    >
                      Richiedi verifica
                    </Button>
                  </div>
                ) : null}
                {rosterLocked ? null : (
                <Button
                  disabled={pendingId === `rm-${member.id}`}
                  onClick={() => {
                    setPendingId(`rm-${member.id}`);
                    void post(`/api/representative/roster/${member.id}/remove`).then(() =>
                      setPendingId(null),
                    );
                  }}
                  type="button"
                  variant="danger"
                >
                  Rimuovi
                </Button>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      {pending.length > 0 ? (
        <section className={styles.section}>
          <h2>Richieste in coda</h2>
          <ul className={styles.list}>
            {pending.map((row) => (
              <li className={styles.card} key={row.id}>
                {row.name} — in attesa di organizer/admin
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </PageContainer>
  );
}
