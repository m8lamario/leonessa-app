"use client";

import { AnimatePresence } from "framer-motion";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";

import { shouldShowRewardEvent, type RewardEventToastInput } from "../lib/reward-event-copy";
import { RewardEventToast } from "./reward-event-toast";
import styles from "./reward-event-toast.module.css";

type RewardEventPayload = RewardEventToastInput & {
  id: string;
};

const POLL_MS = 20_000;
const DISPLAY_MS = 2800;

async function fetchUnreadEvents(): Promise<RewardEventPayload[]> {
  const response = await fetch("/api/rewards/events", { credentials: "same-origin" });
  if (!response.ok) return [];
  const body = (await response.json()) as { events?: RewardEventPayload[] };
  return (body.events ?? []).filter(shouldShowRewardEvent);
}

async function markEventsRead(ids: string[]) {
  if (ids.length === 0) return;
  await fetch("/api/rewards/events", {
    method: "POST",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ids }),
  });
}

export function RewardEventsProvider() {
  const router = useRouter();
  const [queue, setQueue] = useState<RewardEventPayload[]>([]);
  const seenRef = useRef(new Set<string>());
  // Head of the queue is the toast on screen. Deriving it here keeps XP/LP and
  // level-up copy on the same 2.8s cadence without setting state inside an effect.
  const current = queue[0] ?? null;

  const enqueue = useCallback(
    (events: RewardEventPayload[]) => {
      const fresh = events.filter((event) => !seenRef.current.has(event.id));
      if (fresh.length === 0) return;
      for (const event of fresh) seenRef.current.add(event.id);
      setQueue((currentQueue) => [...currentQueue, ...fresh]);
      router.refresh();
    },
    [router],
  );

  const poll = useCallback(async () => {
    if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
    try {
      enqueue(await fetchUnreadEvents());
    } catch {
      // Keep the last toast queue if the poll fails.
    }
  }, [enqueue]);

  useEffect(() => {
    void poll();
    const timer = window.setInterval(() => void poll(), POLL_MS);

    function onVisibility() {
      if (document.visibilityState === "visible") void poll();
    }

    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [poll]);

  useEffect(() => {
    if (!current) return;
    void markEventsRead([current.id]);
  }, [current]);

  useEffect(() => {
    if (!current) return;
    const timer = window.setTimeout(() => {
      setQueue((remaining) => remaining.slice(1));
    }, DISPLAY_MS);
    return () => window.clearTimeout(timer);
  }, [current]);

  return (
    <div className={styles.host}>
      <AnimatePresence mode="wait">
        {current ? <RewardEventToast event={current} key={current.id} /> : null}
      </AnimatePresence>
    </div>
  );
}
