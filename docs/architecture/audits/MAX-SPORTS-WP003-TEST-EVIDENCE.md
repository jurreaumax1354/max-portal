<!-- coderabbit-ai-generated:v1 -->

# MAX-SPORTS-WP003 — Test evidence

`jurreaumax1354/max-portal` · `coderabbit/max-sports-repository-audit/4552b5cc` · starting HEAD `c1694b65b0fc05d09183278f2be7b01852fa40f2` · December 13, 2026. WP003 is an uncommitted working-tree change.

**Scope:** Local Cloudflare Vitest pool with synthetic staff fixtures and disposable D1. No external sports or bookmaker calls, production credentials, hosted APIs or live forecasts are required. Vitest emitted the generic AI binding warning; the selected workflows do not invoke AI. The root `vitest.config.ts` sets `remoteBindings: false`. Commands below use working directory `/home/vercel-sandbox/workspace/repos/github.com/jurreaumax1354/max-portal`. Ubuntu 26.04.1 LTS, Node v24.21.0, npm 11.19.0, Vitest 5.0.5. Commands omit only sandbox log redirections.

## Execution record

| Order | Command | Exit / observed evidence |
|---|---|---|
| 1 | `npm ci --ignore-scripts --no-audit --no-fund --fetch-retries=1` | 0; 340 packages installed. Preparation only. The following tests run locally with dependencies installed. |
| 2 | `node_modules/.bin/vitest run tests/unit/sports/accuracy-service.test.ts apps/worker/test/sports-mvp.test.ts apps/worker/test/sports-spread-compatibility.test.ts` | 0; 3 files, 8 passed. Existing mocked accuracy service, local D1 Worker lifecycle and spread compatibility. |
| 3 | `node_modules/.bin/vitest run apps/worker/test/sports-offline.test.ts` | 1 initially; 2 passed and 11 failed because cases reused assessment IDs against shared fixture storage. Resolved by calling Cloudflare test `reset()` in `beforeEach` before applying the local fixture migrations. |
| 4 | `npm run typecheck -w @portal/worker` | 0; initial Worker type check. |
| 5 | `node_modules/.bin/vitest run tests/unit/sports/scheduled-job.test.ts tests/unit/sports/providers-telemetry.test.ts tests/unit/sports/v2-telemetry.test.ts tests/unit/sports/v2-mlb-nhl.test.ts tests/unit/sicm-readiness.spec.ts apps/worker/test/bemax-sports.test.ts apps/worker/test/sports-icv.test.ts apps/worker/test/sports-observations.test.ts apps/worker/test/marketplace-sports-proxy.test.ts` | 0; 9 existing files, 30 passed. Mocked feeds, telemetry, SICM, BEEMAX, ICV, observations and proxy tests. |
| 6 | `node_modules/.bin/vitest run apps/worker/test/sports-offline.test.ts` | 0; 13 passed after isolation fix. |
| 7 | `node --input-type=module` with stdin below | 0; SHA-256 derived independently from the unchanged HEAD Worker implementation. Node warned that TypeScript stripping is experimental. |
| 8 | `node_modules/.bin/vitest run apps/worker/test/sports-offline.test.ts` | 0; **14 passed**, 1 file, 0 failed, 0 skipped. Added fixed baseline fingerprint and concurrent-correction coverage. This supersedes runs 3 and 6. |
| 9 | `npm run typecheck -w @portal/worker` | 0; final `tsc --noEmit` including Worker tests. |

The regression groups used the final shared baseline, route and grading service. Later changes were isolated to the new fixture module and tests. No existing spec was rewritten. Each focused case creates the schema in disposable test D1 via `applyD1Migrations` and test-only DDL. These runs establish local behavior only, not hosted D1 compatibility or the installed migration count anywhere else.

### Independent pre-change simulation reference

Run at the specified starting HEAD:

```sh
node --input-type=module <<'JS'
import {execFileSync} from 'node:child_process';
import {stripTypeScriptTypes} from 'node:module';
import {createHash} from 'node:crypto';
const file=execFileSync('git',['show','HEAD:apps/worker/src/routes/sports.ts'],{encoding:'utf8'});
const src=file.slice(file.indexOf('function rng'),file.indexOf('const gameColumns'));
const {simulate}=await import('data:text/javascript,'+encodeURIComponent(stripTypeScriptTypes(src)+'\nexport {simulate};'));
const result=simulate({leagueId:'league_nfl'},10000,123);
console.log(result, createHash('sha256').update(JSON.stringify(result)).digest('hex'));
JS
```

For `neutral-baseline-v1`, `league_nfl`, 10,000 trials and seed 123, the serialized synthetic output SHA-256 is `80974d2fb6038dcdad59215339465df7603c4b646bc4ff36145613b6f0386c20`. The focused test pins this digest. Each saved entry stores its own input fingerprint and snapshot hash. Seed 124 produced a different output. These values describe a fixture, not an NFL prediction.

## Focused assertions

| Cases | Evidence |
|---|---|
| 1 | Original payload, source, capture time, game/teams and kickoff survive subsequent inputs and reads; duplicate IDs and mutation rejected. |
| 6 | Missing, stale, empty, wrong-game, insufficient and future evidence abstain. No replay or grade is allowed for an abstention. |
| 1 | Explicit abstention persists with its reason, and assessment at kickoff is rejected. |
| 1 | Reproduction, golden output digest, recorded version/configuration, seed sensitivity, changed evidence/version/output rejection, no snapshot mutation. |
| 1 | Two eligible assessments and one abstention; original home win, corrected away win, then tie. Historical grades preserved, exact replay of prior correction idempotent, stale target and destructive writes rejected. |
| 1 | Missing credentials, Operator, ordinary replacement, reused conflicting ID, unconfirmed amendment, blank reason and negative score rejected. |
| 1 | Out-of-order correction denied and only one of two competing successors commits. |
| 1 | Trigger aborts second grade write. Direct counts show zero new results and zero new grades; prior history stays equal. |
| 1 | Real `SportsAccuracyService.settleGame` against local `sports_accuracy`: changed catalog score does not overwrite the first row or count it as newly settled. |

## Not executed

Full `npm test`, independent MAX-CORE and Marketplace workspace suites, unrelated Worker/Pages suites, browser/Playwright checks, workspace-wide type checks, builds, OpenAPI lint, Wrangler dry run, hosted CI and any remote runtime/database operations. This was a focused offline domain and Worker change with no new public route or frontend contract. No production deployment, schema application, provider capture, historical game validation or predictive evaluation was attempted.

## Tested source SHA-256

```text
784466379a39ec467592da5cbbb36ae868c464283bc6f0440fd1d51255343e48  apps/worker/src/routes/sports.ts
813e07f30f09509da5d325f39d82511c88f5a095be4d2426847988fe4091fdea  apps/worker/src/sports-offline.ts
acae358429c839509b71f74515f2d3aaf5760d5eb1218e5842fb80d4eb343524  apps/worker/test/sports-offline.test.ts
98baf561fed540863386c81c1202a2426599e98a0bef4b22c81be69f42e0249a  services/sports-accuracy/service.ts
f5ec1d387e15e22f988d0f7ee3c45be104ca83684c6d67c13d61e77a957189ed  services/sports-data/baseline.ts
0d71e010a3f95b458ae412ab54feaf08a8fef25465cc5190a1331a8a1f70ccc0  package-lock.json
50a1c4e698cf96dd633eddac0df7d8551d1a48085a018644760069ea9668406a  vitest.config.ts
```
