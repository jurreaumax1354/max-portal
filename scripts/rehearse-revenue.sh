#!/usr/bin/env bash
set -euo pipefail
root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
scratch="$(mktemp -d)"
trap 'rm -rf -- "$scratch"' EXIT
"$root/node_modules/.bin/tsc" --module commonjs --target es2022 --strict --skipLibCheck \
  --outDir "$scratch" "$root/scripts/rehearse-revenue.ts"
printf '{"type":"commonjs"}\n' > "$scratch/package.json"
node "$scratch/scripts/rehearse-revenue.js" "$@"
