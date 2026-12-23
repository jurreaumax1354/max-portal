#!/usr/bin/env bash
set -euo pipefail
root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
scratch="$(mktemp -d)"
trap 'rm -rf -- "$scratch"' EXIT
"$root/node_modules/.bin/tsc" --module commonjs --target es2022 --strict --skipLibCheck \
  --resolveJsonModule --esModuleInterop --outDir "$scratch" "$root/scripts/check-space-links.ts"
printf '{"type":"commonjs"}\n' > "$scratch/package.json"
node "$scratch/scripts/check-space-links.js"
