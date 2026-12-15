<!-- coderabbit-ai-generated:v1 -->

# WP020 · PLUS REPRODUCIBILITY

Use the same repository revision and locked workspace dependencies (Node 24.21.0, Vitest 5.0.5). The ZIP overlays the sports files; extract into an isolated checkout. Run sha256sum -c plus-final.sha256 from the extracted root. Preserve the media names under media/; set SPORTS_LOCAL_REELS to that absolute directory when launching outside this task. The harness normally reads the two original WP020 simulation WebMs from the workspace output directory. Missing or modified media fail closed.

```sh
node_modules/.bin/vitest run --maxWorkers=2 apps/worker/test/sports-room.test.ts apps/worker/test/sports-prime.test.ts apps/worker/test/sports-broadcast.test.ts
npm run typecheck -w @portal/worker
npm run typecheck -w @portal/pages
node scripts/sports-twins.mjs
```

Wait for localhost:4181/health. Open http://localhost:4181/ in the shared Chromium preview using coderabbit-agent-browser. Sign in using the local private access file ~/.max-sports-wp018/access. Use a separate shell at repository root:

```sh
mkdir -p /tmp/plusmedia
ROOM_EVIDENCE=/tmp/plusmedia node tests/integration/sports-room.browser.mjs
```

Record the brief.id and history returned by authenticated GET /api/sports/room?game=nfl_desk22 and nba_desk22. Stop and relaunch the same command preserving local state. Sign in again with the rotated access code, repeat and compare. Then run:

```sh
node tests/integration/sports-twins.browser.mjs
BROADCAST_EVIDENCE=/tmp/plusmedia node tests/integration/sports-broadcast.browser.mjs
PRIME_EVIDENCE=/tmp/plusmedia node tests/integration/sports-prime.browser.mjs
```

Inherited scripts emit wp019 and wp020 prefixes; this package prefixes fresh output with plus-, and renames player20 to portrait. Verify recordings with ffprobe and ffmpeg -i FILE.webm -f framemd5 -. The 22-second Broadcast samples use the last scene text draw, not the animation callback or hardware presentation clock. Repeated runs append synthetic history; avoid comparing screenshots byte for byte. No remote integrations required.