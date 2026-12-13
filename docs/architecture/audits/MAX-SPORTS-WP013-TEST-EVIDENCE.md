<!-- coderabbit-ai-generated:v1 -->

# WP013 — Local verification evidence

`jurreaumax1354/max-portal` · `coderabbit/max-sports-repository-audit/4552b5cc` · starting and final HEAD `c1694b65b0fc05d09183278f2be7b01852fa40f2` · December 13, 2026. Uncommitted local fixtures only. **Live forecasting and production release: NO-GO.**

Ubuntu 26.04, Node 24.21.0, Vitest 5.0.5, Miniflare local disposable D1. Bash from repository root. [Source identities and policy](MAX-SPORTS-WP013-IMPLEMENTATION-REPORT.md).

```bash
node_modules/.bin/vitest run apps/worker/test/sports-geometry.test.ts > /tmp/wp13tests 2>&1
SPORTS_REVIEW_HTML="$WORKSPACE_ROOT/workspace-context/wp006-preview/wp013.html" node --test tests/integration/sports-geometry-restore.test.mjs > /tmp/wp13restore 2>&1
npm run typecheck -w @portal/worker > /tmp/wp13worker 2>&1
npm run typecheck -w @portal/pages > /tmp/wp13pages 2>&1
```

|Final check|Passed|Failed|Skipped|Exit|
|---|---:|---:|---:|---:|
|Focused WP013 Vitest|14|0|0|0|
|Cold restoration and Game Center SSR|1|0|0|0|
|Worker TypeScript|—|—|—|0|
|Pages TypeScript|—|—|—|0|

15 distinct fresh tests. No failures on final inputs. Vitest reset local fixtures and applied inherited migrations; cold drill selected 0042–47 and 0053–56. No migration added. No external AI binding used. Tests cover 2/10 vs 2/50, mixed and aligned rates, metric-specific exclusions, missing flags, contextual rates, independent sack/disruption labels, duplicate play, conflicting participants, damaged packet, invalid timeline/down/receipt, unsupported quality, field mismatch and SICM snapshot binding. No score promotion.

Synthetic game `research`, h and a, each with its own historical opponent. The first cutoff has 30 plays and excludes the second packet. Second has 60. At the later cutoff h defense and a offense each show 2/10 sacks vs 2/20 in reverse. Explosive overlap favors the opposite unit. Full responses matched across disposal/reopen, cold copy with WP006 manifest validation and restored reopen. Order below: cutoff, WP011 snapshot, geometry digest.

```text
Synthetic geometry 2099-01-01T10:00:00.000Z b8383988f30722d58e8461a262f1362e6001c5dbbd9b7109eaa881d7459f7a7c ea294999a14398861d42381a57fa82aefebb5235bc5efffec006b5c38434ea93
Synthetic geometry 2099-01-01T16:00:00.000Z 5e83f194d110b4cee2a4fd360e889f817564f9cf2ce15b758fd776e6efc27101 693cfc303927c35bdc48790b686cabcee0f2988eb5d53faebea1e786a04365d9
```

## Preliminary attempts

- `npm run typecheck -w @portal/worker > /tmp/wp13ts 2>&1` exit 2 TS2783: geometry policy collided with WP011 selection policy. Renamed geometryPolicy and tested both.
- `node_modules/.bin/vitest run apps/worker/test/sports-geometry.test.ts > /tmp/wp13first 2>&1` exit 0, 12 passed, later expanded to 14. Not counted twice.
- `SPORTS_REVIEW_HTML="$WORKSPACE_ROOT/workspace-context/wp006-preview/wp013.html" node --test tests/integration/sports-geometry-restore.test.mjs > /tmp/wp13cold 2>&1` exit 1, 0 passed, 1 failed, 0 skipped. D1 comparisons succeeded before SSR failed reading VITE_API_URL. Supplied an empty test-only import.meta.env and isolated research rendering from catalog hooks. Final invocation above passed.

## Preview and preservation

Workspace root, existing local static server: `coderabbit-agent-browser open http://localhost:4176/wp013.html` and DOM evaluation confirmed ten metric rows, synthetic/no forecast label, correct 2/10 rate, no viewport overflow and a working expandable situation breakdown. This is server-rendered Game Center with test CSS, not a hosted or authenticated session. `python /tmp/wp12check.py` confirmed baseline. `python /tmp/wp13check.py` checks inherited and tested hashes, document parity, Git diff and staged state, branch and HEAD. Prior WP012 regression evidence is reused for unchanged modules; no fresh full monorepo, production build, live API, operational model, provider or hosted verification.
