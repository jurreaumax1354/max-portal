<!-- coderabbit-ai-generated:v1 -->

# WP018 · TRACK 09 TEST EVIDENCE

## BEEMAX / ICV / GOVERNANCE · TESTED_SYNTHETIC

1 focused passes. Test requires Governor for prediction, consumes an authorized games request, denies over-limit use and unverified runtime. Track 10 separately checks session and tenant isolation.

From repository root (Node 24.21.0, Vitest 5.0.5, inherited lockfile):

```sh
node_modules/.bin/vitest run --maxWorkers=2 apps/worker/test/sports-twins.test.ts
npm run typecheck -w @portal/worker
npm run typecheck -w @portal/pages
```

Final shared run 27 passed, 0 failed, 0 skipped in isolated D1. Both type checks passed. Test names start with the track number. Subsets are partitions, not additional suites. No provider calls.