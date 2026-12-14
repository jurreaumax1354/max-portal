<!-- coderabbit-ai-generated:v1 -->

# WP015 · B · Product and browser evidence

December 13, 2026 · `jurreaumax1354/max-portal` · `coderabbit/sports-intelligence-dual-track/87d26ef4` · `69b3a6e7887295409012caa3a3a3f42f305cdad4`. Offline synthetic NFL research only. WP013 missing continuation: **NOT ASSESSED**.

From repository root in Bash, Node 24.21.0 with locked tools. Isolated Miniflare D1; the standalone generator uses inherited migrations 0042–47 and 0053–56. All final test commands exited 0.

```bash
node_modules/.bin/vitest run --maxWorkers=2 apps/worker/test/sports-{history-analysis,comparison}.test.ts
mkdir -p "$WORKSPACE_ROOT/output/comparison"
SPORTS_COMPARISON_DIR="$WORKSPACE_ROOT/output/comparison" node --test tests/integration/sports-comparison.test.mjs
npm run typecheck -w @portal/worker
npm run typecheck -w @portal/pages
```

**8 comparison/shared Vitest tests** within the same 20 as A; **1 Node integration test**, no failures or skips. Earlier `node_modules/.bin/vitest run --maxWorkers=2 apps/worker/test/sports-comparison.test.ts` 8/8 and initial Node 1/1 are not additive. Tests cover orientation and neutral site, cutoffs, repeated IDs, source links, version/assumption/algorithm differences, unknown algorithm withholding, deterministic reconstruction, modified coverage/output, shared prior packets, distinct game accounting, six panels, matched pressure masks and altered prior references. Typechecks passed.

## Cloud Chromium verification

From output/comparison: `python -m http.server 4177 --bind 0.0.0.0`. Local only. Representative executed commands (from repository root):

```bash
coderabbit-agent-browser open http://localhost:4177/
coderabbit-agent-browser reload
coderabbit-agent-browser download .cmp-primary /tmp/final15.json
coderabbit-agent-browser upload input /tmp/final15.json
cmp /tmp/final15.json "$WORKSPACE_ROOT/output/comparison/comparison.json"
coderabbit-agent-browser click "nav button:nth-child(4)"
coderabbit-agent-browser click "nav button:nth-child(2)"
coderabbit-agent-browser click "nav button:nth-child(3)"
coderabbit-agent-browser click ".cmp-flex [role=status]+button"
coderabbit-agent-browser click "nav button:nth-child(1)"
coderabbit-agent-browser click ".cmp-picks>div:nth-child(3) button"
coderabbit-agent-browser select ".cmp-picks>div:nth-child(2) select" 3
coderabbit-agent-browser select ".cmp-picks>div:nth-child(2) select" 4
```

Screenshots and DOM checks confirmed:

- `matchups.png`: three columns with six home/away dimensions, neutral site, different UTC cutoffs, abstention, zero grade eligibility; no viewport overflow at the tested desktop width.
- `robustness.png`: rates, opponent groups, support, missingness and removal outcomes; Sources exposed six prior games. Scenarios showed preserved assumptions, paired counts, baseline differences, seed 42, 1000 configured trials and verified replay. In three complete dossiers 12 runs verified and three insufficient controls withheld.
- `cutoffs.png`: week-1 10:00 shows 25 selected and three excluded vs 28 and zero at 16:00, unavailable CSP and CI. One distinct partial game, one abstention, one low support, zero fully replayed or grade eligible.
- `versions.png`: week-1 v1 vs week-2 v2: two incompatible games, reported churn unavailable under confirmed-only v2, pooling withheld. Added and removed columns. One preliminary `coderabbit-agent-browser click "text=Scenarios"` selector failed (exit 1); the CSS button selector succeeded and actual displayed assumptions were checked. No failed automated tests.
- Export downloaded, byte-identical to the generated example, re-uploaded and reconstructed three games. Final comparison fingerprint `28d0f75462ad0e4c13982da897944679ca1509345eae4a03251f17630e2ec604`. Browser checks are separate from test counts.

**Live forecasting: NO-GO unless separately authorized and validated.**

**Production release: NO-GO unless separately authorized and validated.**
