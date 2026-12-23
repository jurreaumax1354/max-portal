#!/usr/bin/env bash
# Run from the checkout root. Workerd cannot construct Node's DatabaseSync.
set -euo pipefail
node_modules/.bin/vitest run --config tests/unit/vitest.marketplace.config.ts --maxWorkers=2
node_modules/.bin/vitest run --maxWorkers=2 \
  apps/worker/test/{api,chess-reviews,cors,crypto-and-cors,customer-payments,embedding-service,marketplace-sports-proxy,private-inventory,wardrobe-checkout}.test.ts \
  tests/acceptance/{fulfillment-integrity,identity-isolation,marketplace-customer-journey}.spec.ts \
  tests/integration/marketplace-*.spec.ts tests/integration/mmos-evidence.spec.ts \
  tests/unit/{marketplace-interest,marketplace-order-history,marketplace-wp014,sports-entitlement}.spec.ts \
  tests/unit/mmos-*.spec.ts tests/unit/revenue-*.spec.* tests/unit/chess-permission-local.test.ts \
  tests/unit/sports/{mission-control-telemetry,providers-telemetry}.test.ts
