"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { Button, EmptyState, Input, PageContainer, PageHeader } from "@/shared/components";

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

type SchoolUser = { id: string; name: string; email: string };

type Pending = { id: string; userId: string; name: string; submittedAt: string };

export function RepresentativeRoster({
  teamName,
  schoolName,
  members,
  schoolUsers,
  pending,
}: {
  teamName: string;
  schoolName: string;
  members: Member[];
  schoolUsers: SchoolUser[];
  pending: Pending[];
}) {
  const router = useRouter();
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [jersey, setJersey] = useState("");
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  const [linkUser, setLinkUser] = useState<Record<string, string>>({});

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
    return true;
  }

  return (
    <PageContainer>
      <PageHeader title={teamName} description={`Rosa ${schoolName} · Leonessa Cup`} />
      {error ? <p className={styles.banner}>{error}</p> : null}
      {ok ? <p className={styles.ok}>{ok}</p> : null}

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
                    <select
                      className={styles.select}
                      onChange={(event) =>
                        setLinkUser((current) => ({ ...current, [member.id]: event.target.value }))
                      }
                      value={linkUser[member.id] ?? ""}
                    >
                      <option value="">Collega a un utente della scuola</option>
                      {schoolUsers.map((user) => (
                        <option key={user.id} value={user.id}>
                          {user.name} ({user.email})
                        </option>
                      ))}
                    </select>
                    <Button
                      disabled={!linkUser[member.id] || pendingId === member.id}
                      onClick={() => {
                        const userId = linkUser[member.id];
                        if (!userId) return;
                        setPendingId(member.id);
                        void post(`/api/representative/roster/${member.id}/link`, { userId }).then(
                          (done) => {
                            if (done) setOk("Richiesta di verifica inviata. Approva l’organizer.");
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
