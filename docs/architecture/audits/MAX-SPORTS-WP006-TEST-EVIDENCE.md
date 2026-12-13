<!-- coderabbit-ai-generated:v1 -->

# MAX-SPORTS-WP006 — Test and restoration evidence

`jurreaumax1354/max-portal` · `coderabbit/max-sports-repository-audit/4552b5cc` · starting and final HEAD `c1694b65b0fc05d09183278f2be7b01852fa40f2` · December 13, 2026. Uncommitted local fixtures only. **Live forecasting and production release: NO-GO.**

Working directory: `/home/vercel-sandbox/workspace/repos/github.com/jurreaumax1354/max-portal`. Ubuntu 26.04.1, Node 24.21.0, npm 11.19.0, Vitest 5.0.5 and Miniflare 5.20261019.2-beta. Existing lockfile, `vitest.config.ts`, Wrangler Worker pool with remote bindings disabled. Local synthetic identities and temporary databases. Worker configuration printed an AI binding advisory; the drill does not invoke it.

## Exact final commands

```sh
node_modules/.bin/vitest run --maxWorkers=3 apps/worker/test/sports-reconciliation.test.ts apps/worker/test/sports-pregame.test.ts apps/worker/test/sports-history.test.ts apps/worker/test/sports-offline.test.ts apps/worker/test/bemax-commands.test.ts apps/worker/test/bemax-sports.test.ts apps/worker/test/sports-mvp.test.ts apps/worker/test/sports-observations.test.ts > /tmp/w6tests 2>&1
SPORTS_FIXTURE_PREVIEW=1 node --test tests/integration/sports-reconciliation-restore.test.mjs tests/integration/sports-pregame-restart.test.mjs tests/integration/sports-history-restart.test.mjs > /tmp/w6restart 2>&1
npm run typecheck -w @portal/worker > /tmp/w6worker 2>&1
npm run typecheck -w @portal/pages > /tmp/w6pages 2>&1
```

| Line | Exit | Result |
|---|---|---|
| 1 | 0 | 57 passed in 8 files: WP006 4, WP005 12, WP004 11, WP003 14, other affected consumers 16. |
| 2 | 0 | 3 passed: WP006 cold restore, WP005 and WP004 restart tests. |
| 3 | 0 | Worker `tsc --noEmit`. |
| 4 | 0 | Pages `tsc --noEmit`. |

Zero failures and skips in these final suites. Prior overlapping runs: `npm run typecheck -w @portal/worker > /tmp/w6type 2>&1` passed (0); `node_modules/.bin/vitest run apps/worker/test/sports-reconciliation.test.ts > /tmp/w6first 2>&1` passed 4/4 (0); `SPORTS_FIXTURE_PREVIEW=1 node --test tests/integration/sports-reconciliation-restore.test.mjs > /tmp/w6restore 2>&1` passed 1/1 (0). The initial unordered checksum check exited 1 because two older shared-route digests took precedence. Sorting reports in package order matched all 21 inputs, exit 0:

```sh
rg --sort path '^([0-9a-f]{64})  ' docs/architecture/audits/MAX-SPORTS-WP00{3,4,5}-TEST* --no-filename | awk '{h[$2]=$1}END{for(i in h)print h[i]"  "i}' | sha256sum -c
```

## Isolation and failure drills

- Worker tests reset synthetic D1 between cases and use the complete migration set through 0054. Repeated scans compare all selected source rows and record-level findings, with distinct execution identities and identical findings digest. A cancelled scan rejects without publishing partial results. An attempted catalog update followed by an immutable grade deletion fails and rolls the batch back.
- A detached copy of the local inventory exercises duplicate version identity, orphan grades after a missing result, predecessor conflict, wrong projection and absent confirmation. Each blocks recovery. The original inventory still matches. No real D1 constraints were weakened for these detached cases. The damaged mixed fixture separately uses a temporary guard removal and reinstatement in one test transaction.
- The cold drill uses `cf:false`, a fresh temporary persistence root and migrations 0042–0047, 0053 and 0054. After seeding it verifies the pristine schema digest and closes the Worker. Two backups match. Mismatched migration list, altered manifest, cancellation at staging, incomplete validation result and altered backup bytes are rejected. Staged failures leave no accepted directory. Successful candidates are opened in fresh runtimes without reseeding; one is reopened again. Original and restored record lists match, including deliberate corruption. Foreign key checks return no rows. Rollback and cancellation checks test handled failures, not host power loss.
- Governor read audit binds run ID and digest. The restored `run` trace includes three grade revisions. Governed history returns 21 grades and seven current rows for `research`; the two additional legacy rows bring the current total to nine. The Portal component was rendered from the restored Governor response and checked for synthetic labels, absent evidence, abstentions, corrections and blocked recovery.

## Final run receipt

- Restored Governor execution: `43956edc-62d6-45e7-8049-f834185b82bf` at `2026-12-13T04:13:54.467Z`.
- Findings SHA-256 before and after: `3c8cd94dbdf8e0a217fab72a2a785161ef8a79c45667692be9fdc5ad5f29d34c`.
- Schema SHA-256: `3b40dff73c2ab2cd348c9a890e66dcfe3f3a39d907fc61e821117e52e47d24fd`.
- Cold backup manifest SHA-256: `55aee8d31ea0d40b5fb88a9822eb4392c8a7a871928b7ef6af86ddc606d0ce5f`.

These hashes identify this fixture run. Random IDs and timestamps differ on reseeding. The test verifies equality within each run. The command logs its receipt on the `SYNTHETIC` line. Counts and SHA-256 of ordered JSON rows below were checked before further governed reads added audit events.

| Table | Source | Restored | Matching SHA-256 |
|---|---:|---:|---|
| `bemax_command_events` | 6 | 6 | `1d46a4a203f0050770d441686fd8737a8281fbf6937d256faca514d052973bb9` |
| `bemax_command_proposals` | 2 | 2 | `4555332df82cd1d8c6b26761253f14e9e818b09bc30bceb300282888801bb60f` |
| `sports_accuracy` | 9 | 9 | `eb17deab9da44f6d8a79c7b928c734d8c6044dea378a78d9123801c48f159ba6` |
| `sports_games` | 2 | 2 | `b90a2254b1cd894fa71702198c1d87ad9a5b9dd2c4ee009b5f70aef8f9218765` |
| `sports_governance_log` | 37 | 37 | `85a74356c479012ef95824518f91fb0cdc6dc9bd02c1b6350dec4e5cbbc7d5f9` |
| `sports_grade_revisions` | 23 | 23 | `4bb6e869c5579628b87ef853e353fdbf77ee0724faa4c6bdfcf981ad39f44431` |
| `sports_injuries` | 0 | 0 | `4f53cda18c2baa0c0354bb5f9a3ecbe5ed12ab4d8e11ba873c2f11161202b945` |
| `sports_leagues` | 4 | 4 | `6ba649139e7e8d07e49c79f0fa0e3e1ecd092f1d39aa26e32c4df6af99fca0e6` |
| `sports_play_events` | 0 | 0 | `4f53cda18c2baa0c0354bb5f9a3ecbe5ed12ab4d8e11ba873c2f11161202b945` |
| `sports_players` | 0 | 0 | `4f53cda18c2baa0c0354bb5f9a3ecbe5ed12ab4d8e11ba873c2f11161202b945` |
| `sports_prediction_versions` | 9 | 9 | `c001ca7f4029a2ab544a419d5cbfa9c8e64020ed9757574737faff6fb84102c8` |
| `sports_predictions` | 9 | 9 | `af5f7f5cc8417ad1cf760b8f77c35130b89a344ecdf25350128dc54eb0c292ad` |
| `sports_pregame_assessments` | 9 | 9 | `57ced1f20d1926e5a53fb4b675c14052e1acfa9c66f116a1b461d49d50ab83fc` |
| `sports_replay_verifications` | 1 | 1 | `369ece53e7078b0417492024281f8866b59c225396a4704c23d84c923c7c4ee4` |
| `sports_result_revisions` | 4 | 4 | `15216c967064ebbce57377a3c4c320819e1147064de811aad5aa2fe23bd1ac83` |
| `sports_simulations` | 7 | 7 | `561a23deb025e1cbbd7653faebaf7755b97ad2fa76ca816ecddfb0adf4e3f1e8` |
| `sports_standings` | 0 | 0 | `4f53cda18c2baa0c0354bb5f9a3ecbe5ed12ab4d8e11ba873c2f11161202b945` |
| `sports_teams` | 2 | 2 | `c77cb54fe10e60351f25a37cf4777ef3c4b3247547bd66adb64049b61c815bad` |

## Browser and coverage limits

At workspace root python -m http.server 4176 --directory workspace-context/wp006-preview (running); curl -fsSI http://localhost:4176/ HTTP 200; coderabbit-agent-browser open http://localhost:4176/ succeeded, coderabbit-agent-browser eval 'JSON.stringify({heading:document.querySelector("h1").textContent,rows:document.querySelectorAll("tbody tr").length,blocked:document.body.innerText.match(/RECOVERY BLOCKED/g)?.length,legacy:document.body.innerText.match(/No evidence recorded/g)?.length,history:document.body.innerText.includes("r2: incorrect → r3: correct"),abstentions:document.body.innerText.match(/ABSTENTION/g)?.length,overflow:document.documentElement.scrollWidth>innerWidth})' exit 0: 12 rows, 7 blocked, 3 absent, 3 abstentions, history true, no overflow. Hosted execution, full workspace build, unrelated suites excluded. Docs and git checks pending.

The preview file was copied from `/tmp/wp006-preview.html` into `workspace-context/wp006-preview/index.html` outside the checkout. No hosted CI, production D1, feeds, deployment, workspace-wide build, unrelated suites, full authenticated Portal navigation or commercial checks were executed.

## Tested WP006 inputs

```text
b6d868290a066aa7115e49ec97234e4c28731758e8a7b9ff5d9588a4f4e446b5  apps/worker/src/sports-reconciliation.ts
848bf4cad01b28ef29ef8ee64f0f38b1b123fad3ae8a440a3285392a12f6f5a7  apps/worker/src/routes/bemax-commands.ts
1260165ca5829297ee481cc38e165dcac0631e3ceb82e5fd32106251b976a4d1  apps/worker/test/sports-reconciliation.fixture.ts
36592f61f6df7463f0d637bbb324e8e9ed5d289fd5a5a6e90cb29220f120985c  apps/worker/test/sports-reconciliation.test.ts
d5b6993c1987af87e2f3b88a23690e70db0285f9bd78b6d29e94a003579ea934  tests/integration/sports-local-backup.mjs
58623aacd6d48bb2034095a2ddbe2139c4f0e7eb3f5290aff6059cef13033384  tests/integration/sports-reconciliation-restore.test.mjs
1d646dd7861423725c0de630899dac1984a689c6ed433427a34f2636ed0c8af7  apps/pages/src/pages/sports/AccuracyCenter.tsx
```
