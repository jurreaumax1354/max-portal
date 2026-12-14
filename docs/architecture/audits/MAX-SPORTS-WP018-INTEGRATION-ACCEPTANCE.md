<!-- coderabbit-ai-generated:v1 -->

# WP018 · INTEGRATION ACCEPTANCE

Ten local increments exercised; complete product remains incomplete. Code and supporting evidence in numbered reports. The pre-change capability matrix is retained as the intake snapshot.

|Track|Bounded disposition|Focused passes|
|---|---|---:|
|01 MAX-DATA|TESTED_SYNTHETIC|4|
|02 MAX-INTELLIGENCE|TESTED_SYNTHETIC|2|
|03 MAX-GEOMETRY|TESTED_SYNTHETIC|2|
|04 MAX-SIM|TESTED_SYNTHETIC|2|
|05 MAX-PREDICT|TESTED_SYNTHETIC|3|
|06 MAX-ACCURACY|TESTED_SYNTHETIC|3|
|07 MAX-GAME-CENTER|TESTED_SYNTHETIC|2|
|08 LIVE / VISION / REPLAY|TESTED_SYNTHETIC|2|
|09 BEEMAX / ICV / GOVERNANCE|TESTED_SYNTHETIC|1|
|10 MAX-DIGITAL-TWINS|TESTED_SYNTHETIC|6|


From repository root (Node 24.21.0, Vitest 5.0.5, inherited lockfile):

```sh
node_modules/.bin/vitest run --maxWorkers=2 apps/worker/test/sports-twins.test.ts
npm run typecheck -w @portal/worker
npm run typecheck -w @portal/pages
```

Final shared run 27 passed, 0 failed, 0 skipped in isolated D1. Both type checks passed. Test names start with the track number. Subsets are partitions, not additional suites. No provider calls.

Authenticated cloud Chromium, registered localhost:4181 Preview. Run `TWIN_SCREENSHOTS="$WORKSPACE_ROOT/output" node tests/integration/sports-twins.browser.mjs` after local sign-in. One journey passed. Verified canvas pixel changes during three play/pause cycles and camera changes, seed selection, NBA seek to last state, historical provenance, saved window comparison, Research Desk access, 390px viewport width, unavailable canvas and reload recovery. Screenshots wp018-{nfl,nba,overhead,history,season,mobile}.png. No desktop browser.

27 fresh automated cases plus one separate browser journey. Do not add repeated iterations. Prior validation record: 244 inherited cases (203 earlier + 41 WP017) carried forward for the unchanged baseline only; no fresh execution of those suites. No full monorepo, real provider, production, external code review, real video or live operation check. Offline authorization only.

During development a syntax error blocked the initial Pages check, and the first suite had one incorrect NBA bulletin expectation. Both corrected. Initial view clipped field corners, persistence option was ignored, and a playback retry went blank. Corrected projection, used resourcePersistencePath, clamped negative initial frame deltas and retested. Two D1 target journals advanced from revision 1 to 2 over process restart, retaining both usage receipts; subsequent start reached 3. Reviewed mock offsets 0/20 seconds, unavailable entries withheld. Synthetic state can illustrate motion but cannot localize a real person. No changes to existing Worker/OpenAPI or Portal routes. Local endpoint verification does not establish operational identity integration.

## Original platform gates · 0/9 accepted

|Gate|Status|Unmet condition|
|---|---|---|
|A Data|BLOCKED_EXTERNAL_DEPENDENCY|Authorized NFL/NBA coverage and rights|
|B Intelligence|BLOCKED_EXTERNAL_DEPENDENCY|Qualified real evidence and independent labels|
|C Simulation|BLOCKED_EXTERNAL_DEPENDENCY|Independent empirical evaluation|
|D Prediction|NOT_IMPLEMENTED|Approved operational replacement|
|E Accuracy|BLOCKED_EXTERNAL_DEPENDENCY|Independent forecast/outcome archives|
|F Product|NOT_IMPLEMENTED|Full authenticated seasons and acceptance|
|G Operations|BLOCKED_EXTERNAL_DEPENDENCY|Licensed live/media feeds, recovery and security acceptance|
|H Integration|NOT_IMPLEMENTED|Operational Governor interoperability|
|I Commercial|NOT_IMPLEMENTED|Tenant, support, billing and entitlement assurance|

IMPLEMENTED denotes code only. TESTED_SYNTHETIC adds local evidence. No TESTED_REAL_DATA, VALIDATED or APPROVED_FOR_OPERATION claim. WP017’s nine synthetic increments remain distinct from these gates. WP013’s missing continuation remains NOT ASSESSED. Live forecasting and production release remain NO-GO until independently validated and explicitly authorized.