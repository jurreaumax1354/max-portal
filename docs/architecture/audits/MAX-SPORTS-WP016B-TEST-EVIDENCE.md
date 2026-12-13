<!-- coderabbit-ai-generated:v1 -->

# WP016 · B · Product, integration and browser evidence

Repository root, Bash; Node 24.21.0, Vitest 5.0.5, locked npm dependencies, local Cloudflare pool and disposable Miniflare D1 only. No remote bindings invoked. Commands (console redirects omitted):

```bash
node_modules/.bin/vitest run --maxWorkers=2 apps/worker/test/sports-{qualification,timeline}.test.ts
npm run typecheck -w @portal/worker
npm run typecheck -w @portal/pages
mkdir -p "$WORKSPACE_ROOT/output/timeline"
SPORTS_TIMELINE_DIR="$WORKSPACE_ROOT/output/timeline" node --test tests/integration/sports-timeline.test.mjs
```

Final: 13 A + 9 B/shared Vitest tests, 1 B Node integration; **23 fresh passes, zero final failures/skips**. Both TypeScript checks passed. Earlier 19/20 run: test expected a numeric game count instead of the canonical ID list; corrected to check membership and length. Initial worker compile found nullable publication time; unknown time now fails closed. Intermediate runs, typechecks, and manual browser checks do not add tests. Reused 180 predecessor passes by equivalent inputs (159 WP014, 21 WP015, including WP015's 12 history, 8 comparison, 1 reconstruction). See predecessor TEST-EVIDENCE documents for those exact commands. No full repository run.

Nine timeline tests: ordering, roles and SICM support; pressure orientation and qualification fingerprint linkage; repeated cutoff rejection and partial evidence; incompatible versions; saved replay and stale reference rejection; modified geometry; opposing findings and attribution fallback; altered prior date; nested window membership, classification loss and clustered impact. Node integration rebuilds synthetic receipts in isolated Miniflare with migrations 0042–47 and 0053–56, reconstructs a serialized selection, compares full results and bundles React. The selection digest reproduced on the last two builds: `a4a73fd5bb49a4e8670e81ecbbcea76ab65b1e4d7ac72769ff84062ac01b290f`.

## Cloud Chromium · PASS

Served from output/timeline with `python -m http.server 4178 --bind 0.0.0.0`. Used `coderabbit-agent-browser open http://localhost:4178/`, reload, wait, select, click, eval with DOM change events, and screenshots. No desktop automation. Evidence in Outputs:

- team16.png: three complete north games, three dependency flags, three abstentions, zero grades. Replay button: 12 VERIFIED / 3 WITHHELD / 0 UNAVAILABLE. Selected explosive, saved, changed team to ridge (one distinct game), reloaded and reopened the saved north selection with explosive restored and references verified.
- history16.png: all six scores, home/away/neutral site and cutoffs. Opened Team Identity (week 1 score 2 and explanation), pressure details (support 6 and 6/6/6/6 denominators), and full week 1 dossier (abstention).
- early16.png: first browser pass exposed an anchor switching games after cutoff replacement. Fixed anchor retention, rebuilt, reran interactions. Week 1 10:00 → 16:00 UTC adds three observations. Early active coverage: three games, two complete, one partial/low support, two replayed, three abstentions. Unavailable cells visible.
- versions16.png: selecting week 2 v2 broke the trend and withheld incompatible cross-game qualification. windows16.png: full vs recent research panels, overlap, dependency flags and unassessable drives.

Browser actions are manual evidence, not additional automated tests.

Synthetic offline research only. WP013 unrecovered continuation: **NOT ASSESSED**.

**Live forecasting: NO-GO unless separately authorized and validated.**

**Production release: NO-GO unless separately authorized and validated.**
