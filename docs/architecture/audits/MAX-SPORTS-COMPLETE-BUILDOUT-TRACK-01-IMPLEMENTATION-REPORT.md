<!-- coderabbit-ai-generated:v1 -->

# MAX-SPORTS · Track 01 Implementation Report

**MAX-DATA · WP018A** | Owner: track 01. Source: `services/sports-data/studio/evidence.ts; apps/worker/test/sports-studio.fixture.ts`.

**IMPLEMENTED → TESTED_SYNTHETIC** for the bounded contract only.

Feed → packet-v1 archive → cut-v1. Inject a fixture-only namespaced adapter; permit three attempts only on TEMPORARY. Reuse NflDataProvider/NbaDataProvider and SportsDataWriteRepository on disposable D1. Per sport the new fixture populates two clubs, two players, one dated availability bulletin, three synthetic finals and one target. A separate six-game segment archive has three histories per side, four period probes per history. No claim of official box scores or complete rosters.

Strict UTC end ≤ publish ≤ observe ≤ ingest ≤ cutoff < target start. Resolve latest eligible positive revision per prior game; duplicate, superseded, future refs recorded. Disallow conflicting revisions, ambiguous roster, wrong sport/team, reused source across games and foreign units. Hash includes frozen game and eligible packet bodies, not later observations. Freshness is hours since latest eligible ingestion, not an SLA. D1 upserts are fixture setup; the independent in-memory archive retains revisions without rewriting them.

Integration boundary: fixture-only, non-operational. Invalid identity, timing or contract errors stop reconstruction; absent support is explicitly unavailable or abstained. See DEPENDENCY-GRAPH for cross-track ownership.

Next: Obtain owner-approved sample and grant for a named league and supplier. Audit historical timestamps, costs, rate limits and permitted retention; build a durable append-only adapter and independent replay before ingestion approval.

Synthetic offline scope only. WP013 missing continuation: NOT ASSESSED. Live forecasting and production release: NO-GO pending separate authorization and validation.
