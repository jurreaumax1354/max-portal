<!-- coderabbit-ai-generated:v1 -->

# WP020 · REPRODUCIBILITY AND VERIFICATION

Use the named repository revision in MASTER-IMPLEMENTATION-REPORT with its locked dependencies, Node 24.21.0, Vitest 5.0.5 and Three.js 0.187. The archive is a sports overlay, not a standalone install. In a separate copy verify final.sha256 against the extracted tree; wp020-inherited.sha256 describes intake and uses originals/ for the eight changed paths. Run from repository root:

```sh
node_modules/.bin/vitest run --maxWorkers=2 apps/worker/test/sports-prime.test.ts apps/worker/test/sports-broadcast.test.ts
node_modules/.bin/vitest run --maxWorkers=2 apps/worker/test/sports-prime.test.ts
npm run typecheck -w @portal/worker
npm run typecheck -w @portal/pages
node scripts/sports-twins.mjs
```

The first run originally covered 18 new plus 24 predecessor tests. After four additional counterexamples the focused rerun passed 22. Do not add the overlapping 18 twice. A fresh combined run on the final files should discover 46.

Wait for http://localhost:4181/health. In shared Chromium open http://localhost:4181/ via coderabbit-agent-browser and use the private local access code generated under ~/.max-sports-wp018/access. Never export it. With the session active, from another terminal:

```sh
mkdir -p /tmp/capture20
node tests/integration/sports-twins.browser.mjs
BROADCAST_EVIDENCE=/tmp/capture20 node tests/integration/sports-broadcast.browser.mjs
PRIME_EVIDENCE=/tmp/capture20 node tests/integration/sports-prime.browser.mjs
```

The inherited script names captures wp019; this cycle relabels those newly recorded files wp020, and player20/wide20/replay20 become portrait/wide/replay. Canvas MediaRecorder requests VP8 at 24 fps. Decode via ffmpeg -i FILE.webm -f framemd5 - and compare frame hashes. Screenshots include controls; clips capture only the scene. Performance varies by host. For restart, save named investigations, compare name and digest from authenticated GET /api/sports/investigations before and after stopping and restarting the same launcher with its local state directory intact, then authenticate again. Reopen the case and verify provenance. Use Refresh grant if delivery expires. ZIP: test CRC, compare the 42 audit copies, verify final hashes, then confirm git diff --check and branch/HEAD. No hosted credentials or production data required.