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
compose down --remove-orphans
echo "App e container di sviluppo fermati. Il volume leonessa-dev-pgdata è ancora presente."
