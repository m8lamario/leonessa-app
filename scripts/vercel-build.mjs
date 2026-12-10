import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { selectMigrateDatabaseUrl } from "./migrate-url.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function run(bin, args, env = process.env) {
  const executable = path.join(root, "node_modules", ".bin", bin);
  const result = spawnSync(executable, args, {
    cwd: root,
    env,
    stdio: "inherit",
  });

  if (result.error) {
    console.error(result.error.message);
    process.exit(1);
  }

  if (result.status !== 0) {
    process.exit(result.status ?? 1);
  }
}

run("prisma", ["generate"]);

if (process.env.VERCEL_ENV === "production") {
  const selection = selectMigrateDatabaseUrl(process.env);
  if (selection.usedDirectHost) {
    console.log("using direct host for migrate");
  } else {
    console.log("using DATABASE_URL for migrate");
  }
  const migrateEnv = { ...process.env };
  if (selection.url !== undefined) {
    migrateEnv.DATABASE_URL = selection.url;
  }
  run("prisma", ["migrate", "deploy"], migrateEnv);
} else {
  console.log(`migrate deploy saltato: VERCEL_ENV=${process.env.VERCEL_ENV ?? "(non impostato)"}`);
}

run("next", ["build"]);
