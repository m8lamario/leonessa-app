"use client";

import { m } from "framer-motion";

import { buildRewardEventCopy, type RewardEventToastInput } from "../lib/reward-event-copy";
import styles from "./reward-event-toast.module.css";

type RewardEventToastProps = {
  event: RewardEventToastInput;
};

export function RewardEventToast({ event }: RewardEventToastProps) {
  const copy = buildRewardEventCopy(event);

  return (
    <m.aside
      animate={{ opacity: 1, y: 0 }}
      aria-live="polite"
      className={styles.toast}
      exit={{ opacity: 0, y: -8 }}
      initial={{ opacity: 0, y: -12 }}
      role="status"
      transition={{ duration: 0.22, ease: "easeOut" }}
    >
      <strong>{copy.headline}</strong>
      {copy.subtitle ? <span>{copy.subtitle}</span> : null}
    </m.aside>
  );
}
