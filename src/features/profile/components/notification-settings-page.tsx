"use client";

import Link from "next/link";
import type { Route } from "next";
import { useEffect, useState } from "react";

import {
  PUSH_DENIED_HINT,
  ensurePushPermissionAndRegister,
  getPushPermissionStatus,
  isWebPushUnavailable,
  pushPermissionAction,
  pushPermissionLabel,
  registerWebPushSubscription,
  useNativePushPlatform,
  type PushPermissionStatus,
} from "@/features/notifications";
import type { NotificationPreferenceValues } from "@/features/notifications/lib/preferences";
import { PageContainer } from "@/shared/components";

import styles from "../profile.module.css";
import { AccountSubheader } from "./account-subheader";

const TOGGLES: Array<{
  key: keyof NotificationPreferenceValues;
  label: string;
  description: string;
}> = [
  { key: "pushKickoff", label: "Calcio d'inizio", description: "Quando inizia una partita che segui o della squadra del cuore." },
  { key: "pushGoals", label: "Gol e autogol", description: "Aggiornamenti sul punteggio in diretta." },
  { key: "pushResults", label: "Risultato finale", description: "Quando la partita termina." },
  { key: "pushMarket", label: "Mercato Fanta", description: "Promemoria prima della chiusura del mercato." },
  { key: "pushDeadlines", label: "Scadenze pronostico", description: "Quando sta per chiudersi un pronostico aperto." },
];

export function NotificationSettingsPage({
  initialPreferences,
  vapidPublicKey,
}: {
  initialPreferences: NotificationPreferenceValues;
  vapidPublicKey: string | null;
}) {
  const [preferences, setPreferences] = useState(initialPreferences);
  const [permission, setPermission] = useState<PushPermissionStatus>("prompt");
  const nativePush = useNativePushPlatform();
  const [error, setError] = useState<string | null>(null);
  const [pendingKey, setPendingKey] = useState<string | null>(null);
  const [retrying, setRetrying] = useState(false);

  useEffect(() => {
    void getPushPermissionStatus().then(setPermission);
  }, []);

  const unavailable = isWebPushUnavailable(nativePush, vapidPublicKey);
  const action = pushPermissionAction(permission, unavailable);

  async function toggle(key: keyof NotificationPreferenceValues) {
    const next = !preferences[key];
    setPendingKey(key);
    setError(null);
    const previous = preferences;
    setPreferences({ ...preferences, [key]: next });
    try {
      const response = await fetch("/api/notifications/preferences", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ [key]: next }),
      });
      const payload = (await response.json().catch(() => ({}))) as {
        message?: string;
        result?: NotificationPreferenceValues;
      };
      if (!response.ok) {
        setPreferences(previous);
        setError(payload.message ?? "Salvataggio non riuscito.");
        return;
      }
      if (payload.result) setPreferences(payload.result);
    } catch {
      setPreferences(previous);
      setError("Errore di rete. Riprova.");
    } finally {
      setPendingKey(null);
    }
  }

  async function enablePermission() {
    setRetrying(true);
    setError(null);
    let result = await ensurePushPermissionAndRegister({ requestPermission: true });
    if (result.status === "unsupported" && vapidPublicKey) {
      result = await registerWebPushSubscription(vapidPublicKey);
    }
    setPermission(await getPushPermissionStatus());
    if (result.status === "error") setError(result.message);
    if (result.status === "unsupported") {
      setError(
        vapidPublicKey
          ? "Questo browser non supporta le notifiche push."
          : "Le notifiche push sul browser non sono disponibili. Usa l'app sul telefono.",
      );
    }
    setRetrying(false);
  }

  return (
    <PageContainer className={styles.profile}>
      <AccountSubheader
        kicker="Gestione"
        lead="Scegli quali avvisi ricevere. Le ore silenziose sono 22:00–08:00 (Europe/Rome)."
        title="Notifiche"
      />

      <div className={styles.content}>
        <section className={styles.settings} aria-labelledby="push-permission-title">
          <p className={styles.kicker}>Permesso</p>
          <h2 id="push-permission-title">Stato del permesso</h2>
          <p className={styles.settingsIntro}>
            {pushPermissionLabel(permission, unavailable)}
            {action === "retry" ? (
              <>
                <br />
                {PUSH_DENIED_HINT}
              </>
            ) : null}
          </p>
          {action ? (
            <button
              className={styles.textButton}
              disabled={retrying}
              onClick={() => void enablePermission()}
              type="button"
            >
              {retrying ? "Attivazione..." : action === "enable" ? "Attiva le notifiche" : "Riprova"}
            </button>
          ) : null}
        </section>

        <section className={styles.settings} aria-labelledby="push-types-title">
          <p className={styles.kicker}>Tipi</p>
          <h2 id="push-types-title">Cosa vuoi ricevere</h2>
          <p className={styles.settingsIntro}>
            Lo stesso interruttore vale per inbox e push. Niente email.
          </p>
          <div className={styles.settingGroup}>
            {TOGGLES.map((item) => {
              const on = preferences[item.key];
              return (
                <div className={styles.settingRow} key={item.key}>
                  <div>
                    <span>{item.label}</span>
                    <p className={styles.settingDescription}>{item.description}</p>
                  </div>
                  <button
                    aria-checked={on}
                    aria-label={item.label}
                    className={on ? `${styles.switch} ${styles.switchOn}` : styles.switch}
                    disabled={pendingKey === item.key}
                    onClick={() => void toggle(item.key)}
                    role="switch"
                    type="button"
                  />
                </div>
              );
            })}
          </div>
          {error && (
            <p className={styles.formError} role="alert">
              {error}
            </p>
          )}
        </section>

        <p className={styles.settingsIntro}>
          <Link className={styles.textLink} href={"/profile/impostazioni" as Route}>
            Torna alle impostazioni
          </Link>
        </p>
      </div>
    </PageContainer>
  );
}
