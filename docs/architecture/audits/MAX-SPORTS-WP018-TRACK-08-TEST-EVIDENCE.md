<!-- coderabbit-ai-generated:v1 -->

# WP018 · TRACK 08 TEST EVIDENCE

## LIVE / VISION / REPLAY · TESTED_SYNTHETIC

2 focused passes. Both leagues: remove sequence 2, observe pending 3 and 4, ingest complete history, recover reviewed offsets 0 and 20 seconds with two unavailable entries and two journal revisions.

From repository root (Node 24.21.0, Vitest 5.0.5, inherited lockfile):

```sh
node_modules/.bin/vitest run --maxWorkers=2 apps/worker/test/sports-twins.test.ts
npm run typecheck -w @portal/worker
npm run typecheck -w @portal/pages
```

Final shared run 27 passed, 0 failed, 0 skipped in isolated D1. Both type checks passed. Test names start with the track number. Subsets are partitions, not additional suites. No provider calls.