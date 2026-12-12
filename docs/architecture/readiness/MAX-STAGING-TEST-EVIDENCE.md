<!-- coderabbit-ai-generated:v1 -->

# Staging Test Evidence

WP002 · MAX-001 · source `6a7200c78187920e9ed74a0928be09f9b6ced10c`

## What ran

Source and application inputs pinned to the WP001 source commit. Commands from repository root; Node 24.21.0, npm 11.19.0, Vitest 5.0.5. The following evidence was obtained for WP002:

|Probe|Command / inputs|Observed result and scope|
|---|---|---|
|Staging catalogue|curl --max-time 10 to https://marketplace-worker-staging2.maxjurrreau1350.workers.dev/api/products?limit=1; shared Chromium opened the same URL via coderabbit-agent-browser|HTTP 200; parsed JSON keys items,nextCursor; zero items, null cursor. Public read only. No observed product, stock or attribution to a particular SHA.|
|Hosted smoke|node scripts/smoke-marketplace.mjs https://marketplace-worker-staging2.maxjurrreau1350.workers.dev|Exit 0. / returned HTML; products, games, apps, art, media, sports and institute category queries each returned HTTP 200 and valid page shape. The sports **category** does not invoke the Mission Control telemetry proxy.|
|Control plane|npx --no-install wrangler whoami; token presence checked as boolean only|Wrangler reported unauthenticated. No hosted secret list, account plan, binding/version IDs, applied migration ledger or scheduler state read. Did not attempt login.|
|Local migration ledger|Python sqlite3 connection mode=ro, SELECT name FROM d1_migrations ORDER BY name, compared to sorted apps/worker/d1/migrations/*.sql basenames|51 expected, 51 present, exact name list match in local Portal database. No schema or data mutation.|
|Provider/ICV boundary probes|Command below; local Vitest Cloudflare environment, synthetic staff/customer identities, test migrations, mocked inference and private fetchers|Exit 0, **5 files, 18 tests passed**. No production/staging job submission or test transaction against Stripe.|

~~~sh
npx --no-install vitest run apps/worker/test/marketplace-sports-proxy.test.ts apps/worker/test/workers-ai-chat.test.ts apps/worker/test/embedding-service.test.ts tests/acceptance/connected-project-services.spec.ts tests/acceptance/marketplace-customer-journey.spec.ts --maxWorkers=1 --reporter=verbose
~~~

|Fixture|Verified criterion|Does not establish|
|---|---|---|
|Workers AI chat|Owned conversation and bounded history succeed, accounting retained; provider failure, invalid responses, absent credentials/nonzero budget fail closed.|Hosted token scope, account quota, latency or model quality.|
|Embeddings|Owner-scoped semantic ranking and timestamp-preserving reindex with injected test provider.|A deployed paid embedding endpoint or vector retrieval in live chat.|
|Connected project services|Research and three model ICVs traverse private contracts and review with synthetic services.|Any active staging registration, executor, live source or Governor session.|
|Marketplace customer journey|Synthetic identity → purchase → entitlement → download → refund → logout.|An OIDC registration, real processor settlement, asset or grant service.|
|Sports proxy|Success with configured test binding/token; absent binding/token and throwing upstream return unavailable.|Reachability or permission of a staging sports service.|

WP001 separately passed 494 root tests, 66 MAX-CORE tests, 23 Marketplace tests, both frontend builds, typechecks and nine Wrangler dry runs. Reused for unchanged application files; the WP002 selected tests overlap that suite. Do not add them to claim distinct new coverage. No remote migration, paid call, embedding, login, sale, release or cron was triggered as part of this verification.
