<!-- coderabbit-ai-generated:v1 -->

# WP021 · Reproducibility

From the repository root at a655a35bea1426ec4c57d5f6f1e2de77baca9119 with WP021 files overlaid and dependencies already installed. Local only. Ubuntu 26.04.1, Node 24.21.0, Vitest 5.0.5, GCC 15.2, FFmpeg 8.0.1. No production routes or migrations required.

```sh
npm run typecheck -w @portal/worker
npm run typecheck -w @portal/pages
node_modules/.bin/vitest run --maxWorkers=2 apps/worker/test/sports-investigation.test.ts apps/worker/test/sports-room.test.ts apps/worker/test/sports-prime.test.ts apps/worker/test/sports-broadcast.test.ts apps/worker/test/sports-twins.test.ts
bash scripts/sports-film/film.sh /tmp/rig-film21
```

Use a new empty destination for renders. The launcher expects the reviewed wp020 and wp021 film WebMs in SPORTS_LOCAL_REELS (defaults to workspace output). Use the archive evidence folder to reproduce approved bytes. A different toolchain may change encoding; never automatically approve new hashes. Run `node scripts/sports-twins.mjs` locally. Open localhost:4181 in registered shared Preview. Sign in with the private local access file described by the launcher. Do not publish that file. In a second terminal:

```sh
mkdir -p /tmp/cap21
CAPTURE=/tmp/cap21 node tests/integration/sports-investigation.browser.mjs
BROADCAST_EVIDENCE=/tmp/cap21 node tests/integration/sports-broadcast.browser.mjs
PRIME_EVIDENCE=/tmp/cap21 node tests/integration/sports-prime.browser.mjs
ROOM_EVIDENCE=/tmp/cap21 node tests/integration/sports-room.browser.mjs
```

The inherited scripts retain their old capture prefixes. WP021 copies are renamed and screenshots converted to JPEG. For restart, record names/digests from GET /api/sports/investigations and the per-game room histories (at, id, question) from GET /api/sports/room?game=nfl_desk22 and nba_desk22 via authenticated Preview. Restart same launcher and D1 directory; reauthenticate with the rotated access code. Compare sorted saved records and histories byte for byte. Open Intelligence → Scenario lab → Period 3 → Without a unit. Switch video edition. Open Digital Twin → Run trailing-side response → Play → Pause → Restore paired periods → Intelligence. Confirm player and expanded lab persist. The independent film dolly is not an event replay.

Verify archive with `sha256sum -c wp021-archive.sha256` beside the ZIP. After extracting, run `sha256sum -c evidence.sha256` and `sha256sum -c evidence/wp021-final.sha256` from the extraction root. The inherited list corresponds to the previous checkout; see originals/ for changed files. No private session, D1 database or launcher access file included.
