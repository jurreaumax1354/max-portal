<!-- coderabbit-ai-generated:v1 -->

# WP018 · TRACK 10 TWIN STATE CONTRACT

spatial-v1: identity {id,kind,entity,label,game,sport}, optional player focus, arena {length,width,slots,surface}, cutoff UTC, evidence SHA-256, scope SYNTHETIC, tracking false, camera list, teams, states, relative-ms clock, classification, positions, provenance digest, optional block config, health, lifecycle FROZEN, digest over all preceding fields. ID = target~kind~canonicalEntity for the fixture namespace. Unknown ID rejected.

Each state has one-based revision, offset (0,4000,8000,12000 ms), event, cumulative points, at (observation time or scenario cutoff), frame (reviewed media seconds or null), packet refs, action, formation slots and ball, synthetic possession. Coordinates are synthetic x/z horizontal and y height; illustrative times are not real event timing. RECONSTRUCTED_SYNTHETIC_EVENTS uses tape identity independent of seed. COUNTERFACTUAL_SYNTHETIC uses the first paired block draw. Observed tracking and estimated coordinate ingestion are unsupported; never convert these into observed facts. No usable sequence gives UNAVAILABLE.