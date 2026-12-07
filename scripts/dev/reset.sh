#!/usr/bin/env bash
set -euo pipefail

# shellcheck source=common.sh
source "$(dirname "${BASH_SOURCE[0]}")/common.sh"
dev_load_nvm
set +u
nvm use
set -u

require_docker
stop_app
ensure_password_file
assert_dev_volumes_only
echo "Cancello solo il volume Docker leonessa-dev-pgdata (dati finti di sviluppo)."
compose down -v --remove-orphans
ensure_env_file
start_database
start_app
echo "Database di sviluppo ricreato vuoto. App su http://127.0.0.1:3100."
