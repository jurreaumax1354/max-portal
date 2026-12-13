<!-- coderabbit-ai-generated:v1 -->

# WP015 · Dual-track acceptance — PASS

December 13, 2026 · `jurreaumax1354/max-portal` · `coderabbit/sports-intelligence-dual-track/87d26ef4` · `69b3a6e7887295409012caa3a3a3f42f305cdad4`. Offline synthetic NFL research only. WP013 missing continuation: **NOT ASSESSED**.

**PASS within offline synthetic research scope.** No validated sports intelligence or predictive performance claim outside the demonstrated fixtures.

|Gate|Disposition|Evidence|
|---|---|---|
|Track A|PASS|Per-game, pooled, equal-game, opponent and common-context rates; support losses; five classifications; masked opportunities; leave-one-out. [Implementation](MAX-SPORTS-WP015A-IMPLEMENTATION-REPORT.md) · [Tests](MAX-SPORTS-WP015A-TEST-EVIDENCE.md) · [Gaps](MAX-SPORTS-WP015A-GAP-REGISTER.md)|
|Track B|PASS|Interactive multi-dossier Game Center, referenced differences, cutoff and incompatibility controls, simulation replay, verified export and coverage. [Implementation](MAX-SPORTS-WP015B-IMPLEMENTATION-REPORT.md) · [Tests](MAX-SPORTS-WP015B-TEST-EVIDENCE.md) · [Gaps](MAX-SPORTS-WP015B-GAP-REGISTER.md)|
|Integration|PASS|Track A findings and masked pressure survive export and reconstruction. Single-target cutoffs remain separate from cohort classifications. Three distinct default games, three complete, three abstaining, three replayed, zero grade eligible. No accuracy computed.|

## Verification and state

21 fresh tests passed (12 A + 8 B/shared Vitest + 1 Node), 0 failed, 0 skipped. Two fresh TS checks passed. Cloud Chromium interaction, screenshots and byte comparison passed; one earlier unsupported selector corrected. **159 inherited passes reused, not rerun**: 42 + 4 + 107 Vitest and 5 restart/restore + 1 SSR per WP014 A/B test evidence and workspace validation record. Inputs, lock, Node, test configuration and predecessor content unchanged. 180 distinct checks counted as tests including reused results. No full monorepo or hosted verification. No remote diff review within offline authorization.

Origin `https://github.com/jurreaumax1354/max-portal.git`, branch and exact HEAD above unchanged. Start: 0 staged, 1 modified GameCenter.tsx, 15 untracked. Finish: 0 staged, same 1 modified, 31 untracked (15 inherited, 9 new code/test/style, 7 new reports). No Git publication, commit, merge, deployment or schema edits. The seven WP014 reports and all nine accepted implementation/test paths are byte-preserved. WP003–013 tracked work is unchanged. No raw provider data, paid service, production D1 or live route. The only browser entry point is an isolated offline demonstration.

## Limits and next independent cycles

No real-world coverage, independence, causation, tactical validity, operational scalability, model calibration or prediction accuracy verified. Missing WP013 continuation remains NOT ASSESSED. Licensed historical records, trustworthy exposure labels and authorization remain blockers to live use. Review the per-track registers for open checks.

- WP016A: clustered prior-opponent and drive overlap, sensitivity across time windows and a protocol for evidence qualification.
- WP016B: pinned-team comparison timeline, saved selections, verified replay differences and abstention coverage history. Does not require WP016A closure.

## SHA-256 · inherited working tree at entry and exit

```text
42882fd357b7e54ac13a068c0cff3a8ca0cf822b217cf8e1860decafc3118447  apps/pages/src/pages/sports/DossierReview.tsx
c50505687cc822a387cfb34baeb0ca8ca691dd2e8a403acf4c206fba973dd8ec  apps/pages/src/pages/sports/GameCenter.tsx
771786e2929947e305d9d3b8312a7103a75cf25cf062f7db0e773a4b0365fd0d  apps/worker/src/sports-dossier.ts
3a958dbd9f1ab94141c3a67934055b11b6273fcc7d02793f3fa99ee1d2cf24bd  apps/worker/test/sports-dossier.fixture.ts
99282ea504c1892e37a9792cbeaabda205954b6fd0431e17bda1e4926ea4263e  apps/worker/test/sports-dossier.test.ts
f0a8da39a5efc2b0b713997582fca1b690867d9329868b629ed9ca914cef91e7  apps/worker/test/sports-matched.test.ts
7c3623edbf195808b7c3cbbe10ca9523130b1b6a272ea311f9125c1cd1fb66df  docs/architecture/audits/MAX-SPORTS-WP014-DUAL-TRACK-ACCEPTANCE.md
73c3ac3453c5b8dbacfd5fc9eeb7e67dfaa0867af9a9ec65c54c2bc35a3b583e  docs/architecture/audits/MAX-SPORTS-WP014A-GAP-REGISTER.md
1aeaf8e889b89dd68f4a0d136162c9c9d71596e6cd83677a8f531a772a3a4f58  docs/architecture/audits/MAX-SPORTS-WP014A-IMPLEMENTATION-REPORT.md
fcf444737479c59d302a235c2f0f3e6c85674bc73a66c533451c38ddbc7822f0  docs/architecture/audits/MAX-SPORTS-WP014A-TEST-EVIDENCE.md
49ee2eee562448e11f2dbeb006440b7a1f5ca1359408764a5807b913e74c40e2  docs/architecture/audits/MAX-SPORTS-WP014B-GAP-REGISTER.md
08f97ac52f947086346fa8d327a9e7f97332ee974d6f6ece4a653bbbf07c0ae3  docs/architecture/audits/MAX-SPORTS-WP014B-IMPLEMENTATION-REPORT.md
7430ab779d32e28745dd709d4ad66e46f82ee84060d040d3a09c02d2b17239ab  docs/architecture/audits/MAX-SPORTS-WP014B-TEST-EVIDENCE.md
4dbc62c4ef0936c6086935c61062979bd12b63c559247679c2da708e9d7863cd  services/sports-data/nfl-matched.ts
b98dad9bc7d8b4abcdce0018f64732daf1882c6593abeaa8d651a9da71f62fc4  services/sports-data/nfl-scenarios.ts
ccf2d1543e4370add9c25ee3d2856db319b476e0c798c38b70a78eba9511e3a9  tests/integration/sports-dossier.test.mjs
```

## SHA-256 · WP015 source and tests

```text
2b05efeb05ba068fe66746922f0d3c9ecfeb93906287c89efbc6a8d356e0697e  apps/pages/src/pages/sports/ComparisonWorkspace.tsx
1307d3b775e0cceb10ab77ead6b8dd31490f3c33ca8c5afa799c0af466dc9676  apps/pages/src/pages/sports/comparison.css
9bec8b3fbd91a53b93ad4382497fa05341ba772398b9a7e916fb78d05d27d407  apps/worker/src/sports-comparison.ts
ba890a2952270aaec4a3ab0ac4f44d957c1fae2bd2fcc31bd5c4dd9d4cf5b796  apps/worker/test/sports-comparison.fixture.ts
e1aaaab839a9e3c679438b2a11e5a4d9daaf2abbf3d5e803be42477584efc8d8  apps/worker/test/sports-comparison.test.ts
aca119c43dbdeaee0b4416a19364234b46ab4f1c74a6bf83b94d1bf6119e2342  apps/worker/test/sports-history-analysis.test.ts
b379b4a32f03989b600e38c17b018a99f958acfaee27d41c4f30f07999227568  services/sports-data/nfl-comparison.ts
35783d0a7ba0faab1c228feafba8f39a96f161eab432bf2410ad4c8a28ed4b52  services/sports-data/nfl-history.ts
7c91352ea5d16f1ac51bfeee6337b3b0ef5c74455ebe27bc515e3893fa25f67f  tests/integration/sports-comparison.test.mjs
```

## SHA-256 · offline outputs (relative to Outputs)

```text
0257ec50a755d24d7b6419742450c96205796b0a7a9448369f283c5e1ce059fb  comparison/index.html
7ce3d1cc8cf2c143e0b61d96145d83554003371ce53d8fe447498fbc26cc8fb0  comparison/comparison.json
efd6cb9593b0469e712e21f16353870d3846543d3a26cfacaffe9f27346e240d  matchups.png
a5aba7e71c4b909b14254ddf952096220ae08d81e145939cd2c963007aa1a19f  cutoffs.png
434192a969831c6fb07800bc16505c644a1c77e64c52bfd6e9b71a2eafd4a7b5  versions.png
91b2bd259793a2858c5d39af995ebb9dc9ee0a9ec5d0af6616b53f39cb940c2b  robustness.png
```

**Live forecasting: NO-GO unless separately authorized and validated.**

**Production release: NO-GO unless separately authorized and validated.**
