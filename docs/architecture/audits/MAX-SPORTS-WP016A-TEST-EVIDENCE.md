<!-- coderabbit-ai-generated:v1 -->

# WP016 · A · Test evidence

Repository root, Bash; Node 24.21.0, Vitest 5.0.5, locked npm dependencies, local Cloudflare pool and disposable Miniflare D1 only. No remote bindings invoked. Commands (console redirects omitted):

```bash
node_modules/.bin/vitest run --maxWorkers=2 apps/worker/test/sports-{qualification,timeline}.test.ts
npm run typecheck -w @portal/worker
npm run typecheck -w @portal/pages
mkdir -p "$WORKSPACE_ROOT/output/timeline"
SPORTS_TIMELINE_DIR="$WORKSPACE_ROOT/output/timeline" node --test tests/integration/sports-timeline.test.mjs
```

Final: 13 A + 9 B/shared Vitest tests, 1 B Node integration; **23 fresh passes, zero final failures/skips**. Both TypeScript checks passed. Earlier 19/20 run: test expected a numeric game count instead of the canonical ID list; corrected to check membership and length. Initial worker compile found nullable publication time; unknown time now fails closed. Intermediate runs, typechecks, and manual browser checks do not add tests. Reused 180 predecessor passes by equivalent inputs (159 WP014, 21 WP015, including WP015's 12 history, 8 comparison, 1 reconstruction). See predecessor TEST-EVIDENCE documents for those exact commands. No full repository run.

The 13 `sports-qualification.test.ts` cases cover distinct scoped identifiers and stable frame-order hashes; repeated opponents/windows and multi-measure reuse; shared packet/play IDs, hashes, sources and removals; prior reuse without duplicate plays; missing identities and cluster keys; contradictory records; version mismatch; each cutoff clock, recent restriction and unknown opportunities. Four synthetic cluster experiments hold the opposing rate at 2/5. Focal raw rates 9/9, 7/9, 6/9, 5/9 become 5/5, 3/5, 2/5, 1/5 under equal clusters: consistent, weaker, disappears, reverses. Missing cluster summary yields UNASSESSABLE. All seven statuses exercised. Shared tests check the original pooled vector, windows, support and read-back integrity.

Synthetic offline research only. WP013 unrecovered continuation: **NOT ASSESSED**.

**Live forecasting: NO-GO unless separately authorized and validated.**

**Production release: NO-GO unless separately authorized and validated.**
