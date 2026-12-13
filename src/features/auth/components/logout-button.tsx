"use client";

import { signOutClearingOfficialQueue } from "@/features/auth/lib/sign-out";

import styles from "../auth.module.css";

export function LogoutButton() {
  return (
    <button
      className={styles.secondaryButton}
      type="button"
      onClick={() => void signOutClearingOfficialQueue("/login")}
    >
      Esci
    </button>
  );
}
