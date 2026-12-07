#!/usr/bin/env bash
set -euo pipefail

# shellcheck source=common.sh
source "$(dirname "${BASH_SOURCE[0]}")/common.sh"
dev_load_nvm
set +u
nvm use
set -u

require_docker
ensure_password_file
ensure_env_file
start_database
start_app

echo "Stack di sviluppo su."
echo "Postgres: 127.0.0.1:5433 (leonessa-dev-db, database leonessa_dev)."
echo "App: http://127.0.0.1:3100."
echo "Porta 3000: libera per un next dev interattivo."
