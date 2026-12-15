<!-- coderabbit-ai-generated:v1 -->

# MAX-CHESS · Test results, 15 December 2026 UTC

Repository root `jurreaumax1354/max-portal`. Ubuntu 26.04.1, Node 24.21.0, npm 11.19.0, Vitest 5.0.5, Playwright 1.65.2, cloud Chromium 158, chess.js 1.4.0, Three 0.187.0, Vite 8.3.5. Baseline `c3d93b8`; local fixes committed as `4bb0def`. Logs show the checked-out parent plus working edits at execution. The audit archive includes logs, scripts, visual results, source hashes, CI extracts and account trace. Set `out` to the unpacked evidence directory and use a fresh output path for each rerun. Run from the repository root with locked dependencies. These results do not prove deployed behavior.

## Local results

| Check / log | Exit | Result |
|---|---:|---|
| units, units-final, units-release | 0 each | Successive suites 64, 69, **70** passed; 11 final files, 0 failed/skipped. Do not add overlapping runs. |
| Portal client tests, reused | 0 | 83 passed across 10 files in the earlier check on the exact merged tree. API and tests unchanged. |
| builds, marketplace-release | 0 each | Both applications passed TypeScript and production build; Marketplace built again after the final account cleanup. |
| typecheck | 0 | All five workspace scripts. Final Marketplace tsc covered the later cleanup. |
| focus | 0 | 1 Portal keyboard scenario passed; existing Pages Vite dev fixture only. |
| browser | 1 | 30 passed, 1 native skipped, 1 failed in the new FEN test before navigation. |
| fen | 0 | 1 passed after using the configured absolute URL. Across attempts 31 distinct Marketplace passes, one native skip. |
| account | 0 | Repeated existing mocked save/reload/conflict/retrieve/export/delete test on final code, 6.4 s under 20 s, no retries. Included in 31. |
| replacement, extract-current | 0 each | December 14 and 15 traces: 43 and 41 frames respectively, matching four intercepted requests each. |
| smoke, smoke-release | 0 each | Local built assets in Preview, synthetic 401 guest, chess move to Render and Portal sign-in, no page errors. |
| visual | 0 | Scoped axe WCAG 2.0/2.1 A/AA at 1440×1000, 390×844, 320×1000. No detected violations, document overflow or sampled controls below 24px. 22/23/23 rules passed. |
| history, checkpoints | 0 each | PR paths, ancestry, three bundles, prior output and replacement hashes, protected source comparison and whitespace. |

The 70 cases include 17 chess rules, 14 mounted journey/contract checks including axe, 4 spatial, 3 battle, 4 development, 6 director, 5 events, 3 identity, 6 doctrine, 3 opponent and 5 temporal. Nine new Vitest cases cover promotion and undo for all four types, delayed load/save, route exit, abort and invalid acknowledgements. One new browser case checks the actual downloaded FEN of a previous frame. Render, comparison, practice, recovery, account review and Spatial HUD specs ran through the existing shared browser fixture. The full run used the repository's 30-second default, with the historical 20-second account check run separately. Assertions and configured limits were preserved.

Axe left 152/146/146 nodes for contrast review, including gradients. Prior 21 CSS color-pair calculations are reused for unchanged styles. Visual inspection at 320px shows wrapped controls and legible move markers. No physical mobile, screen-reader or native GPU pass. No claim of a speedup: the largest production JS chunks are 352.59 kB Marketplace and 415.26 kB Pages before gzip. MaxChess is 140.97 kB and ChessPosition 45.42 kB, separately loaded. No warning suppression or production chunk warning. Marketplace world also imports Three. A single lockfile entry each for React, React DOM, chess.js and Three does not prove all emitted bytes unique.

## Commands

```sh
npm run dev:marketplace
npm run dev:pages
# In another shell, with both local Vite entries ready on 5174 and 5173:
npm run test -w @max/marketplace -- --maxWorkers=2 --reporter=verbose
node_modules/.bin/vitest run --config apps/pages/vite.config.ts apps/pages/src/api/__tests__ --maxWorkers=2 --reporter=verbose
env NODE_ENV=production npm run build -w @max/marketplace -w @portal/pages
env NODE_ENV=production npm run build -w @max/marketplace
npm run typecheck
export PLAYWRIGHT_SHARED_CDP="$(coderabbit-agent-browser get cdp-url)"
node_modules/.bin/playwright test -c "$out/portal.config.cjs" -g 'opens and collapses the mobile companion' --output="$out/focus"
node_modules/.bin/playwright test -c playwright.marketplace.config.ts --workers=1 --trace=on --output="$out/browser"
node_modules/.bin/playwright test -c playwright.marketplace.config.ts -g 'FEN export follows' --workers=1 --trace=on --output="$out/fen"
export PLAYWRIGHT_JSON_OUTPUT_NAME="$out/current/report.json"
node_modules/.bin/playwright test -c playwright.marketplace.config.ts max-chess.spec.ts:108 --timeout=20000 --workers=1 --trace=on --retries=0 --reporter=list,json --output="$out/current/results"
python3 "$WORKSPACE_ROOT/output/closure/gate4/extract-account.py" "$out/current"
node "$WORKSPACE_ROOT/output/final/dist-smoke.cjs"
node "$WORKSPACE_ROOT/output/final/audit.cjs" "$out/visual"
git diff --check origin/main HEAD
```

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:5771bde0607c743d4bbba014cac6e9fe1add931e460048d123fa045a263d3f04 -->

The two Vite commands are services, checked by HTTP 200 and cloud Preview navigation. Browser scripts and extractor are copied into the evidence package for portability. The Portal UI-only config selects one existing spec, avoiding the default migration launcher. See the logs for expanded arguments and timestamps. Hosted GitHub CI results were read using `gh run view RUN_ID --log`; the PR and main verify jobs each show 61 Marketplace, 2 Worker and 22 related API/journey passes. The local Worker/D1 and default migration-launching Portal suites were not run; no authorization for database changes. See PR59-INTEGRATION-REPORT.md for failures and skips.

## Remediation integration verification

On the recovered task checkout at `05665f4`, reran `npm run test -w @max/marketplace -- --maxWorkers=2 --reporter=verbose` (exit 0; 70 passed, including all nine added cases), `env NODE_ENV=production npm run build -w @max/marketplace -w @portal/pages` (exit 0; both tsc and production builds), and `node_modules/.bin/playwright test -c playwright.marketplace.config.ts max-chess-final.spec.ts -g 'FEN export follows' --workers=1 --trace=on` using shared cloud Preview CDP (exit 0; 1 passed). Only these checks were repeated. No local database/migration suite ran; hosted history is recorded separately.

<!-- /coderabbit-ai-generated:v1 -->
