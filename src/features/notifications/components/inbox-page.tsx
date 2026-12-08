"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Bell, CheckCheck, Trophy, UserRound } from "lucide-react";
import type { Route } from "next";

import { EmptyState, PageContainer } from "@/shared/components";
import type { InboxNotification } from "../lib/inbox";
import styles from "./inbox-page.module.css";

function timeAgo(iso: string) {
  const seconds = Math.floor((Date.now() - new Date(iso).getTime()) / 1000);
  if (seconds < 60) return "adesso";
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h`;
  return `${Math.floor(hours / 24)}g`;
}

type InboxPageProps = {
  initialNotifications: InboxNotification[];
  initialUnreadCount: number;
};

export function InboxPage({ initialNotifications, initialUnreadCount }: InboxPageProps) {
  const router = useRouter();
  const [items, setItems] = useState(initialNotifications);
  const [unreadCount, setUnreadCount] = useState(initialUnreadCount);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    router.refresh();
  }, [router]);

  async function markRead(payload: { id?: string; all?: boolean }) {
    const response = await fetch("/api/notifications/read", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const body = (await response.json()) as { result?: { unreadCount?: number }; message?: string };
    if (!response.ok) {
      throw new Error(body.message ?? "Aggiornamento non riuscito.");
    }
    if (typeof body.result?.unreadCount === "number") {
      setUnreadCount(body.result.unreadCount);
    }
    setItems((current) =>
      current.map((item) => (payload.all || item.id === payload.id ? { ...item, read: true } : item)),
    );
    router.refresh();
  }

  async function openItem(item: InboxNotification) {
    if (!item.read) {
      try {
        await markRead({ id: item.id });
      } catch {
        setError("Impossibile aggiornare la notifica.");
      }
    }
    if (item.href) router.push(item.href as Route);
  }

  return (
    <PageContainer className={styles.page}>
      <header className={styles.hero}>
        <p className={styles.kicker}>Account</p>
        <div className={styles.heading}>
          <h1>Notifiche</h1>
          {unreadCount > 0 ? (
            <button
              className={styles.markAll}
              onClick={() => void markRead({ all: true }).catch(() => setError("Impossibile aggiornare."))}
              type="button"
            >
              <CheckCheck aria-hidden="true" size={14} />
              Segna come lette
            </button>
          ) : null}
        </div>
        <p className={styles.lead}>
          {unreadCount > 0
            ? `${unreadCount} non ${unreadCount === 1 ? "letta" : "lette"}`
            : "Tutte le notifiche sono lette."}
        </p>
      </header>

      {error ? (
        <p className={styles.error} role="alert">
          {error}
        </p>
      ) : null}

      {items.length === 0 ? (
        <EmptyState message="Quando arriveranno aggiornamenti, li trovi qui." title="Nessuna notifica" />
      ) : (
        <ul className={styles.list}>
          {items.map((item) => {
            const Icon = item.type === "SOCIAL" ? UserRound : item.type.includes("MATCH") ? Bell : Trophy;
            return (
              <li key={item.id}>
                <button
                  className={item.read ? styles.item : styles.itemUnread}
                  onClick={() => void openItem(item)}
                  type="button"
                >
                  <span className={styles.itemIcon}>
                    <Icon aria-hidden="true" size={16} />
                  </span>
                  <span className={styles.itemCopy}>
                    <strong>{item.title}</strong>
                    <span>{item.body}</span>
                  </span>
                  <time dateTime={item.createdAt}>{timeAgo(item.createdAt)}</time>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </PageContainer>
  );
}
