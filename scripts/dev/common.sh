# Shared helpers for the local dev stack. Source this file; do not execute it.
if [[ "${BASH_SOURCE[0]}" == "${0}" ]]; then
  echo "Questo file va incluso dagli altri script in scripts/dev." >&2
  exit 1
fi

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$ROOT"

SECRETS_DIR="$ROOT/.secrets"
PASSWORD_FILE="$SECRETS_DIR/dev-db-password"
ENV_FILE="$ROOT/.env.local"
APP_PID_FILE="$SECRETS_DIR/dev-app.pid"
APP_LOG_FILE="$SECRETS_DIR/dev-app.log"
APP_PORT="3100"

export COMPOSE_PROJECT_NAME="leonessa-dev"
export COMPOSE_FILE="$ROOT/docker-compose.dev.yml"

dev_load_nvm() {
  export NVM_DIR="${NVM_DIR:-$HOME/.nvm}"
  if [[ ! -s "$NVM_DIR/nvm.sh" ]]; then
    echo "nvm non trovato in $NVM_DIR." >&2
    exit 1
  fi
  set +u
  # shellcheck disable=SC1091
  . "$NVM_DIR/nvm.sh"
  set -u
}

require_docker() {
  if ! docker info >/dev/null 2>&1; then
    echo "Docker non è raggiungibile per questo utente. Non uso sudo e non tocco gli altri container." >&2
    exit 1
  fi
}

compose() {
  docker compose -f "$ROOT/docker-compose.dev.yml" --project-name leonessa-dev "$@"
}

ensure_password_file() {
  mkdir -p "$SECRETS_DIR"
  chmod 700 "$SECRETS_DIR"
  if [[ -s "$PASSWORD_FILE" ]]; then
    chmod 600 "$PASSWORD_FILE"
    return 0
  fi
  if ! command -v openssl >/dev/null 2>&1; then
    echo "openssl non è disponibile: non posso generare la password del database." >&2
    exit 1
  fi
  umask 077
  openssl rand -base64 24 | tr -d '\n' >"$PASSWORD_FILE"
  chmod 600 "$PASSWORD_FILE"
  echo "Creata la password locale in .secrets/dev-db-password."
}

ensure_env_file() {
  node "$ROOT/scripts/dev/ensure-env.mjs" "$PASSWORD_FILE" "$ENV_FILE"
}

port_listening() {
  local port="$1"
  ss -H -ltn "sport = :${port}" | grep -q .
}

assert_dev_volumes_only() {
  local volume
  while IFS= read -r volume; do
    [[ -z "$volume" ]] && continue
    if [[ "$volume" != leonessa-dev* ]]; then
      echo "Volume inatteso nel compose di sviluppo: ${volume}. Reset annullato." >&2
      exit 1
    fi
  done < <(compose config --volumes)
}

app_cwd() {
  readlink "/proc/${1}/cwd" 2>/dev/null || true
}

app_cmdline() {
  tr '\0' ' ' <"/proc/${1}/cmdline" 2>/dev/null || true
}

stop_app() {
  if [[ ! -f "$APP_PID_FILE" ]]; then
    return 0
  fi

  local pid cwd cmd
  pid="$(tr -cd '0-9' <"$APP_PID_FILE")"
  if [[ ! "$pid" =~ ^[0-9]+$ ]]; then
    rm -f "$APP_PID_FILE"
    return 0
  fi

  if kill -0 "$pid" 2>/dev/null; then
    cwd="$(app_cwd "$pid")"
    cmd="$(app_cmdline "$pid")"
    if [[ "$cwd" == "$ROOT" && "$cmd" == *"npm"* ]]; then
      kill -- "-$pid" 2>/dev/null || kill "$pid" 2>/dev/null || true
      local _
      for _ in 1 2 3 4 5 6 7 8 9 10; do
        kill -0 "$pid" 2>/dev/null || break
        sleep 0.5
      done
      if kill -0 "$pid" 2>/dev/null; then
        kill -9 -- "-$pid" 2>/dev/null || kill -9 "$pid" 2>/dev/null || true
      fi
    else
      echo "Il pid ${pid} non è l'app di sviluppo. Non lo termino." >&2
    fi
  fi

  rm -f "$APP_PID_FILE"
}

start_database() {
  echo "Avvio leonessa-dev-db su 127.0.0.1:5433."
  compose up -d --wait --wait-timeout 180 db
  echo "leonessa-dev-db è healthy."
}

start_app() {
  if [[ ! -x "$ROOT/node_modules/.bin/next" ]]; then
    echo "Installo le dipendenze con npm ci."
    npm ci
  fi

  if port_listening "$APP_PORT"; then
    local pid=""
    if [[ -f "$APP_PID_FILE" ]]; then
      pid="$(tr -cd '0-9' <"$APP_PID_FILE")"
    fi
    if [[ -n "$pid" ]] && kill -0 "$pid" 2>/dev/null; then
      echo "App già in ascolto su http://127.0.0.1:${APP_PORT}."
      return 0
    fi
    echo "La porta ${APP_PORT} è occupata da un altro processo. Non la tocco." >&2
    exit 1
  fi

  mkdir -p "$SECRETS_DIR"
  : >"$APP_LOG_FILE"
  setsid npm run dev -- --hostname 127.0.0.1 --port "$APP_PORT" >>"$APP_LOG_FILE" 2>&1 </dev/null &
  local pid="$!"
  echo "$pid" >"$APP_PID_FILE"

  local _
  for _ in $(seq 1 120); do
    if port_listening "$APP_PORT"; then
      # Next prints Ready before the instrumentation hook. Wait for that hook
      # so a refused DATABASE_URL does not look like a successful start.
      sleep 3
      if grep -q "Refusing to start" "$APP_LOG_FILE"; then
        echo "L'app ha rifiutato di partire: DATABASE_URL non è su localhost o 127.0.0.1." >&2
        exit 1
      fi
      if ! kill -0 "$pid" 2>/dev/null || ! port_listening "$APP_PORT"; then
        echo "L'app si è chiusa subito dopo l'avvio. Controlla .secrets/dev-app.log." >&2
        exit 1
      fi
      echo "App in ascolto su http://127.0.0.1:${APP_PORT}."
      return 0
    fi
    if ! kill -0 "$pid" 2>/dev/null; then
      echo "L'app si è chiusa in avvio. Controlla .secrets/dev-app.log." >&2
      exit 1
    fi
    if grep -q "Refusing to start" "$APP_LOG_FILE"; then
      echo "L'app ha rifiutato di partire: DATABASE_URL non è su localhost o 127.0.0.1." >&2
      exit 1
    fi
    sleep 1
  done

  echo "L'app non ha aperto la porta ${APP_PORT} in tempo. Controlla .secrets/dev-app.log." >&2
  exit 1
}

print_port() {
  local port="$1"
  local listeners
  listeners="$(ss -H -ltn "sport = :${port}" || true)"
  if [[ -z "$listeners" ]]; then
    echo "${port}: libera"
  else
    echo "${port}:"
    printf '%s\n' "$listeners"
  fi
}
