<!-- coderabbit-ai-generated:v1 -->

# MAX-SPORTS · Track 03 Implementation Report

**MAX-GEOMETRY · WP017A / 019A** | Owner: track 03. Source: `services/sports-data/studio/structures.ts · geometry`.

**IMPLEMENTED → TESTED_SYNTHETIC** for the bounded contract only.

Cut → segment-matching-v1. Retain packet hash, game, rival and segment per probe. NFL pass pressure, run reaching distance, ≥20-yard gain and turnover. NBA rim/three makes, transition, second-chance indicator, foul and turnover. State and zone must match; NFL also exact down and distance. Each shared context uses the minimum of four counts (home attack, home exposure, away attack, away exposure). Normalize within cell before weighting. Non-opportunities are outside; unknown eligible values or contexts withhold rates. Pressure allowed, turnover and foul are adverse; two oriented contrasts must agree to name a side. MIXED does not mean no difference.

Compare equal within-context game-scoped drive/possession cluster means. Missing IDs suppress clustered estimates. Emit rival → game adjacency, overlap flag, every game/rival deletion, recomputed support and WP016 impact label on the attack gap. Original WP014–016 results are separate. Adjacency and block removal do not establish independence.

Integration boundary: fixture-only, non-operational. Invalid identity, timing or contract errors stop reconstruction; absent support is explicitly unavailable or abstained. See DEPENDENCY-GRAPH for cross-track ownership.

Next: Add complete event denominators, origin-scoped lineup intervals and explicit shared-opponent graph components. Evaluate uneven time and leave-network-out sensitivity on authorized histories.

Synthetic offline scope only. WP013 missing continuation: NOT ASSESSED. Live forecasting and production release: NO-GO pending separate authorization and validation.
