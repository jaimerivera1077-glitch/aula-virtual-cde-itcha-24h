#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p data/uploads
exec node server/index.mjs
