"use client";

import { signOutClearingOfficialQueue } from "@/features/auth/lib/sign-out";
import Link from "next/link";
import type { Route } from "next";

import { PageContainer } from "@/shared/components";

import styles from "../profile.module.css";
import { AccountSubheader } from "./account-subheader";

export function SettingsPage() {
  return (
    <PageContainer className={styles.profile}>
      <AccountSubheader
        kicker="Gestione"
        lead="Privacy, regolamento e accesso al tuo account."
        title="Impostazioni"
      />

      <div className={styles.content}>
        <section className={styles.settings} aria-labelledby="notifications-settings-title">
          <p className={styles.kicker}>Notifiche</p>
          <h2 id="notifications-settings-title">Avvisi</h2>
          <p className={styles.settingsIntro}>
            Scegli calcio d&apos;inizio, gol, risultati, mercato e scadenze.
          </p>
          <div className={styles.settingGroup}>
            <div className={styles.settingRow}>
              <Link className={styles.textButton} href={"/profile/impostazioni/notifiche" as Route}>
                Impostazioni notifiche
              </Link>
            </div>
          </div>
        </section>

        <section className={styles.settings} aria-labelledby="settings-title">
          <p className={styles.kicker}>Supporto</p>
          <h2 id="settings-title">Privacy e supporto</h2>
          <p className={styles.settingsIntro}>Pagine ufficiali Leonessa e uscita dall&apos;account.</p>
          <div className={styles.settingGroup}>
            <div className={styles.settingRow}>
              <Link className={styles.textButton} href={"/altro/regolamento" as Route}>
                Regolamento
              </Link>
            </div>
            <div className={styles.settingRow}>
              <Link className={styles.textButton} href={"/altro/faq" as Route}>
                FAQ
              </Link>
            </div>
            <div className={styles.settingRow}>
              <Link className={styles.textButton} href={"/altro/assistenza" as Route}>
                Assistenza
              </Link>
            </div>
            <div className={styles.settingRow}>
              <Link className={styles.textButton} href={"/altro/contatti" as Route}>
                Contatti
              </Link>
            </div>
            <div className={styles.settingRow}>
              <Link className={styles.textButton} href={"/altro/info" as Route}>
                Informazioni
              </Link>
            </div>
          </div>
          <button
            className={styles.logoutButton}
            type="button"
            onClick={() => void signOutClearingOfficialQueue("/login")}
          >
            Esci dall&apos;account
          </button>
        </section>
      </div>
    </PageContainer>
  );
}
