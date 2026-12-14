<!-- coderabbit-ai-generated:v1 -->

# MAX-SPORTS · Track 07 Implementation Report

**MAX-GAME-CENTER · WP017B / 018B / 019B / 022** | Owner: track 07. Source: `apps/pages/src/pages/sports/ResearchDesk.tsx and research-desk.css; services/sports-data/studio/workspace.ts`.

**IMPLEMENTED → TESTED_SYNTHETIC** for the bounded contract only.

Source + seed + branch → sports-desk-v1. One selected target per sport. Search for a team, player or game, open both rosters and availability bulletins, inspect probes and matched rates, compare simulations, inspect abstention and separate evaluation, and step through the replay. Reuse the WP016 timeline and WP015 comparison as a separate NFL archive to avoid fuzzy joins. Each view binds the source, baseline, scenario, decision, evaluation and replay hashes.

Named local records saved-research-v1 retain exact game, branch, seed, cut and view digests. Copy JSON for portable reference-only transfer. Restore requires a unique matching source, reconstructs the view and compares the full reference digest. No raw provider export or silent refresh. Serve the generated HTML on localhost with storage and Web Crypto. This is a real local React workflow; no hosted portal route has been activated.

Integration boundary: fixture-only, non-operational. Invalid identity, timing or contract errors stop reconstruction; absent support is explicitly unavailable or abstained. See DEPENDENCY-GRAPH for cross-track ownership.

Next: Expand to many games per team, dated roster stints and a unified historical navigator. Add safe library management, accessibility tests and an authenticated staging integration only after approval.

Synthetic offline scope only. WP013 missing continuation: NOT ASSESSED. Live forecasting and production release: NO-GO pending separate authorization and validation.
