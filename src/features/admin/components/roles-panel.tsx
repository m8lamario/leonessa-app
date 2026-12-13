"use client";

import Link from "next/link";
import type { Route } from "next";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";

import { ROLE_LABELS } from "@/features/auth/lib/role-labels";
import type { AssignableRole } from "@/features/auth/lib/role-assignment-policy";
import { Button, EmptyState, Input, Modal, PageContainer, PageHeader } from "@/shared/components";

import styles from "./roles-panel.module.css";

export type RoleAssignmentRow = {
  id: string;
  role: string;
  assignedAt: string | Date;
  user: { id: string; name: string | null; surname: string | null; email: string };
  competition: { id: string; name: string; slug: string } | null;
  school: { id: string; name: string; shortName: string } | null;
};

export type RoleUserHit = {
  id: string;
  name: string | null;
  surname: string | null;
  email: string;
  school: { shortName: string } | null;
};

export type RoleSchoolOption = { id: string; name: string; shortName: string };

function fullName(user: { name: string | null; surname: string | null; email?: string }) {
  const name = [user.name, user.surname].filter(Boolean).join(" ").trim();
  return name || user.email || "Utente";
}

function roleLabel(role: string) {
  return ROLE_LABELS[role as keyof typeof ROLE_LABELS] ?? role;
}

export function RolesPanel({
  assignments,
  assignableRoles,
  schools,
  competitionId,
  competitionName,
  isAdmin,
  roleFilter,
}: {
  assignments: RoleAssignmentRow[];
  assignableRoles: AssignableRole[];
  schools: RoleSchoolOption[];
  competitionId: string;
  competitionName: string;
  isAdmin: boolean;
  roleFilter: string;
}) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<RoleUserHit[]>([]);
  const [selectedUser, setSelectedUser] = useState<RoleUserHit | null>(null);
  const [roleChoice, setRoleChoice] = useState<AssignableRole | "">("");
  const [schoolId, setSchoolId] = useState(schools[0]?.id ?? "");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  const [revokeId, setRevokeId] = useState<string | null>(null);

  const role: AssignableRole = assignableRoles.includes(roleChoice as AssignableRole)
    ? (roleChoice as AssignableRole)
    : (assignableRoles[0] ?? "STAFF");

  const revokeTarget = useMemo(
    () => assignments.find((row) => row.id === revokeId) ?? null,
    [assignments, revokeId],
  );

  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) {
      return () => undefined;
    }
    const handle = window.setTimeout(() => {
      void fetch(`/api/admin/roles/users?q=${encodeURIComponent(q)}`, { credentials: "same-origin" })
        .then(async (response) => {
          const payload = (await response.json().catch(() => null)) as { users?: RoleUserHit[] } | null;
          setHits(payload?.users ?? []);
        })
        .catch(() => setHits([]));
    }, 250);
    return () => window.clearTimeout(handle);
  }, [query]);

  async function assign() {
    if (!selectedUser) return;
    setPending(true);
    setError(null);
    setOk(null);
    try {
      const response = await fetch("/api/admin/roles", {
        method: "POST",
        credentials: "same-origin",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          userId: selectedUser.id,
          role,
          competitionId: role === "ADMIN" ? null : competitionId,
          schoolId: role === "SCHOOL_REP" ? schoolId : null,
        }),
      });
      const payload = (await response.json().catch(() => null)) as { message?: string } | null;
      if (!response.ok) {
        throw new Error(payload?.message ?? "Assegnazione non riuscita.");
      }
      setOk("Ruolo assegnato.");
      setSelectedUser(null);
      setQuery("");
      setHits([]);
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Assegnazione non riuscita.");
    } finally {
      setPending(false);
    }
  }

  async function confirmRevoke() {
    if (!revokeTarget) return;
    setPending(true);
    setError(null);
    setOk(null);
    try {
      const response = await fetch(`/api/admin/roles/${revokeTarget.id}/revoke`, {
        method: "POST",
        credentials: "same-origin",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({}),
      });
      const payload = (await response.json().catch(() => null)) as { message?: string } | null;
      if (!response.ok) {
        throw new Error(payload?.message ?? "Revoca non riuscita.");
      }
      setOk("Ruolo revocato.");
      setRevokeId(null);
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Revoca non riuscita.");
    } finally {
      setPending(false);
    }
  }

  return (
    <PageContainer className={styles.page}>
      <PageHeader
        eyebrow="Control Center"
        title="Ruoli"
        description={
          isAdmin
            ? "Assegna organizzatori, staff e rappresentanti. L'ultimo admin non si revoca."
            : `Assegna staff e rappresentanti di ${competitionName}.`
        }
      />
      <p>
        <Link href={"/admin" as Route}>Torna al pannello</Link>
      </p>

      <section className={styles.card}>
        <h2>Assegna un ruolo</h2>
        <label htmlFor="role-user-q">Cerca utente</label>
        <Input
          id="role-user-q"
          type="search"
          value={selectedUser ? fullName(selectedUser) : query}
          onChange={(event) => {
            setSelectedUser(null);
            setHits([]);
            setQuery(event.target.value);
          }}
          placeholder="Nome, cognome o email"
          autoComplete="off"
        />
        {!selectedUser && hits.length > 0 ? (
          <ul className={styles.hits}>
            {hits.map((hit) => (
              <li key={hit.id}>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedUser(hit);
                    setQuery("");
                    setHits([]);
                  }}
                >
                  <strong>{fullName(hit)}</strong>
                  <span>
                    {hit.email}
                    {hit.school?.shortName ? ` · ${hit.school.shortName}` : ""}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        ) : null}

        <label htmlFor="role-select">Ruolo</label>
        <select
          id="role-select"
          className={styles.select}
          value={role}
          onChange={(event) => setRoleChoice(event.target.value as AssignableRole)}
        >
          {assignableRoles.map((value) => (
            <option key={value} value={value}>
              {roleLabel(value)}
            </option>
          ))}
        </select>

        {role === "SCHOOL_REP" ? (
          <>
            <label htmlFor="role-school">Scuola</label>
            <select
              id="role-school"
              className={styles.select}
              value={schoolId}
              onChange={(event) => setSchoolId(event.target.value)}
            >
              {schools.map((school) => (
                <option key={school.id} value={school.id}>
                  {school.shortName} — {school.name}
                </option>
              ))}
            </select>
          </>
        ) : null}

        {role !== "ADMIN" ? (
          <p className={styles.hint}>Torneo: {competitionName}</p>
        ) : (
          <p className={styles.hint}>ADMIN è un&apos;assegnazione globale.</p>
        )}

        <Button disabled={pending || !selectedUser || (role === "SCHOOL_REP" && !schoolId)} onClick={() => void assign()}>
          Assegna
        </Button>
      </section>

      <section className={styles.card}>
        <h2>Assegnazioni attive</h2>
        <form className={styles.filters} method="get">
          <label htmlFor="role-filter">Filtra per ruolo</label>
          <select id="role-filter" name="role" className={styles.select} defaultValue={roleFilter}>
            <option value="">Tutti</option>
            {assignableRoles.map((value) => (
              <option key={value} value={value}>
                {roleLabel(value)}
              </option>
            ))}
          </select>
          <Button type="submit" variant="secondary">
            Filtra
          </Button>
        </form>

        {assignments.length === 0 ? (
          <EmptyState title="Nessuna assegnazione" message="Non ci sono ruoli attivi con questi filtri." />
        ) : (
          <ul className={styles.list}>
            {assignments.map((row) => (
              <li key={row.id} className={styles.row}>
                <div>
                  <strong>{fullName(row.user)}</strong>
                  <span>
                    {roleLabel(row.role)}
                    {row.school ? ` · ${row.school.shortName}` : ""}
                    {row.competition ? ` · ${row.competition.name}` : ""}
                  </span>
                </div>
                <Button variant="danger" onClick={() => setRevokeId(row.id)}>
                  Revoca
                </Button>
              </li>
            ))}
          </ul>
        )}
      </section>

      {error ? <p className={styles.error}>{error}</p> : null}
      {ok ? <p className={styles.ok}>{ok}</p> : null}

      <Modal open={Boolean(revokeTarget)} title="Conferma revoca" onClose={() => setRevokeId(null)}>
        {revokeTarget ? (
          <div className={styles.confirm}>
            <h2>Revocare questo ruolo?</h2>
            <p>
              {fullName(revokeTarget.user)} — {roleLabel(revokeTarget.role)}
            </p>
            <div className={styles.actions}>
              <Button variant="secondary" onClick={() => setRevokeId(null)} disabled={pending}>
                Annulla
              </Button>
              <Button variant="danger" onClick={() => void confirmRevoke()} disabled={pending}>
                Conferma revoca
              </Button>
            </div>
          </div>
        ) : null}
      </Modal>
    </PageContainer>
  );
}
