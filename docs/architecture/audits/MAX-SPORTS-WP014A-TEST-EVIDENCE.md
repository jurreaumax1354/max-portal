<!-- coderabbit-ai-generated:v1 -->

# WP014 · Track A — Test evidence

December 13, 2026 · `jurreaumax1354/max-portal` · `coderabbit/sports-intelligence-dual-track/87d26ef4` · `69b3a6e7887295409012caa3a3a3f42f305cdad4`. Local synthetic research only.

Ubuntu 26.04.1, Node 24.21.0, Vitest 5.0.5. Repository root, Bash, inherited Cloudflare pool with remote bindings disabled, temporary Miniflare D1. Commands below exited 0; zero failed or skipped. No external AI binding invoked.

```bash
node_modules/.bin/vitest run --maxWorkers=2 apps/worker/test/sports-{matched,geometry,matchup}.test.ts
node --test --test-concurrency=1 tests/integration/sports-{history-restart,pregame-restart,matchup-restore,sicm-restore,geometry-restore}.test.mjs
npm run typecheck -w @portal/worker
npm run typecheck -w @portal/pages
```

42 Vitest passes: 9 new, 14 WP013, 19 WP011. Five shared integration passes (history and pregame restart, matchup, SICM and geometry cold restores); includes legacy Game Center SSR. Both typechecks passed. Shared checks counted once overall. The two WP013 geometry SHA-256 values reproduced exactly: `ea294999a14398861d42381a57fa82aefebb5235bc5efffec006b5c38434ea93` and `693cfc303927c35bdc48790b686cabcee0f2988eb5d53faebea1e786a04365d9`.

`sports-matched.test.ts` uses 8:2 and 2:8 context mixtures in each paired direction. Each common cell has weight 2. Event counts are first direction high/low then reverse high/low. The same observations check reversed offensive beneficiary for explosive plays.

|Events|Raw pair|Matched pair|Result|
|---|---|---|---|
|8,2; 0,0|100% vs 0%|100% vs 0%|Remains|
|8,1; 1,0|90% vs 10%|75% vs 25%|Weaker|
|8,0; 2,0|80% vs 20%|50% vs 50%|Disappears|
|6,0; 2,2|60% vs 40%|37.5% vs 62.5%|Reverses|
|4,0; 2,2|40% vs 40%|25% vs 62.5%|Emerges|

Three one-variable disjoint-support controls (down, distance, score) and one missingness test covering unknown down, missing rush and blocking flags. Inherited tests cover disputed inputs, snapshots, quality, penalties, play exclusions and timeline. Synthetic only. No monorepo or production verification.

**Live forecasting: NO-GO unless separately authorized and validated.**

**Production release: NO-GO unless separately authorized and validated.**
