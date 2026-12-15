<!-- coderabbit-ai-generated:v1 -->

# WP021 · Track 04 Test Evidence

**Simulation · PARTIAL PASS** · local synthetic scope only.

Both leagues: four aligned offsets (0/4/8/12 s), same-seed replay, score agreement and tampered baseline rejection. Browser switches back during paused playback.

```sh
node_modules/.bin/vitest run --maxWorkers=2 apps/worker/test/sports-investigation.test.ts apps/worker/test/sports-room.test.ts apps/worker/test/sports-prime.test.ts apps/worker/test/sports-broadcast.test.ts apps/worker/test/sports-twins.test.ts
```

Shared run: 5 suites, 103 passed including 15 new and 88 inherited cases freshly executed. Zero failures/skips. Shared checks count once. Worker and Pages type checks exit 0. See REPRODUCIBILITY for browser commands.

Period score experiment, neither count prediction nor calibrated probability. Formation positions are synthetic; only possession, event and score follow the branch. Missing player replacement evidence cannot establish a substitution effect. Acquire independent drive and possession transitions.
