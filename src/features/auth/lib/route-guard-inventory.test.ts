import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";

import { describe, expect, it } from "vitest";

const APP_ROOT = join(process.cwd(), "src/app");

const GUARD_RE =
  /requireCapability|requireScopedWrite|requireAnyCapability|requireUser|requirePrincipal|guardAdminSandbox|isAuthorizedCronRequest|handleLcsWebhookRequest/;

/** Public surfaces listed in the Fase 1 audit. Do not add product APIs here. */
const PUBLIC_ALLOWLIST = new Set([
  "src/app/login/page.tsx",
  "src/app/register/page.tsx",
  "src/app/forgot-password/page.tsx",
  "src/app/reset-password/page.tsx",
  "src/app/verify-email/page.tsx",
  "src/app/cup/dev/page.tsx",
  "src/app/sentry-example-page/page.tsx",
  "src/app/api/sentry-example-api/route.ts",
  "src/app/api/cup/matches/route.ts",
  "src/app/api/cup/teams/route.ts",
  "src/app/api/ranking/schools/route.ts",
  "src/app/api/referral/device/route.ts",
  "src/app/.well-known/apple-app-site-association/route.ts",
  "src/app/.well-known/assetlinks.json/route.ts",
  // Session-aware redirects; proxy matcher covers `/` and `/onboarding`.
  "src/app/page.tsx",
  "src/app/onboarding/page.tsx",
  "src/app/onboarding/fan/page.tsx",
  "src/app/condividi/partita/[matchId]/page.tsx",
  "src/app/condividi/settimana/[weekKey]/page.tsx",
  "src/app/condividi/squadra/[weekKey]/page.tsx",
  "src/app/condividi/mvp/[matchId]/page.tsx",
]);

const PUBLIC_PREFIXES = ["src/app/api/auth/"];

const PROXY_UNMATCHED_PREFIXES = ["/admin", "/ranking", "/live", "/notifiche", "/team", "/u", "/pronostici"];

function walkAppFiles(): string[] {
  const out: string[] = [];
  function visit(dir: string) {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const full = join(dir, entry.name);
      if (entry.isDirectory()) {
        visit(full);
        continue;
      }
      if (entry.name === "page.tsx" || entry.name === "route.ts") out.push(full);
    }
  }
  visit(APP_ROOT);
  return out.sort();
}

function toRepoPath(abs: string) {
  return relative(process.cwd(), abs).replaceAll("\\", "/");
}

function isAllowlisted(repoPath: string) {
  if (PUBLIC_ALLOWLIST.has(repoPath)) return true;
  return PUBLIC_PREFIXES.some((prefix) => repoPath.startsWith(prefix));
}

function isUnderAuthenticated(repoPath: string) {
  return repoPath.startsWith("src/app/(authenticated)/");
}

function routePathFromPage(repoPath: string): string | null {
  if (!repoPath.endsWith("/page.tsx")) return null;
  const rest = repoPath
    .slice("src/app/".length, -"/page.tsx".length)
    .replace(/^\(authenticated\)\//, "");
  if (rest === "") return "/";
  return `/${rest.replace(/\/page$/, "")}`;
}

function matchesUnmatchedPrefix(routePath: string) {
  return PROXY_UNMATCHED_PREFIXES.some(
    (prefix) => routePath === prefix || routePath.startsWith(`${prefix}/`),
  );
}

describe("route and page guard inventory", () => {
  const files = walkAppFiles();
  const authenticatedLayout = readFileSync(
    join(process.cwd(), "src/app/(authenticated)/layout.tsx"),
    "utf8",
  );

  it("requires a named guard, authenticated layout, or explicit public allowlist", () => {
    expect(authenticatedLayout).toContain("requirePrincipalForPage");
    const unguarded: string[] = [];
    for (const abs of files) {
      const repoPath = toRepoPath(abs);
      if (isAllowlisted(repoPath)) continue;
      if (isUnderAuthenticated(repoPath)) continue;
      const source = readFileSync(abs, "utf8");
      if (GUARD_RE.test(source)) continue;
      unguarded.push(repoPath);
    }
    expect(unguarded).toEqual([]);
  });

  it("covers proxy-unmatched pages via authenticated layout or a page guard", () => {
    const uncovered: string[] = [];
    for (const abs of files) {
      const repoPath = toRepoPath(abs);
      if (!repoPath.endsWith("/page.tsx")) continue;
      const routePath = routePathFromPage(repoPath);
      if (!routePath || !matchesUnmatchedPrefix(routePath)) continue;
      if (isUnderAuthenticated(repoPath)) continue;
      const source = readFileSync(abs, "utf8");
      if (GUARD_RE.test(source)) continue;
      uncovered.push(repoPath);
    }
    expect(uncovered).toEqual([]);
  });
});
