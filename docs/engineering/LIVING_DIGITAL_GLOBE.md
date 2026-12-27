<!-- coderabbit-ai-generated:v1 -->

# MAX-LIVING-DIGITAL-GLOBE-WP001-R1 · MAX-VIRTUAL

Baseline openportalmax/max-portal1 main 1a664f55548495005c63da8e57cf8c7f0007fdce. This is an extension of [MAX World](IMMERSIVE_WORLD_SLICE.md) under [Portal authority](../PORTAL_OS1_ARCHITECTURE_AUTHORITY.md).

## Recovery → implementation delta

- Marketplace src/world/{districts,WorldExperience,WorldPlaza,worldVisit}: four lazy experiences, four planned entries, procedural pawn, beacons and pavilions, per-tab pose and keyboard fallback. Add an interactive Globe projection to /world; retain routing, list, renderer, history and focus. MAX-IDS is the experience layer designation here; no external provider is established.
- src/chess/{MaxChess,ValidationLab,Tournament,BattleStudio,AcademyDrill}: reuse the district board and full application fragments. Support direct fragment landing after lazy mount. Clubs, social spaces, live spectators and competitive identities need membership, moderation, event authority and revocation before activation. Keep them non-actionable. Local tournaments and review do not establish online play. See [open gates](../architecture/MAX-CHESS-PHASE-2.md) and registries/global-catalogue/records.json product:max-chess for evidence limits. Historical bundles are not runtime inputs.
- Pages Ecosystem and UniverseMax already consume /api/ecosystem. Preserve private twin graph, BEEMAX operations and MaxChessDesk. Add a common public handoff using spatialContract's arena origin and no referrer. BEEMAX navigation is advisory only; no command, customer telemetry or capability grant.
- Worker marketplace.ts and customer-auth.ts already resolve expiring sessions. Add an opt-in private representation projection after authentication. No staff token exchange. MAX-CORE supplies ecosystem namespace and Identity ID contract; customer authority retains the mapping. No second identity issuer, event stream, persistence or runtime.

## Graph and authority

Cosmos MAX → continent (domain) → country (host platform) → city (active district) → structure → operation. Containment is the edge; city ID plus structure and action identify destinations. Register a city in the bundled allowlist with a domain, private visitor archetype, paths, assets, accessibility and failure handling. Bind only reviewed internal destinations. Planned nodes have no launch operation. Source availability is distinct from deployment and health. MAX-REALITY promotion requires a revision, observed route and scope, time, verification results and unresolved gates.

Public discovery requires no identity. A signed-in customer may request a self-only application badge. Resolve subject from the current session, bind to the requested registered city and return only its permitted representation; hidden by default, discard on city change, exit or withdrawal. Never send profile IDs, history or coordinates to another viewer. A badge is neither membership nor permission to act. Restricted operations remain with their original resource owners; unknown applications and grants fail closed. Future shared presence requires explicit audience, expiry, fresh application approval and withdrawal enforcement. No ambient broadcast.

Qualification: verify directory and route resolution, chess anchors, planned exclusions, identity isolation, Portal and BEEMAX handoffs and existing application checks. Production, cross-provider federation and GPU qualification require separate evidence.