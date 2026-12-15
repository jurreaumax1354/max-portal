<!-- coderabbit-ai-generated:v1 -->

# MAX-SPORTS · Track 02 Implementation Report

**MAX-INTELLIGENCE · WP019A** | Owner: track 02. Source: `services/sports-data/studio/structures.ts · panel; services/sports-data/sicm.ts`.

**IMPLEMENTED → TESTED_SYNTHETIC** for the bounded contract only.

Cut + matching geometry identity + canonical team → NFL-segment-proxies-v1 or NBA-segment-proxies-v1. Use the latest completed packet. Exactly one recorded probe in each of periods 1–4; missing or ambiguous probes withhold the score. A score is one plus true probe count. TI: recorded plan adherence. PS: NFL clean non-turnover pass or rush reaching distance; NBA made probe shot. FR: turnover. MG: positive period margin conditional on matched explosive (NFL) or rim (NBA) evidence. CP: scoreless period conceding points, a proxy only. CSP: positive period margin without a turnover. Expose per-period flags, prior packet and segment IDs, cutoff, geometry and digest. These new definitions are separate from existing NFL panel versions; no cross-version trend.

Use coherenceIndex exactly: TI + PS + (5 − FR) + MG + (5 − CP) + CSP. Incomplete CI is null. Weighted alternatives remain unapproved; no empirical comparison can be established using constructed outcomes.

Integration boundary: fixture-only, non-operational. Invalid identity, timing or contract errors stop reconstruction; absent support is explicitly unavailable or abstained. See DEPENDENCY-GRAPH for cross-track ownership.

Next: Pre-register sport-specific probes, outcome labels and missingness rules. Have two independent reviewers label authorized samples. Compare unweighted and candidate approaches on untouched time windows; require formal approval before changing CI.

Synthetic offline scope only. WP013 missing continuation: NOT ASSESSED. Live forecasting and production release: NO-GO pending separate authorization and validation.
