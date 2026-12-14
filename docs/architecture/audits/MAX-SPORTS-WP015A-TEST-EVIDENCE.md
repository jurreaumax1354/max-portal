<!-- coderabbit-ai-generated:v1 -->

# WP015 · A · Verification evidence

December 13, 2026 · `jurreaumax1354/max-portal` · `coderabbit/sports-intelligence-dual-track/87d26ef4` · `69b3a6e7887295409012caa3a3a3f42f305cdad4`. Offline synthetic NFL research only. WP013 missing continuation: **NOT ASSESSED**.

Ubuntu 26.04.1, Node 24.21.0, Vitest 5.0.5. Repository root, Bash, inherited lock and Vitest Cloudflare pool, remote bindings disabled. No AI binding invoked. Final commands exit 0:

```bash
node_modules/.bin/vitest run --maxWorkers=2 apps/worker/test/sports-{history-analysis,comparison}.test.ts
npm run typecheck -w @portal/worker
npm run typecheck -w @portal/pages
```

20 Vitest passes = **12 Track A** plus 8 shared/Track B, 0 failures, 0 skips. Both TS checks passed. Earlier iterations (not additional): `node_modules/.bin/vitest run --maxWorkers=2 apps/worker/test/sports-history-analysis.test.ts` 11 passes; same combined command initially 17 passes. Additional B and integration details in the B evidence file.

|Synthetic control|Observed result|
|---|---|
|Duplicate/conflicting game, focal conflict, reused packet; repeated opponent|Rejected identities; insufficient opponent support. Removing one of two leaves insufficient support.|
|Three consistent opponents, high-exposure third game|ROBUST_ACROSS_GAMES; first rate pooled 60% vs equal-game 66.67%; reversing input order identical.|
|One positive group, two ties|OPPONENT_DEPENDENT; removing the first changes direction to unaligned.|
|Opposing results within a repeated opponent|MIXED_OR_UNSTABLE.|
|Opposing contexts and extra unsupported stratum|CONTEXT_DEPENDENT; weights 18 and 6, unmatched 8 per unit. Offset reversals inside games also detected despite aligned pooled labels.|
|Disjoint down or missing rush flag|INSUFFICIENT_MULTI_GAME_SUPPORT. Missing opportunity leaves 3/4/4/4 eligible counts; no imputation.|
|Five deletion masks, original 3/4 vs 2/4 in both contrasts|Remove negative index 3: remains (3/3); remove positive 0: weaker (2/3); 0–1: disappears (1/2); 0–2: reverses (0/1); 0–3: unassessable (no exposure). Reverse profiles unchanged.|

Integrated synthetic pressure: game opportunities 6/8/10 per profile, pooled and common rates 75/75/25/25%, equal-game 73.89/73.89/26.11/26.11%. Two labels, weights 12 each. Removing weeks 1/2/3 leaves focal defense 77.78/75/71.43%, same direction. Deleting one pressure event per profile and game reduces weight 24 → 21, matched rates 71.43/71.43/14.29/14.29%. Inherited WP014 tests reused per combined report, not counted as new runs.

**Live forecasting: NO-GO unless separately authorized and validated.**

**Production release: NO-GO unless separately authorized and validated.**
