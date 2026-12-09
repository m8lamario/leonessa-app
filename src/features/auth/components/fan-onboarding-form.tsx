"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

import { Button } from "@/shared/components/ui";
import {
  WEB_PUSH_UNAVAILABLE_COPY,
  ensurePushPermissionAndRegister,
  registerWebPushSubscription,
  useNativePushPlatform,
} from "@/features/notifications";
import { captureFanEvent } from "@/lib/analytics";

import styles from "../auth.module.css";

export type FanOnboardingTeamOption = {
  id: string;
  name: string;
  schoolId: string;
  schoolName: string;
  fromUserSchool: boolean;
};

type Step = "team" | "notifications";

export function FanOnboardingForm({
  teams,
  webPushAvailable,
  vapidPublicKey,
  userId,
}: {
  teams: FanOnboardingTeamOption[];
  webPushAvailable: boolean;
  vapidPublicKey: string | null;
  userId?: string;
}) {
  const router = useRouter();
  const [step, setStep] = useState<Step>("team");
  const [favoriteTeamId, setFavoriteTeamId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [pushMessage, setPushMessage] = useState<string | null>(null);
  const nativePush = useNativePushPlatform();

  const canEnablePush = nativePush || webPushAvailable || Boolean(vapidPublicKey);

  async function submit(payload: { favoriteTeamId?: string | null; skipped?: boolean }) {
    const response = await fetch("/api/account/fan-onboarding", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (!response.ok) {
      const body = (await response.json().catch(() => ({}))) as { message?: string };
      throw new Error(body.message ?? "Non è stato possibile salvare.");
    }
  }

  async function finish(skipped: boolean) {
    setPending(true);
    setError(null);
    try {
      await submit({
        favoriteTeamId,
        skipped,
      });
      router.push("/dashboard");
      router.refresh();
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "Errore imprevisto.");
      setPending(false);
    }
  }

  async function enableNotifications() {
    setPending(true);
    setError(null);
    try {
      let result = await ensurePushPermissionAndRegister({ requestPermission: true });
      if (result.status === "unsupported" && vapidPublicKey) {
        result = await registerWebPushSubscription(vapidPublicKey);
      }
      const platform = nativePush ? "android" : webPushAvailable || vapidPublicKey ? "web" : "unsupported";
      if (result.status === "unsupported") {
        captureFanEvent(
          "notification_permission",
          { platform, result: "skipped" },
          userId,
        );
        setPushMessage(
          webPushAvailable
            ? "Puoi attivare le notifiche del browser dalle impostazioni."
            : WEB_PUSH_UNAVAILABLE_COPY,
        );
      } else if (result.status === "denied") {
        captureFanEvent("notification_permission", { platform, result: "denied" }, userId);
        setPushMessage("Permesso negato. Puoi riprovare dalle impostazioni.");
      } else if (result.status === "error") {
        setPushMessage(result.message);
      } else if (result.status === "registered") {
        captureFanEvent("notification_permission", { platform, result: "granted" }, userId);
        setPushMessage("Notifiche attivate.");
      }
      captureFanEvent(
        "fan_onboarding_step",
        { step: "notifications", action: "completed" },
        userId,
      );
      await submit({ favoriteTeamId, skipped: false });
      router.push("/dashboard");
      router.refresh();
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "Errore imprevisto.");
      setPending(false);
    }
  }

  if (step === "team") {
    return (
      <div className={styles.step}>
        <h3>Scegli la squadra del cuore</h3>
        <p>Qualsiasi squadra della Leonessa Cup. Quelle della tua scuola sono in cima.</p>
        <div className={styles.schoolResults} role="listbox" aria-label="Squadre">
          {teams.length === 0 ? (
            <p className={styles.emptySchools}>Nessuna squadra disponibile al momento.</p>
          ) : (
            teams.map((team) => (
              <button
                key={team.id}
                className={favoriteTeamId === team.id ? styles.schoolOptionSelected : styles.schoolOption}
                onClick={() => setFavoriteTeamId(team.id)}
                type="button"
              >
                <span className={styles.schoolBadge}>{team.name.slice(0, 2).toUpperCase()}</span>
                <span>
                  {team.name}
                  <small>{team.fromUserSchool ? "La tua scuola" : team.schoolName}</small>
                </span>
              </button>
            ))
          )}
        </div>
        {error && <p className={styles.error}>{error}</p>}
        <div className={styles.stepActions}>
          <Button
            className={styles.stepCta}
            disabled={pending || !favoriteTeamId}
            onClick={() => {
              captureFanEvent(
                "fan_onboarding_step",
                { step: "team", action: "completed" },
                userId,
              );
              setStep("notifications");
            }}
          >
            Continua
          </Button>
        </div>
        <button
          className={styles.forgotPassword}
          disabled={pending}
          onClick={() => {
            captureFanEvent("fan_onboarding_step", { step: "team", action: "skipped" }, userId);
            setFavoriteTeamId(null);
            setStep("notifications");
          }}
          type="button"
        >
          Salta
        </button>
      </div>
    );
  }

  if (!canEnablePush) {
    return (
      <div className={styles.step}>
        <h3>Attiva le notifiche</h3>
        <p>{WEB_PUSH_UNAVAILABLE_COPY}</p>
        {error && <p className={styles.error}>{error}</p>}
        <div className={styles.stepActions}>
          <Button
            className={styles.stepCta}
            disabled={pending}
            onClick={() => {
              captureFanEvent(
                "fan_onboarding_step",
                { step: "notifications", action: "completed" },
                userId,
              );
              void finish(false);
            }}
          >
            {pending ? "Salvataggio..." : "Continua"}
          </Button>
        </div>
        <button
          className={styles.forgotPassword}
          disabled={pending}
          onClick={() => {
            captureFanEvent(
              "fan_onboarding_step",
              { step: "notifications", action: "skipped" },
              userId,
            );
            void finish(true);
          }}
          type="button"
        >
          Salta
        </button>
      </div>
    );
  }

  return (
    <div className={styles.step}>
      <h3>Attiva le notifiche</h3>
      <p>
        Gol, calcio d&apos;inizio e scadenze delle partite che segui. Niente email. Puoi cambiare
        tutto dalle impostazioni.
      </p>
      {pushMessage && <p className={styles.success}>{pushMessage}</p>}
      {error && <p className={styles.error}>{error}</p>}
      <div className={styles.stepActions}>
        <Button className={styles.stepCta} disabled={pending} onClick={() => void enableNotifications()}>
          {pending ? "Attivazione..." : "Attiva le notifiche"}
        </Button>
      </div>
      <button
        className={styles.forgotPassword}
        disabled={pending}
        onClick={() => {
          captureFanEvent(
            "fan_onboarding_step",
            { step: "notifications", action: "skipped" },
            userId,
          );
          void finish(true);
        }}
        type="button"
      >
        Salta
      </button>
    </div>
  );
}
