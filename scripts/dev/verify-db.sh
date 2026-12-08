#!/usr/bin/env bash
set -euo pipefail

# shellcheck source=common.sh
source "$(dirname "${BASH_SOURCE[0]}")/common.sh"
# npm run (and some Node managers) set npm_config_prefix; nvm refuses to switch.
unset npm_config_prefix
dev_load_nvm
set +u
nvm use
nvm_node_bin="$(nvm which current)"
PATH="$(dirname "$nvm_node_bin"):${PATH}"
export PATH
hash -r
set -u
echo "Node: $(node -v)"

require_docker

CONTAINER="leonessa-dev-db"
PSQL_USER="leonessa"
CREATED_VERIFY_DB=0

redact_urls() {
  sed -E 's#(postgres(ql)?://)[^[:space:]"'\'']+#\1[redacted]#g'
}

run_filtered() {
  local status
  set +e
  "$@" 2>&1 | redact_urls
  status=${PIPESTATUS[0]}
  set -e
  return "$status"
}

require_dev_db_container() {
  local name running
  if ! name="$(docker inspect -f '{{.Name}}' "$CONTAINER" 2>/dev/null)"; then
    echo "Container ${CONTAINER} assente. Avvia lo stack con scripts/dev/up.sh e riprova." >&2
    exit 1
  fi
  if [[ "$name" != "/${CONTAINER}" ]]; then
    echo "Container inatteso: ${name}. Atteso /${CONTAINER}." >&2
    exit 1
  fi
  running="$(docker inspect -f '{{.State.Running}}' "$CONTAINER")"
  if [[ "$running" != "true" ]]; then
    echo "Container ${CONTAINER} non è in esecuzione." >&2
    exit 1
  fi
}

psql_exec() {
  local db="$1"
  shift
  docker exec "$CONTAINER" psql -U "$PSQL_USER" -d "$db" -v ON_ERROR_STOP=1 "$@"
}

load_password_file() {
  PASSWORD_FILE="${DEV_DB_PASSWORD_FILE:-$ROOT/.secrets/dev-db-password}"
  if [[ ! -f "$PASSWORD_FILE" ]]; then
    echo "File password assente: ${PASSWORD_FILE}" >&2
    exit 1
  fi
  if [[ ! -s "$PASSWORD_FILE" ]]; then
    echo "File password vuoto: ${PASSWORD_FILE}" >&2
    exit 1
  fi
  export VERIFY_PASSWORD_FILE="$PASSWORD_FILE"
}

validate_db_name() {
  case "$VERIFY_DB_NAME" in
    leonessa_dev | postgres | template*)
      echo "Nome database rifiutato: ${VERIFY_DB_NAME}. leonessa_dev, postgres e template* non si toccano." >&2
      exit 1
      ;;
  esac
  if [[ ! "$VERIFY_DB_NAME" =~ ^leonessa_(verify|test)[a-z0-9_]*$ ]]; then
    echo "VERIFY_DB_NAME non ammesso: ${VERIFY_DB_NAME}. Consentiti solo leonessa_verify* e leonessa_test*." >&2
    exit 1
  fi
}

drop_verify_db() {
  if [[ "${KEEP_VERIFY_DB:-}" == "1" ]]; then
    echo "KEEP_VERIFY_DB=1: database ${VERIFY_DB_NAME} lasciato."
    return 0
  fi
  if [[ "${CREATED_VERIFY_DB}" != "1" ]]; then
    return 0
  fi
  echo "Elimino il database temporaneo ${VERIFY_DB_NAME}."
  psql_exec postgres -c "DROP DATABASE IF EXISTS ${VERIFY_DB_NAME} WITH (FORCE);"
  CREATED_VERIFY_DB=0
}

build_database_url() {
  local encoded
  encoded="$(node -e 'const fs=require("fs"); const p=fs.readFileSync(process.env.VERIFY_PASSWORD_FILE,"utf8").trim(); if(!p){process.stderr.write("Il file della password del database è vuoto.\n"); process.exit(1);} process.stdout.write(encodeURIComponent(p));')"
  DATABASE_URL="postgresql://leonessa:${encoded}@127.0.0.1:5433/${VERIFY_DB_NAME}"
  export DATABASE_URL
  node -e '
    const raw = process.env.DATABASE_URL;
    if (!raw) {
      process.stderr.write("DATABASE_URL assente.\n");
      process.exit(1);
    }
    let parsed;
    try {
      parsed = new URL(raw);
    } catch {
      process.stderr.write("DATABASE_URL non valida.\n");
      process.exit(1);
    }
    if (parsed.hostname !== "127.0.0.1") {
      process.stderr.write("DATABASE_URL deve usare host 127.0.0.1.\n");
      process.exit(1);
    }
    if (parsed.port !== "5433") {
      process.stderr.write("DATABASE_URL deve usare porta 5433.\n");
      process.exit(1);
    }
    if (parsed.protocol !== "postgresql:" && parsed.protocol !== "postgres:") {
      process.stderr.write("DATABASE_URL deve essere postgresql.\n");
      process.exit(1);
    }
  '
}

snapshot_counts() {
  psql_exec "$VERIFY_DB_NAME" -Atc "
    SELECT t.tablename || E'\t' || (
      xpath(
        '/row/cnt/text()',
        query_to_xml(
          format('SELECT count(*) AS cnt FROM public.%I', t.tablename),
          false,
          true,
          ''
        )
      )
    )[1]::text
    FROM pg_tables AS t
    WHERE t.schemaname = 'public'
    ORDER BY t.tablename;
  "
}

run_seed_pair() {
  local label="$1"
  shift
  local first second
  first="$(mktemp)"
  second="$(mktemp)"
  echo "==> ${label} (run 1)"
  if ! run_filtered "$@"; then
    rm -f "$first" "$second"
    echo "${label} run 1 è fallita." >&2
    exit 1
  fi
  snapshot_counts >"$first"
  echo "==> ${label} (run 2)"
  if ! run_filtered "$@"; then
    rm -f "$first" "$second"
    echo "${label} run 2 è fallita." >&2
    exit 1
  fi
  snapshot_counts >"$second"
  echo "Conteggi ${label} run 1:"
  cat "$first"
  echo "Conteggi ${label} run 2:"
  cat "$second"
  if ! diff -q "$first" "$second" >/dev/null; then
    echo "I conteggi di ${label} divergono tra le due run." >&2
    diff -u "$first" "$second" >&2 || true
    rm -f "$first" "$second"
    exit 1
  fi
  echo "Diff ${label}: vuoto (conteggi identici)."
  rm -f "$first" "$second"
}

require_dev_db_container
load_password_file

VERIFY_DB_NAME="${VERIFY_DB_NAME:-leonessa_verify_$(date +%Y%m%d%H%M%S)_$$}"
validate_db_name

trap drop_verify_db EXIT INT TERM

existing="$(psql_exec postgres -tAc "SELECT 1 FROM pg_database WHERE datname = '${VERIFY_DB_NAME}'" | tr -d '[:space:]')"
if [[ "$existing" == "1" ]]; then
  echo "Il database ${VERIFY_DB_NAME} esiste già. Non lo cancello." >&2
  exit 1
fi

echo "Creo il database temporaneo ${VERIFY_DB_NAME}."
psql_exec postgres -c "CREATE DATABASE ${VERIFY_DB_NAME};"
CREATED_VERIFY_DB=1

build_database_url

expected_models="$(grep -c '^model ' prisma/schema.prisma || true)"
expected_tables="$((expected_models + 1))"
expected_migrations="$(find prisma/migrations -mindepth 2 -maxdepth 2 -name migration.sql | wc -l | tr -d '[:space:]')"

echo "Modelli nello schema: ${expected_models}. Tabelle attese (modelli + _prisma_migrations): ${expected_tables}."
echo "File migration.sql nel repo: ${expected_migrations}."

echo "==> prisma migrate deploy"
if ! run_filtered npx prisma migrate deploy; then
  echo "prisma migrate deploy è fallito." >&2
  exit 1
fi

echo "==> prisma migrate diff"
if ! run_filtered npx prisma migrate diff \
  --from-schema-datasource prisma/schema.prisma \
  --to-schema-datamodel prisma/schema.prisma \
  --exit-code; then
  echo "prisma migrate diff: schema e migrazioni non coincidono (atteso exit 0)." >&2
  exit 1
fi
echo "Diff migrazioni: vuoto."

actual_tables="$(psql_exec "$VERIFY_DB_NAME" -tAc "
  SELECT count(*)
  FROM information_schema.tables
  WHERE table_schema = 'public' AND table_type = 'BASE TABLE';
" | tr -d '[:space:]')"
actual_migrations="$(psql_exec "$VERIFY_DB_NAME" -tAc "
  SELECT count(*) FROM _prisma_migrations WHERE finished_at IS NOT NULL;
" | tr -d '[:space:]')"

echo "Tabelle public: ${actual_tables} (attese ${expected_tables})."
echo "Righe finite in _prisma_migrations: ${actual_migrations} (attese ${expected_migrations})."

if [[ "$actual_tables" != "$expected_tables" ]]; then
  echo "Numero di tabelle diverso da modelli+1." >&2
  exit 1
fi
if [[ "$actual_migrations" != "$expected_migrations" ]]; then
  echo "Numero di migrazioni applicate diverso dai file migration.sql." >&2
  exit 1
fi

run_seed_pair "prisma:seed" npm run prisma:seed

echo "==> una riga Competition per slug noto"
runtime_slug_count="$(psql_exec "$VERIFY_DB_NAME" -tAc "SELECT count(*) FROM \"Competition\" WHERE slug = 'leonessa-cup';" | tr -d '[:space:]')"
seed_slug_count="$(psql_exec "$VERIFY_DB_NAME" -tAc "SELECT count(*) FROM \"Competition\" WHERE slug = 'leonessa-cup-2026';" | tr -d '[:space:]')"
echo "Competition leonessa-cup: ${runtime_slug_count} (attesa 1)."
echo "Competition leonessa-cup-2026: ${seed_slug_count} (attesa 1)."
if [[ "$runtime_slug_count" != "1" || "$seed_slug_count" != "1" ]]; then
  echo "Attesa esattamente una riga Competition per ciascuno slug leonessa-cup e leonessa-cup-2026." >&2
  exit 1
fi

run_seed_pair "dev-accounts" npm run dev:accounts
run_seed_pair "sandbox:seed" env APP_SANDBOX_MODE=true npm run sandbox:seed
run_seed_pair "economy:seed" npm run economy:seed

echo "Verifica migrazioni e seed completata su ${VERIFY_DB_NAME}."
