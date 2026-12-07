#!/usr/bin/env bash
set -euo pipefail

# shellcheck source=common.sh
source "$(dirname "${BASH_SOURCE[0]}")/common.sh"
dev_load_nvm
set +u
nvm use
set -u

require_docker
echo "Node: $(node -v)"
echo "Container del progetto leonessa-dev:"
compose ps --format "table {{.Name}}\t{{.Status}}\t{{.Ports}}"
echo "Porte:"
print_port 3000
print_port 3100
print_port 5433
