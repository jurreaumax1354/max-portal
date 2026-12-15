<!-- coderabbit-ai-generated:v1 -->

# WP018 · TRACK 01 TEST EVIDENCE

## MAX-DATA · TESTED_SYNTHETIC

4 focused passes. Both leagues require four distinct period probes with drive (NFL) or possession (NBA) IDs. Invalid namespace, missing link, changed same-version packet, displaced identity and overlapping or late roster records tested; higher revision retained.

From repository root (Node 24.21.0, Vitest 5.0.5, inherited lockfile):

```sh
node_modules/.bin/vitest run --maxWorkers=2 apps/worker/test/sports-twins.test.ts
npm run typecheck -w @portal/worker
npm run typecheck -w @portal/pages
```

Final shared run 27 passed, 0 failed, 0 skipped in isolated D1. Both type checks passed. Test names start with the track number. Subsets are partitions, not additional suites. No provider calls.