"use client";

import Image from "next/image";

import styles from "../auth.module.css";
import { keyboardFocusClassName, useKeyboardFocusMode } from "./keyboard-focus-mode";

export function AuthCard({ title, children }: { title: string; children: React.ReactNode }) {
  const keyboardOpen = useKeyboardFocusMode();

  return (
    <main className={`${styles.page} ${keyboardFocusClassName(keyboardOpen)}`}>
      <section className={styles.content}>
        <header className={styles.brandLockup}>
          <Image
            className={styles.logoImage}
            src="/logo/logo leonessa bianco.png"
            alt="Logo Leonessa Cup"
            width={1986}
            height={2744}
            priority
          />
          <div>
            <h1>Leonessa Cup</h1>
            <p>La community ufficiale degli studenti</p>
          </div>
        </header>
        <h2 className={styles.formTitle}>{title}</h2>
        {children}
      </section>
    </main>
  );
}
