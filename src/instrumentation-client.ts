// This file configures the initialization of Sentry on the client.
// The added config here will be used whenever a users loads a page in their browser.
// https://docs.sentry.io/platforms/javascript/guides/nextjs/

import * as Sentry from "@sentry/nextjs";

const PRODUCTION_BROWSER_DSN =
  "https://e01547ec91f4e4d0fb6d7bfd587ceead@o4508361239625728.ingest.de.sentry.io/4511927340892240";

const dsn =
  process.env.NEXT_PUBLIC_SENTRY_DSN ||
  (process.env.NODE_ENV === "production" ? PRODUCTION_BROWSER_DSN : undefined);

if (dsn) {
  Sentry.init({
    dsn,

    // Add optional integrations for additional features
    integrations: [Sentry.replayIntegration()],

    // Define how likely traces are sampled. Adjust this value in production, or use tracesSampler for greater control.
    tracesSampleRate: 1,
    // Enable logs to be sent to Sentry
    enableLogs: true,

    // Define how likely Replay events are sampled.
    // This sets the sample rate to be 10%. You may want this to be 100% while
    // in development and sample at a lower rate in production
    replaysSessionSampleRate: 0.1,

    // Define how likely Replay events are sampled when an error occurs.
    replaysOnErrorSampleRate: 1.0,

    dataCollection: {
      // To disable sending user data and HTTP bodies, uncomment the lines below. For more info visit:
      // https://docs.sentry.io/platforms/javascript/guides/nextjs/configuration/options/#dataCollection
      // userInfo: false,
      // httpBodies: [],
    },
  });
}

export const onRouterTransitionStart: typeof Sentry.captureRouterTransitionStart = (
  href,
  navigationType,
) => {
  if (!dsn) return;
  Sentry.captureRouterTransitionStart(href, navigationType);
};
