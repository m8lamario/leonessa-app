import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function run(bin, args) {
  const executable = path.join(root, "node_modules", ".bin", bin);
  const result = spawnSync(executable, args, {
    cwd: root,
    env: process.env,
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
  run("prisma", ["migrate", "deploy"]);
} else {
  console.log(`migrate deploy saltato: VERCEL_ENV=${process.env.VERCEL_ENV ?? "(non impostato)"}`);
}

run("next", ["build"]);
