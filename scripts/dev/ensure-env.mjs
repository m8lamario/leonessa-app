import { randomBytes } from "node:crypto";
import { chmodSync, existsSync, lstatSync, readFileSync, writeFileSync } from "node:fs";

const passwordFile = process.argv[2];
const envFile = process.argv[3];

if (!passwordFile || !envFile) {
  console.error("Uso: ensure-env.mjs <password-file> <env-file>");
  process.exit(1);
}

const password = readFileSync(passwordFile, "utf8").trim();
if (!password) {
  console.error("Il file della password del database di sviluppo è vuoto.");
  process.exit(1);
}

const databaseUrl = `postgresql://leonessa:${encodeURIComponent(password)}@127.0.0.1:5433/leonessa_dev`;

function unquote(value) {
  const quoted =
    (value.startsWith('"') && value.endsWith('"') && value.length >= 2) ||
    (value.startsWith("'") && value.endsWith("'") && value.length >= 2);
  return quoted ? value.slice(1, -1) : value;
}

function readEnv(text) {
  const values = new Map();
  for (const line of text.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq <= 0) continue;
    const key = line.slice(0, eq).trim();
    values.set(key, unquote(line.slice(eq + 1).trim()));
  }
  return values;
}

function hostnameOf(value) {
  try {
    return new URL(value).hostname.toLowerCase();
  } catch {
    return null;
  }
}

function portOf(value) {
  try {
    return new URL(value).port;
  } catch {
    return "";
  }
}

if (existsSync(envFile) && lstatSync(envFile).isSymbolicLink()) {
  console.error(".env.local è un collegamento simbolico. Non lo modifico.");
  process.exit(1);
}

const existingText = existsSync(envFile) ? readFileSync(envFile, "utf8") : "";
const values = readEnv(existingText);
const currentUrl = values.get("DATABASE_URL");

if (
  currentUrl &&
  hostnameOf(currentUrl) !== "localhost" &&
  hostnameOf(currentUrl) !== "127.0.0.1"
) {
  console.error(
    "DATABASE_URL in .env.local non punta a localhost o 127.0.0.1. Lo stack di sviluppo non parte.",
  );
  process.exit(2);
}

const nextValues = new Map(values);
if (!currentUrl || portOf(currentUrl) === "5433") {
  nextValues.set("DATABASE_URL", databaseUrl);
}
if (!nextValues.get("AUTH_SECRET")) {
  nextValues.set("AUTH_SECRET", randomBytes(32).toString("base64url"));
}
if (!nextValues.get("NEXT_PUBLIC_APP_URL")) {
  nextValues.set("NEXT_PUBLIC_APP_URL", "http://127.0.0.1:3100");
}

function renderValue(value) {
  if (/[\s#"'\\]/.test(value)) {
    return `"${value.replaceAll("\\", "\\\\").replaceAll('"', '\\"')}"`;
  }
  return value;
}

const preferred = ["NEXT_PUBLIC_APP_URL", "DATABASE_URL", "AUTH_SECRET"];
const keys = [
  ...preferred.filter((key) => nextValues.has(key)),
  ...[...nextValues.keys()].filter((key) => !preferred.includes(key)),
];

const rendered = [
  "# Generato dagli script di sviluppo. Non versionare questo file.",
  ...keys.map((key) => `${key}=${renderValue(nextValues.get(key) ?? "")}`),
  "",
].join("\n");

writeFileSync(envFile, rendered, { mode: 0o600 });
chmodSync(envFile, 0o600);
console.log(".env.local pronto. I segreti non sono stati stampati.");
