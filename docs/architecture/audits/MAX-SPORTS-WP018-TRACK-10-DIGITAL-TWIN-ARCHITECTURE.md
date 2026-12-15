<!-- coderabbit-ai-generated:v1 -->

# WP018 · TRACK 10 DIGITAL TWIN ARCHITECTURE

MAX-SPORTS owns catalog and spatial state in services/sports-data/twins/model.ts, projection in apps/pages/src/pages/sports/twinProjection.ts and issuance in apps/worker/src/sports-twin-local.ts. catalog creates a game, a simulation, a historical replay when available, and one team and one player identity per represented club/player. Fourteen identities in the current synthetic catalog. Each is game-scoped. Team and player modes focus the selected side; no physical coordinate is assigned to a named player.

Identity lookup resolves a frozen Source. WP017 openGame verifies replay against periods. MAX-SIM blocks consumes qualified source and seed for nonhistorical paths. Historical mode consumes only the matching tape for visual state. The monitor receives a bounded series, never a provider stream. The system can function locally without operational Portal access.