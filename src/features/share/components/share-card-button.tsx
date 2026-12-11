"use client";

import { Share2 } from "lucide-react";
import { useState } from "react";

import { captureFanEvent } from "@/lib/analytics";
import type { ShareCardKind } from "../lib/share-card-domain";

import styles from "./share-card-button.module.css";

type ShareCardButtonProps = {
  kind: ShareCardKind;
  id: string;
  text: string;
  title?: string;
  userId?: string | null;
};

function fileNameFor(kind: ShareCardKind) {
  if (kind === "match") return "leonessa-partita.png";
  if (kind === "fanta") return "leonessa-fanta.png";
  if (kind === "week-player") return "leonessa-settimana.png";
  if (kind === "team-week") return "leonessa-squadra-settimana.png";
  if (kind === "mvp") return "leonessa-mvp.png";
  return "leonessa-livello.png";
}

export function ShareCardButton({ kind, id, text, title = "Leonessa Cup", userId }: ShareCardButtonProps) {
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [fallback, setFallback] = useState(false);

  async function loadFile() {
    const response = await fetch(`/api/share/card?kind=${kind}&id=${encodeURIComponent(id)}`, {
      credentials: "same-origin",
    });
    if (!response.ok) {
      throw new Error("Impossibile preparare la card.");
    }
    const blob = await response.blob();
    return new File([blob], fileNameFor(kind), { type: "image/png" });
  }

  function download(file: File) {
    const url = URL.createObjectURL(file);
    const link = document.createElement("a");
    link.href = url;
    link.download = file.name;
    link.click();
    URL.revokeObjectURL(url);
    captureFanEvent("share_card", { kind, method: "download" }, userId);
  }

  function openWhatsApp() {
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank", "noopener,noreferrer");
    captureFanEvent("share_card", { kind, method: "whatsapp" }, userId);
  }

  async function share() {
    if (pending) return;
    setPending(true);
    setMessage(null);
    try {
      const file = await loadFile();
      const canShareFiles =
        typeof navigator.share === "function" &&
        typeof navigator.canShare === "function" &&
        navigator.canShare({ files: [file] });
      if (canShareFiles) {
        await navigator.share({ title, text, files: [file] });
        captureFanEvent("share_card", { kind, method: "share" }, userId);
        return;
      }
      download(file);
      setFallback(true);
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
      setMessage("Condivisione non riuscita. Puoi scaricare la card o aprirla su WhatsApp.");
      setFallback(true);
    } finally {
      setPending(false);
    }
  }

  return (
    <div className={styles.wrap}>
      <button className={styles.button} disabled={pending} onClick={() => void share()} type="button">
        <Share2 aria-hidden="true" size={16} />
        {pending ? "Preparazione..." : "Condividi"}
      </button>
      {fallback ? (
        <div className={styles.fallback}>
          <button className={styles.ghost} onClick={() => void loadFile().then(download)} type="button">
            Scarica PNG
          </button>
          <button className={styles.ghost} onClick={openWhatsApp} type="button">
            WhatsApp
          </button>
        </div>
      ) : null}
      {message ? <p className={styles.message}>{message}</p> : null}
    </div>
  );
}
