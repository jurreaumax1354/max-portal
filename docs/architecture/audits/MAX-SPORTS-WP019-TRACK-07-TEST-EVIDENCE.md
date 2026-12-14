<!-- coderabbit-ai-generated:v1 -->

# WP019 · TRACK 07 TEST EVIDENCE

## Product · PASS

From the repository root, Node 24.21.0, locked dependencies, Vitest 5.0.5 and isolated Miniflare D1:

`node_modules/.bin/vitest run --maxWorkers=2 apps/worker/test/sports-broadcast.test.ts`

Prefix 07: 1 passed, 0 failed, 0 skipped, included once in the shared 24. Stale cutoff rejected, scoped read succeeds and a different tenant sees no records. Both browser journeys saved, reopened and returned. A prior case was visible after launcher restart.

Browser: `node tests/integration/sports-broadcast.browser.mjs` in authenticated shared Chromium. See integration acceptance and recordings.

Local synthetic implementation only. No real-data or operational acceptance.