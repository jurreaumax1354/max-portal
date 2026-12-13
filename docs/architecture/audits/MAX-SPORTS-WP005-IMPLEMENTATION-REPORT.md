<!-- coderabbit-ai-generated:v1 -->

# MAX-SPORTS-WP005 — Private pregame evidence and replay

`jurreaumax1354/max-portal` · `coderabbit/max-sports-repository-audit/4552b5cc` · starting HEAD `c1694b65b0fc05d09183278f2be7b01852fa40f2` · December 13, 2026. WP005 is an uncommitted working-tree change. Final HEAD `c1694b65b0fc05d09183278f2be7b01852fa40f2`. Local D1 only. Live forecasting and production release: **NO-GO**.

**Verified in isolated local D1.** A Worker stored a research abstention and a synthetic prediction with two source observations. A new Worker retrieved both unchanged, reproduced the WP003 output digest and accepted a WP004 correction through the existing Governor workflow. A third Worker recovered the same verification receipt, original and corrected grades, and unchanged evidence. This demonstrates preservation and reproducibility only. See [test evidence](MAX-SPORTS-WP005-TEST-EVIDENCE.md) and [gap register](MAX-SPORTS-WP005-GAP-REGISTER.md).

## Baseline and changes

Origin `https://github.com/jurreaumax1354/max-portal.git`; `git remote -v`, `git rev-parse HEAD`, `git status -sb -uall` and the migration inventory confirmed the expected branch, commit and WP004 uncommitted dependency. Initial state: five modified and fifteen untracked files, nothing staged. The WP003 Sports route digest was superseded by WP004; the WP004 route digest and every other inherited source digest matched. No backfill of unverifiable evidence. Migration 0053 was the last present, so 0054 is additive. Final state: five modified and twenty-three untracked files, nothing staged. Two existing route files extended, five new implementation/test files below, plus this report and its two linked documents. No commit or push.

- `apps/worker/d1/migrations/0054_sports_pregame_evidence.sql`
- `apps/worker/src/sports-pregame.ts`
- `apps/worker/src/routes/sports.ts`
- `apps/worker/src/routes/bemax-commands.ts`
- `apps/worker/test/sports-pregame.fixture.ts`
- `apps/worker/test/sports-pregame.test.ts`
- `tests/integration/sports-pregame-restart.test.mjs`

## Storage and authority

- `sports_pregame_assessments` stores one immutable, versioned assessment envelope per ID. Its ordered observations retain distinct source, reference, original observation time, retrieval time, expiry, payload and quality fields as supplied. The Worker freezes the game, league, teams, season, kickoff, assessment time, requested and actual decision, findings and reason. Missing source fields remain absent. Per-observation and envelope SHA-256 cover canonical JSON with sorted object keys and ordered arrays. Timestamps use UTC ISO milliseconds. Capture requires a scheduled game before kickoff.
- Explicit abstention or missing, unavailable, invalid, stale, incomplete or insufficient evidence produces an abstention with no simulation, prediction version or grade. Cross-game observations are rejected. New observations require another assessment identity. WP003 temporary tables remain separate; no historical evidence was inferred.
- For a synthetic forecast the private adapter adds a statement to the existing Sports prediction batch. The existing 0047 trigger assigns the immutable prediction version. Foreign keys, uniqueness and checks bind game, version, simulation, seed and time. Snapshot failure rolls back deactivation, prediction, simulation and audit. Original output uses WP003's fixed `JSON.stringify` field order. The neutral model consumes league, seed and trial count; observations document the assessment and are not simulation features.
- `sports_replay_verifications` stores one immutable verified or failed receipt per forecast; absence means not yet verified. Each request checks the frozen observations and hashes, reconstructs inputs and original output from immutable versions and simulations, rejects unsupported versions, and uses the unchanged `simulate` implementation. A conflicting repeat raises an integrity error instead of changing the prior receipt. SQL triggers audit capture and verification.
- `inspectEvidence` returns synthetic research, never a live signal. A complete trace requires the original version and simulation, successful replay and contiguous WP004 grade revisions through the current result. A pre-settlement prediction remains incomplete. Grade corrections do not rewrite simulation or evidence. Existing Portal prediction responses omit private observations. Only tests inject `show sports evidence <assessmentId>` into BEEMAX's Governor-only, audited preview. Ordinary Worker callers supply neither optional adapter. No new public operation, specialist, commercial path or operational approval.

## Limitations

Only synthetic local records were exercised. No licensed feed, trusted source clock, hosted identity, hosted migration, production database, browser rendering, deployment or forecasting was verified. SHA-256 detects changes relative to retained records; it does not authenticate a provider. Large payload capacity and archival procedures remain unmeasured.
