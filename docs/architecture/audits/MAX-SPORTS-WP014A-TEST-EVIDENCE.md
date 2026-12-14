<!-- coderabbit-ai-generated:v1 -->

# MAX-SPORTS-WP014A-TEST-EVIDENCE

`jurreaumax1354/max-portal` · `coderabbit/max-sports-repository-audit/4552b5cc` · 2026-12-13 · starting and ending HEAD `8a65a2695193370fff67b5ef3ea926edbb993db7`. Clean start, zero staged. Synthetic local research only. Live forecasting and production release: **NO-GO**.

`apps/worker/test/sports-context.test.ts` synthetic pressure by two downs, five yards to go, tied. Both contrasts have the same rates in these controlled examples.

|Case|First direction|Reverse|Raw vs reverse|Matched vs reverse|
|---|---|---|---|---|
|Retained|2/2, 1/2|1/2, 0/2|75:25%|75:25%|
|Weakened|8/8, 1/2|1/2, 0/8|90:10%|75:25%|
|Disappeared|8/8, 0/2|2/2, 0/8|80:20%|50:50%|
|Reversed|6/8, 0/2|2/2, 2/8|60:40%|37.5:62.5%|
|Disjoint|2/2, absent|absent, 0/2|100:0%|Withheld|

Unknown pre-play score on both sides also withheld. WP013 inherited tests exercise separate pass-rush and blocking coverage. Combined D1 drill below in B verifies all five metrics.

Ubuntu 26.04, Node 24.21.0, Vitest 5.0.5, repository root Bash. All following commands exit 0. Shared executions count once across tracks.

```bash
node_modules/.bin/vitest run --maxWorkers=3 apps/worker/test/{sports-context,sports-dossier,sports-geometry,sports-sicm,sports-matchup,sports-bytes,sports-budget,sports-scan,sports-reconciliation,sports-pregame,sports-history,sports-offline,bemax-commands,bemax-sports,sports-mvp,sports-spread-compatibility,sports-icv,sports-observations,marketplace-sports-proxy,max-sim,max-sim-route}.test.ts tests/unit/sports tests/unit/{sicm-readiness,max-sim-scenario,bemax-simulation-command,sports-replay}.spec.ts tests/migrations >/tmp/14all 2>&1
SPORTS_REVIEW_HTML="$WORKSPACE_ROOT/output/WP014-Game-Center.html" node --test tests/integration/sports-dossier-restore.test.mjs >/tmp/14cold 2>&1
npm run typecheck -w @portal/worker >/tmp/14worker 2>&1
npm run typecheck -w @portal/pages >/tmp/14pages 2>&1
```

32 files, 194 Vitest passed (6 A, 2 B, 186 inherited), 0 failed or skipped. One additional Node integration passed, 0 failed or skipped. 195 distinct passes. Both TypeScript checks passed. Local Miniflare synthetic D1, cold drill migrations 0042–0047 and 0053–0056. Includes inherited eligibility, cutoff, correction, grade, authorization, replay, scenario, sports route and migration checks. Wrangler emitted its AI binding warning; no provider activation. Full monorepo, authenticated browser navigation, hosted CI, real data, calibration and production not tested.

Preliminary commands (overlapping, excluded from totals):

```bash
node_modules/.bin/vitest run apps/worker/test/sports-context.test.ts >/tmp/14a 2>&1
npm run typecheck -w @portal/worker >/tmp/14w 2>&1
node_modules/.bin/vitest run apps/worker/test/sports-dossier.test.ts >/tmp/14b 2>&1
```

A 6 passed exit 0; Worker exit 2 implicit panels array corrected with explicit assessment result type; B 2 passed exit 0. Final inputs:

```text
150e4b8504e1a9698c94b68a0016b663dcc6cf599fc3c6d362f246975e1ed3d5  apps/pages/src/pages/sports/GameCenter.tsx
cb5f90d2fb0decadb95b6a0345bb56261d43a49380c7d56dece75e0e0e0eccfa  apps/pages/src/pages/sports/DossierReview.tsx
902c81eab6c8b100783830059d650484e5b785ddbcfefde65864c8fd6a0c63db  apps/worker/src/sports-dossier.ts
6ff2c0d733a367172b638313df2a0759afa9a0dee24e01574491b63b2f179744  apps/worker/test/sports-context.test.ts
2816d10962a05cd3b1c4cde73bfd713ead658e2654000142613da1aba40235f4  apps/worker/test/sports-dossier.test.ts
f9536f950417133e74f2ac481ff78aca77c713e6daea144191d8ad89a443a19b  services/sports-data/nfl-context.ts
3c3ce47bb73faa3b7e3450a6d701a45065971b48abe09bd25b621b1b9634bede  services/sports-data/nfl-dossier.ts
4c37233623c4efef3113ab3b14c27cbe870e9e2e7955e2f7bf6ad171a471df92  tests/integration/sports-dossier-restore.test.mjs
0d71e010a3f95b458ae412ab54feaf08a8fef25465cc5190a1331a8a1f70ccc0  package-lock.json
a56df8edc178c94c1279612a10386241b0f475718ff3c14b2e166142bdf350a6  apps/worker/tsconfig.json
6f50b9d91683fd5ee82818d382abe23c8a4b75d4069252b24dd742a383db67f5  apps/pages/tsconfig.json
```
