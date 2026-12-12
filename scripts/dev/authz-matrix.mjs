#!/usr/bin/env node
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "../..");
const PASSWORD_FILE = join(ROOT, ".secrets", "dev-accounts-password");
const DEFAULT_BASE_URL = "http://127.0.0.1:3100";

const ACCOUNTS = {
  admin: "dev-admin@leonessa.test",
  organizer: "dev-organizer@leonessa.test",
  player: "dev-player@leonessa.test",
  staff: "dev-staff@leonessa.test",
  "school-rep": "dev-school-rep@leonessa.test",
  multi: "dev-multi@leonessa.test",
  revoked: "dev-revoked@leonessa.test",
  unverified: "dev-unverified@leonessa.test",
};

const USER_LIKE = ["player", "staff", "school-rep", "multi", "revoked", "unverified"];

function parseArgs(argv) {
  const args = { baseUrl: DEFAULT_BASE_URL, json: false };
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (token === "--json") args.json = true;
    else if (token === "--base-url") {
      args.baseUrl = argv[i + 1] ?? "";
      i += 1;
    } else if (token.startsWith("--base-url=")) {
      args.baseUrl = token.slice("--base-url=".length);
    }
  }
  return args;
}

function assertLocalBaseUrl(raw) {
  let parsed;
  try {
    parsed = new URL(raw);
  } catch {
    console.error("Base URL non valida.");
    process.exit(1);
  }
  const host = parsed.hostname.toLowerCase();
  if (host !== "127.0.0.1" && host !== "localhost") {
    console.error("Host non locale rifiutato. Usa 127.0.0.1 o localhost.");
    process.exit(1);
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    console.error("Schema URL non ammesso.");
    process.exit(1);
  }
  return parsed.origin;
}

function loadPassword() {
  if (!existsSync(PASSWORD_FILE) || !readFileSync(PASSWORD_FILE, "utf8").trim()) {
    console.error("Manca .secrets/dev-accounts-password. Lancia `npm run dev:accounts` e riprova.");
    process.exit(1);
  }
  return readFileSync(PASSWORD_FILE, "utf8").trim();
}

function cookieMapFromJar(jar) {
  return [...jar.entries()].map(([name, value]) => `${name}=${value}`).join("; ");
}

function storeCookies(jar, response) {
  const raw =
    typeof response.headers.getSetCookie === "function" ? response.headers.getSetCookie() : [];
  for (const header of raw) {
    const pair = header.split(";", 1)[0] ?? "";
    const eq = pair.indexOf("=");
    if (eq <= 0) continue;
    const name = pair.slice(0, eq).trim();
    const value = pair.slice(eq + 1).trim();
    if (!name) continue;
    if (/password|set-cookie|cookie|database_url/i.test(name)) continue;
    jar.set(name, value);
  }
}

function hasSessionCookie(jar) {
  return [...jar.keys()].some((name) => /session-token|session/i.test(name));
}

function expectedLabel(expected) {
  if (expected.kind === "statuses") return expected.statuses.join("|");
  if (expected.kind === "admin-sandbox") return "200|403-sandbox";
  return String(expected.status);
}

function isSandboxDisabledMessage(payload) {
  const message = typeof payload?.message === "string" ? payload.message : "";
  return /sandbox/i.test(message);
}

function parseBody(text) {
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return { message: text.slice(0, 200) };
  }
}

function matchesExpectation(expected, status, payload) {
  if (expected.kind === "statuses") return expected.statuses.includes(status);
  if (expected.kind === "admin-sandbox") {
    if (status === 200) return true;
    return status === 403 && isSandboxDisabledMessage(payload);
  }
  return status === expected.status;
}

function matrixRows() {
  const surfaces = [
    {
      method: "GET",
      path: "/api/admin/economy/overview",
      admin: { kind: "status", status: 200 },
      organizer: { kind: "status", status: 403 },
    },
    {
      method: "POST",
      path: "/api/admin/economy/adjust",
      body: {},
      admin: { kind: "statuses", statuses: [200, 400] },
      organizer: { kind: "status", status: 403 },
    },
    {
      method: "GET",
      path: "/api/admin/economy/configs",
      admin: { kind: "status", status: 200 },
      organizer: { kind: "status", status: 403 },
    },
    {
      method: "GET",
      path: "/api/admin/economy/rewards",
      admin: { kind: "status", status: 200 },
      organizer: { kind: "status", status: 403 },
    },
    {
      method: "GET",
      path: "/api/admin/fanta",
      admin: { kind: "admin-sandbox" },
      organizer: { kind: "status", status: 403 },
    },
    {
      method: "GET",
      path: "/api/dev/simulate-match-started",
      admin: { kind: "admin-sandbox" },
      organizer: { kind: "status", status: 403 },
    },
    {
      method: "GET",
      path: "/api/internal/fanta/scoring",
      admin: { kind: "status", status: 200 },
      organizer: { kind: "status", status: 403 },
    },
    {
      method: "POST",
      path: "/api/internal/notifications/kickoff",
      body: {},
      admin: { kind: "status", status: 200 },
      organizer: { kind: "status", status: 200 },
    },
    {
      method: "GET",
      path: "/api/admin/partners",
      admin: { kind: "status", status: 200 },
      organizer: { kind: "status", status: 200 },
    },
    {
      method: "GET",
      path: "/api/admin/leagues",
      admin: { kind: "status", status: 200 },
      organizer: { kind: "status", status: 403 },
    },
    {
      method: "GET",
      path: "/api/admin/roles/users?q=dev",
      admin: { kind: "status", status: 200 },
      organizer: { kind: "status", status: 200 },
    },
    {
      method: "POST",
      path: "/api/admin/roles",
      body: {},
      admin: { kind: "statuses", statuses: [400] },
      organizer: { kind: "statuses", statuses: [400] },
    },
  ];

  const rows = [];
  for (const surface of surfaces) {
    rows.push({
      account: "anonymous",
      email: "(anonymous)",
      method: surface.method,
      path: surface.path,
      body: surface.body,
      expected: { kind: "status", status: 401 },
    });
    rows.push({
      account: "admin",
      email: ACCOUNTS.admin,
      method: surface.method,
      path: surface.path,
      body: surface.body,
      expected: surface.admin,
    });
    rows.push({
      account: "organizer",
      email: ACCOUNTS.organizer,
      method: surface.method,
      path: surface.path,
      body: surface.body,
      expected: surface.organizer,
    });
    for (const account of USER_LIKE) {
      rows.push({
        account,
        email: ACCOUNTS[account],
        method: surface.method,
        path: surface.path,
        body: surface.body,
        expected: { kind: "status", status: 403 },
      });
    }
  }
  return rows;
}

async function request(baseUrl, jar, { method, path, body }) {
  const headers = {
    origin: baseUrl,
    cookie: cookieMapFromJar(jar),
  };
  if (body !== undefined) {
    headers["content-type"] = "application/json";
  }
  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
    redirect: "manual",
  });
  storeCookies(jar, response);
  const text = await response.text();
  return { status: response.status, payload: parseBody(text) };
}

async function login(baseUrl, email, password) {
  const jar = new Map();
  const csrfRes = await fetch(`${baseUrl}/api/auth/csrf`, {
    headers: { origin: baseUrl, cookie: cookieMapFromJar(jar) },
  });
  storeCookies(jar, csrfRes);
  const csrfPayload = parseBody(await csrfRes.text());
  const csrfToken = csrfPayload?.csrfToken;
  if (!csrfToken || typeof csrfToken !== "string") {
    throw new Error("csrf-missing");
  }
  const body = new URLSearchParams({
    csrfToken,
    email,
    password,
    json: "true",
    redirect: "false",
    callbackUrl: `${baseUrl}/dashboard`,
  });
  const loginRes = await fetch(`${baseUrl}/api/auth/callback/credentials`, {
    method: "POST",
    headers: {
      "content-type": "application/x-www-form-urlencoded",
      origin: baseUrl,
      cookie: cookieMapFromJar(jar),
    },
    body,
    redirect: "manual",
  });
  storeCookies(jar, loginRes);
  if (!hasSessionCookie(jar)) {
    throw new Error(`login-no-session:${loginRes.status}`);
  }
  return jar;
}

function roleSet(contexts) {
  return new Set((contexts ?? []).map((item) => item.role).filter(Boolean));
}

async function checkContexts(baseUrl, sessions) {
  const results = [];
  const cases = [
    {
      account: "multi",
      email: ACCOUNTS.multi,
      assert(roles) {
        return (
          roles.has("PLAYER") && roles.has("STAFF") && !roles.has("SCHOOL_REP") && roles.size >= 2
        );
      },
      detail: "PLAYER+STAFF, no SCHOOL_REP, >=2",
    },
    {
      account: "revoked",
      email: ACCOUNTS.revoked,
      assert(roles) {
        return (
          roles.has("USER") &&
          !roles.has("SCHOOL_REP") &&
          [...roles].every((role) => role === "USER")
        );
      },
      detail: "only USER",
    },
  ];

  for (const item of cases) {
    const jar = sessions.get(item.account);
    let ok = false;
    let actual = "login-missing";
    if (jar) {
      try {
        const { status, payload } = await request(baseUrl, jar, {
          method: "GET",
          path: "/api/account/contexts",
        });
        const contexts = payload?.data?.contexts ?? payload?.contexts ?? [];
        const roles = roleSet(Array.isArray(contexts) ? contexts : []);
        actual = `${status} roles=${[...roles].sort().join(",") || "(none)"}`;
        ok = status === 200 && item.assert(roles);
      } catch (error) {
        actual = error instanceof Error ? error.message : "request-failed";
      }
    }
    results.push({
      email: item.email,
      path: "GET /api/account/contexts",
      expected: item.detail,
      actual,
      ok,
    });
    console.log(
      `${item.email}\tGET /api/account/contexts\t${item.detail}\t${actual}\t${ok ? "ok" : "FAIL"}`,
    );
  }
  return results;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const baseUrl = assertLocalBaseUrl(args.baseUrl);
  const password = loadPassword();
  const rows = matrixRows();
  const sessions = new Map();
  const outcomes = [];

  for (const [account, email] of Object.entries(ACCOUNTS)) {
    try {
      sessions.set(account, await login(baseUrl, email, password));
    } catch (error) {
      const actual = error instanceof Error ? error.message : "login-failed";
      console.log(`${email}\tLOGIN\t200-session\t${actual}\tFAIL`);
      outcomes.push({
        email,
        path: "LOGIN",
        expected: "session",
        actual,
        ok: false,
      });
    }
  }

  for (const row of rows) {
    const jar = row.account === "anonymous" ? new Map() : sessions.get(row.account);
    let status = 0;
    let payload = null;
    let actual = "skipped-no-session";
    let ok = false;
    if (row.account === "anonymous" || jar) {
      try {
        const result = await request(baseUrl, jar ?? new Map(), row);
        status = result.status;
        payload = result.payload;
        actual = String(status);
        ok = matchesExpectation(row.expected, status, payload);
        if (row.expected.kind === "admin-sandbox" && status === 403 && !ok) {
          actual = `${status} (not sandbox message)`;
        }
      } catch (error) {
        actual = error instanceof Error ? error.message : "request-failed";
      }
    }
    const expected = expectedLabel(row.expected);
    outcomes.push({
      email: row.email,
      path: `${row.method} ${row.path}`,
      expected,
      actual,
      ok,
    });
    console.log(
      `${row.email}\t${row.method} ${row.path}\t${expected}\t${actual}\t${ok ? "ok" : "FAIL"}`,
    );
  }

  const contextOutcomes = await checkContexts(baseUrl, sessions);
  const all = [...outcomes, ...contextOutcomes];
  const failed = all.filter((item) => !item.ok);
  const summary = {
    baseUrl,
    total: all.length,
    passed: all.length - failed.length,
    failed: failed.length,
    failures: failed.map((item) => ({
      email: item.email,
      path: item.path,
      expected: item.expected,
      actual: item.actual,
    })),
  };

  if (args.json) {
    console.log(JSON.stringify(summary, null, 2));
  } else {
    console.log(
      `summary\tpassed=${summary.passed}\tfailed=${summary.failed}\ttotal=${summary.total}`,
    );
  }

  process.exit(failed.length === 0 ? 0 : 1);
}

main().catch((error) => {
  const message = error instanceof Error ? error.message : "unknown-error";
  if (/password|cookie|set-cookie|database_url/i.test(message)) {
    console.error("Esecuzione interrotta.");
  } else {
    console.error(message);
  }
  process.exit(1);
});
