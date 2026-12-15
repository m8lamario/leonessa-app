"use client";

import { Plus, Save } from "lucide-react";
import { useMemo, useState } from "react";

import type { AdminPartner } from "@/features/leagues/types/leagues";
import styles from "@/features/economy/components/economy-control-center.module.css";

import { DEFAULT_PLACEMENT_LABEL, PLACEMENT_STATUS_LABELS, SURFACE_LABELS } from "../lib/surfaces";
import type { AdminCompetitionOption, AdminPlacement } from "../types/sponsors";
import { SponsorStrip } from "./sponsor-strip";

type PlacementForm = {
  partnerId: string;
  competitionId: string;
  surface: AdminPlacement["surface"];
  sortOrder: number;
  label: string;
  startsAt: string;
  endsAt: string;
};

function toDatetimeLocal(iso: string | null) {
  if (!iso) return "";
  const date = new Date(iso);
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 16);
}

function emptyForm(partnerId: string, competitionId: string): PlacementForm {
  return {
    partnerId,
    competitionId,
    surface: "MATCH_LIVE",
    sortOrder: 0,
    label: DEFAULT_PLACEMENT_LABEL,
    startsAt: "",
    endsAt: "",
  };
}

function formPayload(form: PlacementForm) {
  return {
    partnerId: form.partnerId,
    competitionId: form.competitionId || null,
    surface: form.surface,
    sortOrder: Number(form.sortOrder) || 0,
    label: form.label,
    startsAt: form.startsAt ? new Date(form.startsAt).toISOString() : null,
    endsAt: form.endsAt ? new Date(form.endsAt).toISOString() : null,
  };
}

export function PresenceAdminTab({
  partners,
  competitions,
  defaultCompetitionId,
  initialPlacements,
  busy,
  onBusy,
  onMessage,
}: {
  partners: AdminPartner[];
  competitions: AdminCompetitionOption[];
  defaultCompetitionId: string | null;
  initialPlacements: AdminPlacement[];
  busy: boolean;
  onBusy: (value: boolean) => void;
  onMessage: (message: { type: "success" | "error"; text: string }) => void;
}) {
  const activePartners = useMemo(() => partners.filter((partner) => partner.active), [partners]);
  const [placements, setPlacements] = useState(initialPlacements);
  const [creating, setCreating] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<PlacementForm>(
    emptyForm(activePartners[0]?.id ?? "", defaultCompetitionId ?? competitions[0]?.id ?? ""),
  );

  async function refresh() {
    const response = await fetch("/api/admin/sponsor-placements");
    if (!response.ok) {
      throw new Error(
        ((await response.json()) as { message?: string }).message ?? "Errore presenze",
      );
    }
    setPlacements(((await response.json()) as { placements: AdminPlacement[] }).placements);
  }

  async function save() {
    onBusy(true);
    try {
      const response = await fetch(
        creating ? "/api/admin/sponsor-placements" : `/api/admin/sponsor-placements/${editingId}`,
        {
          method: creating ? "POST" : "PATCH",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(formPayload(form)),
        },
      );
      if (!response.ok) {
        throw new Error(
          ((await response.json()) as { message?: string }).message ?? "Errore salvataggio",
        );
      }
      setCreating(false);
      setEditingId(null);
      onMessage({ type: "success", text: creating ? "Bozza creata." : "Presenza aggiornata." });
      await refresh();
    } catch (error) {
      onMessage({ type: "error", text: error instanceof Error ? error.message : "Errore" });
    } finally {
      onBusy(false);
    }
  }

  async function act(path: string, body?: unknown, confirmNameOnly?: boolean) {
    onBusy(true);
    try {
      const response = await fetch(path, {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body ?? (confirmNameOnly ? { confirmNameOnly: true } : {})),
      });
      const payload = (await response.json().catch(() => null)) as { message?: string } | null;
      if (!response.ok) {
        throw new Error(payload?.message ?? "Operazione non riuscita.");
      }
      onMessage({ type: "success", text: "Stato aggiornato." });
      await refresh();
    } catch (error) {
      onMessage({ type: "error", text: error instanceof Error ? error.message : "Errore" });
    } finally {
      onBusy(false);
    }
  }

  async function publish(placement: AdminPlacement) {
    let confirmNameOnly = false;
    if (!placement.partnerHasLogo) {
      const ok = window.confirm(
        "Il partner non ha un logo: conferma la pubblicazione con il solo nome",
      );
      if (!ok) return;
      confirmNameOnly = true;
    }
    await act(`/api/admin/sponsor-placements/${placement.id}/publish`, { confirmNameOnly });
  }

  const previewSponsors =
    creating || editingId
      ? [
          {
            placementId: editingId ?? "preview",
            partnerName:
              partners.find((partner) => partner.id === form.partnerId)?.name ?? "Partner",
            logoUrl: partners.find((partner) => partner.id === form.partnerId)?.logoUrl ?? null,
            websiteUrl:
              partners.find((partner) => partner.id === form.partnerId)?.websiteUrl ?? null,
            label: form.label || DEFAULT_PLACEMENT_LABEL,
          },
        ]
      : [];

  const grouped = SPONSOR_SURFACE_ORDER.map((surface) => ({
    surface,
    items: placements.filter((item) => item.surface === surface),
  }));

  return (
    <section className={styles.section}>
      <div className={styles.sectionHeader}>
        <div>
          <h2>Presenza</h2>
          <p className={styles.sub}>
            Bozza = invisibile. Pubblicato = visibile agli utenti nel periodo indicato. Solo gli
            admin pubblicano.
          </p>
        </div>
        <button
          className={styles.btnPrimary}
          disabled={busy || activePartners.length === 0}
          onClick={() => {
            setCreating(true);
            setEditingId(null);
            setForm(emptyForm(activePartners[0]?.id ?? "", defaultCompetitionId ?? ""));
          }}
          type="button"
        >
          <Plus size={16} /> Nuova presenza
        </button>
      </div>
      {activePartners.length === 0 ? (
        <p className={styles.sub}>Crea prima un partner attivo nella scheda Partner.</p>
      ) : null}
      {creating || editingId ? (
        <div className={styles.formGrid} style={{ marginBottom: 16 }}>
          <div className={styles.formGroup}>
            <label htmlFor="presence-partner">Partner</label>
            <select
              className={styles.select}
              id="presence-partner"
              onChange={(event) => setForm({ ...form, partnerId: event.target.value })}
              value={form.partnerId}
            >
              {activePartners.map((partner) => (
                <option key={partner.id} value={partner.id}>
                  {partner.name}
                </option>
              ))}
            </select>
          </div>
          <div className={styles.formGroup}>
            <label htmlFor="presence-surface">Superficie</label>
            <select
              className={styles.select}
              id="presence-surface"
              onChange={(event) =>
                setForm({ ...form, surface: event.target.value as PlacementForm["surface"] })
              }
              value={form.surface}
            >
              {SPONSOR_SURFACE_ORDER.map((surface) => (
                <option key={surface} value={surface}>
                  {SURFACE_LABELS[surface]}
                </option>
              ))}
            </select>
          </div>
          <div className={styles.formGroup}>
            <label htmlFor="presence-competition">Competizione</label>
            <select
              className={styles.select}
              id="presence-competition"
              onChange={(event) => setForm({ ...form, competitionId: event.target.value })}
              value={form.competitionId}
            >
              {competitions.map((competition) => (
                <option key={competition.id} value={competition.id}>
                  {competition.name} ({competition.slug})
                </option>
              ))}
            </select>
          </div>
          <div className={styles.formGroup}>
            <label htmlFor="presence-order">Ordine</label>
            <input
              className={styles.input}
              id="presence-order"
              min={0}
              onChange={(event) => setForm({ ...form, sortOrder: Number(event.target.value) })}
              type="number"
              value={form.sortOrder}
            />
          </div>
          <div className={styles.formGroup}>
            <label htmlFor="presence-start">Inizio</label>
            <input
              className={styles.input}
              id="presence-start"
              onChange={(event) => setForm({ ...form, startsAt: event.target.value })}
              type="datetime-local"
              value={form.startsAt}
            />
          </div>
          <div className={styles.formGroup}>
            <label htmlFor="presence-end">Fine</label>
            <input
              className={styles.input}
              id="presence-end"
              onChange={(event) => setForm({ ...form, endsAt: event.target.value })}
              type="datetime-local"
              value={form.endsAt}
            />
          </div>
          <div className={styles.formGroup} style={{ gridColumn: "1 / -1" }}>
            <label htmlFor="presence-label">Etichetta</label>
            <input
              className={styles.input}
              id="presence-label"
              onChange={(event) => setForm({ ...form, label: event.target.value })}
              value={form.label}
            />
          </div>
          <div style={{ gridColumn: "1 / -1" }}>
            <p className={styles.sub}>Anteprima striscia (390 px)</p>
            <SponsorStrip preview sponsors={previewSponsors} />
          </div>
          <div style={{ display: "flex", gap: 8, alignItems: "end" }}>
            <button
              className={styles.btnPrimary}
              disabled={busy}
              onClick={() => void save()}
              type="button"
            >
              <Save size={16} /> Salva bozza
            </button>
            <button
              className={styles.btnSecondary}
              onClick={() => {
                setCreating(false);
                setEditingId(null);
              }}
              type="button"
            >
              Annulla
            </button>
          </div>
        </div>
      ) : null}
      {grouped.map((group) => (
        <div key={group.surface} style={{ marginBottom: 20 }}>
          <h3>{SURFACE_LABELS[group.surface]}</h3>
          {group.items.length === 0 ? (
            <p className={styles.sub}>Nessuna presenza su questa superficie.</p>
          ) : (
            <div className={styles.tableWrap}>
              <table className={styles.table}>
                <thead>
                  <tr>
                    <th>Partner</th>
                    <th>Stato</th>
                    <th>Periodo</th>
                    <th>Ordine</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {group.items.map((placement) => (
                    <tr key={placement.id}>
                      <td>
                        {placement.partnerName}
                        <br />
                        <span className={styles.sub}>{placement.label}</span>
                      </td>
                      <td>
                        <span
                          className={
                            placement.status === "PUBLISHED"
                              ? styles.statusActive
                              : styles.statusInactive
                          }
                        >
                          {PLACEMENT_STATUS_LABELS[placement.status]}
                        </span>
                      </td>
                      <td>
                        {placement.startsAt || placement.endsAt
                          ? `${placement.startsAt ? new Date(placement.startsAt).toLocaleString("it-IT") : "aperto"} → ${placement.endsAt ? new Date(placement.endsAt).toLocaleString("it-IT") : "aperto"}`
                          : "Sempre"}
                      </td>
                      <td>{placement.sortOrder}</td>
                      <td>
                        <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                          <button
                            className={`${styles.btnSecondary} ${styles.actionBtn}`}
                            onClick={() => {
                              setCreating(false);
                              setEditingId(placement.id);
                              setForm({
                                partnerId: placement.partnerId,
                                competitionId:
                                  placement.competitionId ?? defaultCompetitionId ?? "",
                                surface: placement.surface,
                                sortOrder: placement.sortOrder,
                                label: placement.label,
                                startsAt: toDatetimeLocal(placement.startsAt),
                                endsAt: toDatetimeLocal(placement.endsAt),
                              });
                            }}
                            type="button"
                          >
                            Modifica
                          </button>
                          {placement.status !== "PUBLISHED" ? (
                            <button
                              className={`${styles.btnSecondary} ${styles.actionBtn}`}
                              disabled={busy}
                              onClick={() => void publish(placement)}
                              type="button"
                            >
                              Pubblica
                            </button>
                          ) : (
                            <button
                              className={`${styles.btnSecondary} ${styles.actionBtn}`}
                              disabled={busy}
                              onClick={() =>
                                void act(`/api/admin/sponsor-placements/${placement.id}/draft`)
                              }
                              type="button"
                            >
                              Torna in bozza
                            </button>
                          )}
                          {placement.status !== "ARCHIVED" ? (
                            <button
                              className={`${styles.btnSecondary} ${styles.actionBtn}`}
                              disabled={busy}
                              onClick={() =>
                                void act(`/api/admin/sponsor-placements/${placement.id}/archive`)
                              }
                              type="button"
                            >
                              Archivia
                            </button>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ))}
    </section>
  );
}

const SPONSOR_SURFACE_ORDER: AdminPlacement["surface"][] = [
  "MATCH_LIVE",
  "SCHOOL_RANKING",
  "PARTNER_PAGE",
  "MVP_AWARD",
  "POTW_AWARD",
];
