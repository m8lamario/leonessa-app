"use client";

import Link from "next/link";
import type { Route } from "next";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";

import { PageContainer, PageHeader } from "@/shared/components";

import {
  GOAL_CLIP_ACCEPT,
  GOAL_CLIP_MAX_BYTES,
  GOAL_CLIP_MAX_DURATION_SECONDS,
  GOAL_CLIP_MAX_PER_WEEK,
  clipConstraintError,
  isAllowedClipMime,
  normalizeClipFormat,
} from "../lib/goal-clip-config";
import type { AdminGoalWeekRow } from "../server/goal-clip-service";
import styles from "./admin-goal-panel.module.css";

function statusLabel(status: string) {
  switch (status) {
    case "OPEN":
      return "Voto aperto";
    case "CLOSED":
      return "Voto chiuso";
    case "PENDING":
      return "In attesa";
    case "APPROVED":
      return "Approvata";
    case "REMOVED":
      return "Rimossa";
    case "MISSING":
      return "Non creato";
    default:
      return status;
  }
}

function extensionOf(name: string) {
  const index = name.lastIndexOf(".");
  return index >= 0 ? name.slice(index + 1) : "";
}

function readDuration(file: File): Promise<number> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const video = document.createElement("video");
    video.preload = "metadata";
    video.onloadedmetadata = () => {
      const duration = video.duration;
      URL.revokeObjectURL(url);
      resolve(duration);
    };
    video.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Impossibile leggere il video."));
    };
    video.src = url;
  });
}

export function AdminGoalPanel({
  weeks,
  selectedWeekKey,
  uploadConfigured,
}: {
  weeks: AdminGoalWeekRow[];
  selectedWeekKey: string;
  uploadConfigured: boolean;
}) {
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement>(null);
  const selected = weeks.find((week) => week.weekKey === selectedWeekKey) ?? weeks[0] ?? null;
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [consent, setConsent] = useState<Record<string, boolean>>({});
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);

  const activeCount = selected?.clips.filter((clip) => clip.status !== "REMOVED").length ?? 0;
  const canUpload =
    uploadConfigured && Boolean(selected) && activeCount < GOAL_CLIP_MAX_PER_WEEK && !pending;

  async function postJson(url: string, body: unknown) {
    const response = await fetch(url, {
      method: "POST",
      credentials: "same-origin",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    const payload = (await response.json().catch(() => null)) as { message?: string } | null;
    if (!response.ok) {
      throw new Error(payload?.message ?? "Operazione non riuscita.");
    }
    return payload;
  }

  async function uploadFile(file: File) {
    if (!selected) return;
    setPending(true);
    setError(null);
    setOk(null);
    try {
      if (!isAllowedClipMime(file.type) && !["mp4", "webm", "mov"].includes(normalizeClipFormat(extensionOf(file.name)))) {
        throw new Error("Formato non ammesso. Usa mp4, webm o mov.");
      }
      const durationSeconds = await readDuration(file);
      const constraint = clipConstraintError({
        bytes: file.size,
        durationSeconds,
        format: file.type ? file.type.replace("video/", "") : extensionOf(file.name),
      });
      if (constraint) throw new Error(constraint);

      const signed = (await postJson("/api/admin/goals/sign", { weekKey: selected.weekKey })) as {
        result?: {
          uploadUrl: string;
          apiKey: string;
          timestamp: number;
          signature: string;
          publicId: string;
        };
      };
      const sign = signed.result;
      if (!sign) throw new Error("Firma di caricamento non disponibile.");

      const form = new FormData();
      form.append("file", file);
      form.append("api_key", sign.apiKey);
      form.append("timestamp", String(sign.timestamp));
      form.append("signature", sign.signature);
      form.append("public_id", sign.publicId);
      const cloud = await fetch(sign.uploadUrl, { method: "POST", body: form });
      const uploaded = (await cloud.json().catch(() => null)) as {
        public_id?: string;
        version?: number;
        signature?: string;
        bytes?: number;
        duration?: number;
        format?: string;
        secure_url?: string;
        error?: { message?: string };
      } | null;
      if (!cloud.ok || !uploaded?.public_id || !uploaded.signature || !uploaded.secure_url) {
        throw new Error(uploaded?.error?.message ?? "Upload Cloudinary non riuscito.");
      }

      await postJson("/api/admin/goals/register", {
        weekKey: selected.weekKey,
        publicId: uploaded.public_id,
        version: uploaded.version,
        signature: uploaded.signature,
        bytes: uploaded.bytes ?? file.size,
        durationSeconds: uploaded.duration ?? durationSeconds,
        format: uploaded.format ?? extensionOf(file.name),
        secureUrl: uploaded.secure_url,
        title: title.trim() || null,
        description: description.trim() || null,
      });
      setTitle("");
      setDescription("");
      if (fileRef.current) fileRef.current.value = "";
      setOk("Clip caricata. Approvala dopo la spunta sulla liberatoria.");
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Caricamento non riuscito.");
    } finally {
      setPending(false);
    }
  }

  async function approve(clipId: string) {
    if (!consent[clipId]) {
      setError("Conferma la liberatoria prima di approvare.");
      return;
    }
    setPending(true);
    setError(null);
    setOk(null);
    try {
      await postJson("/api/admin/goals/approve", { clipId, consentAttested: true });
      setOk("Clip approvata.");
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Approvazione non riuscita.");
    } finally {
      setPending(false);
    }
  }

  async function remove(clipId: string) {
    setPending(true);
    setError(null);
    setOk(null);
    try {
      await postJson("/api/admin/goals/remove", { clipId });
      setOk("Clip rimossa.");
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Rimozione non riuscita.");
    } finally {
      setPending(false);
    }
  }

  async function voting(open: boolean) {
    if (!selected) return;
    setPending(true);
    setError(null);
    setOk(null);
    try {
      await postJson("/api/admin/goals/voting", { weekKey: selected.weekKey, open });
      setOk(open ? "Votazione aperta." : "Votazione chiusa.");
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Operazione non riuscita.");
    } finally {
      setPending(false);
    }
  }

  return (
    <PageContainer className={styles.page}>
      <PageHeader
        description="Upload solo staff. ORGANIZER non ha accesso. Senza Cloudinary il caricamento è disattivato."
        eyebrow="Control Center"
        title="Gol della settimana"
      />
      <p className={styles.nav}>
        <Link href={"/admin/fan" as Route}>Fan extra</Link>
      </p>

      {error ? <p className={styles.error}>{error}</p> : null}
      {ok ? <p className={styles.ok}>{ok}</p> : null}

      <ul className={styles.weeks}>
        {weeks.map((week) => (
          <li key={week.weekKey}>
            <Link
              href={(`/admin/gol?weekKey=${encodeURIComponent(week.weekKey)}`) as Route}
              aria-current={week.weekKey === selected?.weekKey ? "page" : undefined}
            >
              <strong>{week.weekLabel}</strong>
              <span>
                {statusLabel(week.roundStatus)} · {week.clipCount} clip · {week.voteCount} voti
              </span>
            </Link>
          </li>
        ))}
      </ul>

      {selected ? (
        <section className={styles.card}>
          <h2>{selected.weekLabel}</h2>
          <p className={styles.note}>
            {selected.weekKey} · max {GOAL_CLIP_MAX_PER_WEEK} clip · max {GOAL_CLIP_MAX_DURATION_SECONDS}s · max{" "}
            {Math.round(GOAL_CLIP_MAX_BYTES / (1024 * 1024))} MB · mp4/webm/mov.
          </p>
          <div className={styles.actions}>
            <button
              disabled={pending || selected.roundStatus === "OPEN"}
              onClick={() => void voting(true)}
              type="button"
            >
              Apri votazione
            </button>
            <button
              disabled={pending || selected.roundStatus === "CLOSED"}
              onClick={() => void voting(false)}
              type="button"
            >
              Chiudi votazione
            </button>
          </div>
        </section>
      ) : null}

      <section className={styles.card}>
        <h2>Carica clip</h2>
        {!uploadConfigured ? (
          <p className={styles.note}>Caricamento non configurato</p>
        ) : (
          <>
            <label className={styles.field} htmlFor="goal-title">
              Titolo (opzionale)
              <input
                id="goal-title"
                maxLength={80}
                onChange={(event) => setTitle(event.target.value)}
                value={title}
              />
            </label>
            <label className={styles.field} htmlFor="goal-description">
              Descrizione breve (opzionale)
              <input
                id="goal-description"
                maxLength={200}
                onChange={(event) => setDescription(event.target.value)}
                value={description}
              />
            </label>
            <label className={styles.field} htmlFor="goal-file">
              File video
              <input
                accept={GOAL_CLIP_ACCEPT}
                disabled={!canUpload}
                id="goal-file"
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  if (file) void uploadFile(file);
                }}
                ref={fileRef}
                type="file"
              />
            </label>
            {!canUpload && activeCount >= GOAL_CLIP_MAX_PER_WEEK ? (
              <p className={styles.note}>Hai già 4 clip attive in questa settimana.</p>
            ) : null}
          </>
        )}
      </section>

      <section className={styles.card}>
        <h2>Clip della settimana</h2>
        {!selected || selected.clips.length === 0 ? (
          <p className={styles.note}>Nessuna clip.</p>
        ) : (
          <ul className={styles.clips}>
            {selected.clips.map((clip) => (
              <li key={clip.id}>
                <video
                  aria-label={clip.title ?? "Clip gol"}
                  className={styles.preview}
                  controls
                  playsInline
                  poster={clip.posterUrl ?? undefined}
                  preload="none"
                  src={clip.secureUrl}
                />
                <div className={styles.meta}>
                  <strong>{clip.title ?? "Senza titolo"}</strong>
                  <span>
                    {statusLabel(clip.status)} · {Math.round(clip.durationSeconds)}s · {clip.voteCount} voti
                  </span>
                  {clip.status === "PENDING" ? (
                    <label className={styles.consent}>
                      <input
                        checked={Boolean(consent[clip.id])}
                        onChange={(event) =>
                          setConsent((current) => ({ ...current, [clip.id]: event.target.checked }))
                        }
                        type="checkbox"
                      />
                      Confermo che i giocatori ripresi hanno la liberatoria
                    </label>
                  ) : null}
                  <div className={styles.actions}>
                    {clip.status === "PENDING" ? (
                      <button disabled={pending} onClick={() => void approve(clip.id)} type="button">
                        Approva
                      </button>
                    ) : null}
                    {clip.status !== "REMOVED" ? (
                      <button disabled={pending} onClick={() => void remove(clip.id)} type="button">
                        Rimuovi
                      </button>
                    ) : null}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </PageContainer>
  );
}
