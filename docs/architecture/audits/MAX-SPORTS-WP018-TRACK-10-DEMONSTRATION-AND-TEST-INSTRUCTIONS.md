<!-- coderabbit-ai-generated:v1 -->

# WP018 · TRACK 10 DEMONSTRATION AND TEST INSTRUCTIONS

From the checkout with installed dependencies and Node 24 run `node scripts/sports-twins.mjs`. Wait for Local sports monitor ready. Register localhost:4181 as a local web Preview. In the task web Preview open http://localhost:4181/ and use the launch code in ~/.max-sports-wp018/access from the same sandbox. Keep the code private. A restart rotates it. D1 is isolated under ~/.max-sports-wp018/d1. Never point this launcher at hosted data.

1. Select NFL then Play, Pause, scrub, inspect slot, switch Broadcast / Overhead / End line. Compare seeds 42 and 73. Open Provenance.
2. Choose NBA and seek to 12 seconds. Open Historical replay and compare reviewed alignment and missing frames. Select a player to see team focus. Use Renew access after expiry.
3. Open Season explorer, save a window, remove a rival and compare. Exclude the only player for a team to see insufficient support. Launch monitor. Research Desk returns to the original experience.
4. For automated UI checks, keep the Preview signed in and run the command below. It temporarily simulates missing Canvas support in the browser and reloads the page.

Authenticated cloud Chromium, registered localhost:4181 Preview. Run `TWIN_SCREENSHOTS="$WORKSPACE_ROOT/output" node tests/integration/sports-twins.browser.mjs` after local sign-in. One journey passed. Verified canvas pixel changes during three play/pause cycles and camera changes, seed selection, NBA seek to last state, historical provenance, saved window comparison, Research Desk access, 390px viewport width, unavailable canvas and reload recovery. Screenshots wp018-{nfl,nba,overhead,history,season,mobile}.png. No desktop browser.

From repository root (Node 24.21.0, Vitest 5.0.5, inherited lockfile):

```sh
node_modules/.bin/vitest run --maxWorkers=2 apps/worker/test/sports-twins.test.ts
npm run typecheck -w @portal/worker
npm run typecheck -w @portal/pages
```

Final shared run 27 passed, 0 failed, 0 skipped in isolated D1. Both type checks passed. Test names start with the track number. Subsets are partitions, not additional suites. No provider calls.