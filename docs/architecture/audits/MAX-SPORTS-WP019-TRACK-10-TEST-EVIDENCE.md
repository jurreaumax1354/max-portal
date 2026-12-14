<!-- coderabbit-ai-generated:v1 -->

# WP019 · TRACK 10 TEST EVIDENCE

## Digital Twins · PARTIAL PASS

From the repository root, Node 24.21.0, locked dependencies, Vitest 5.0.5 and isolated Miniflare D1:

`node_modules/.bin/vitest run --maxWorkers=2 apps/worker/test/sports-broadcast.test.ts`

Prefix 10: 4 passed, 0 failed, 0 skipped, included once in the shared 24. Both sports rejected invalid positions, identities, confidence and clock. Missing ball was explicit. Scenario and state fingerprints, offsets and packet membership agree. See rendering report for visual evidence.

Browser: `node tests/integration/sports-broadcast.browser.mjs` in authenticated shared Chromium. See integration acceptance and recordings.

Local synthetic implementation only. No real-data or operational acceptance.