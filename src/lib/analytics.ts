export type FanAnalyticsEvent =
  | "fan_onboarding_step"
  | "notification_permission"
  | "prediction_submitted"
  | "share_card"
  | "daily_challenge_completed"
  | "notification_opened"
  | "weekly_vote_cast"
  | "mvp_vote_cast"
  | "support_choice"
  | "goal_clip_vote";

export type FanAnalyticsProperties = Record<string, string | number | boolean | null | undefined>;

type PosthogModule = typeof import("posthog-js");

let loading: Promise<PosthogModule | null> | null = null;

function posthogKey() {
  return process.env.NEXT_PUBLIC_POSTHOG_KEY?.trim() ?? "";
}

function canCapture() {
  return typeof window !== "undefined" && Boolean(posthogKey());
}

async function loadPosthog(): Promise<PosthogModule | null> {
  const key = posthogKey();
  if (!key || typeof window === "undefined") return null;
  if (!loading) {
    loading = import("posthog-js")
      .then((mod) => {
        const posthog = mod.default;
        if (!posthog.__loaded) {
          posthog.init(key, {
            api_host: process.env.NEXT_PUBLIC_POSTHOG_HOST ?? "https://eu.i.posthog.com",
            autocapture: false,
            capture_pageview: false,
            capture_pageleave: false,
            disable_session_recording: true,
            persistence: "memory",
            person_profiles: "identified_only",
          });
        }
        return mod;
      })
      .catch(() => null);
  }
  return loading;
}

export function captureFanEvent(
  event: FanAnalyticsEvent,
  properties?: FanAnalyticsProperties,
  distinctId?: string | null,
) {
  if (!canCapture()) return;
  void loadPosthog().then((mod) => {
    if (!mod) return;
    const posthog = mod.default;
    if (distinctId) {
      posthog.identify(distinctId);
    }
    posthog.capture(event, properties);
  });
}

export function isFanAnalyticsEnabled() {
  return Boolean(posthogKey());
}
