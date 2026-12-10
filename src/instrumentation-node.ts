/**
 * Node-only startup: imported from instrumentation.ts only when
 * NEXT_RUNTIME === "nodejs", so Edge instrumentation does not trace node:crypto.
 */
import "./env";
import "../sentry.server.config";

import { logFcmDisabledInDevelopmentOnce } from "@/features/notifications/server/fcm";

logFcmDisabledInDevelopmentOnce();
