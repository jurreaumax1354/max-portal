<!-- coderabbit-ai-generated:v1 -->

# WP007 · Cumulative gap register

`jurreaumax1354/max-portal` · `coderabbit/max-sports-repository-audit/4552b5cc` · starting and final HEAD `c1694b65b0fc05d09183278f2be7b01852fa40f2` · December 13, 2026. Uncommitted local fixtures only. **Live forecasting and production release: NO-GO.**

|Class|Evidence or decision|
|---|---|
|Verified implementation|Private generation guard, keyset scans, checkpoints, staged findings, one receipt per run and published-only read. No historical repair.|
|Verified local evidence|70 distinct tests, two typechecks, restored checkpoints and pages, controlled correction race and four sizes up to 1,260 source rows. Seven baseline records remain blocked.|
|Untested assumptions|Trusted schema and triggers, single local database, nonadversarial checksums, no administrative rewrites. No proof of byte-for-byte recreation of the old disposable WP006 archive.|
|Operational limits|Any tracked write can invalidate work. Busy sources could starve publication. Up to 16 roots per page, 256 dependencies per relation, 128 staged pages. No retention policy or multi-worker scheduling. Worst-case payloads, 128-page ceiling, peak memory and sustained contention unmeasured.|
|Remaining technical work|WP008: exercise near-limit histories and sustained writers with bounded retry and abandonment rules, measure query plans and byte budgets, prove retention never removes an accepted receipt or resumable dependency. Keep this isolated.|
|Hosted dependencies|Hosted consistency, storage/operation budgets, deployment compatibility, audit retention and production identity require independent verification and prior approval. No production scanner, migration or backup procedure supplied.|
|External data|Provider authenticity, timestamp trust, licensing and historical completeness unresolved. No authenticated real-world forecast accuracy evidence.|
|Governor decisions|Separate approval required for WP008, changes to authorization, meaningful corrections, hosted testing, migration, provider access, live forecasting and release. No Marketplace or billing action.|
