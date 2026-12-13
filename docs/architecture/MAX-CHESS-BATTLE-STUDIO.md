<!-- coderabbit-ai-generated:v1 -->

# MAX-CHESS · Battle Studio architecture

Battle Studio extends the existing Marketplace `/max-chess` experience. The Three.js Arena remains the default and chess.js remains the authority for moves, game status and PGN. The current local game, draft keys, validation lab and review API retain their existing contracts. No new domain or MAX-CORE, BEEMAX or ICV integration is involved.

## One displayed match position

The Arena owns the active game and a separate replay cursor. In Arena mode, Battle Studio seeks that cursor, so pressure, commentary, highlights, the Arena and any explicitly shared HUD position follow the same frame. Return to the live board restores the active position without applying replay moves to it. The curated Drunkin Tiger versus Proud Monkey sequence is parsed by chess.js and uses a separate cursor; it never enters the Arena draft or HUD share.

`battle.ts` derives before/after weighted attack changes from the existing doctrine and traces the last mover backwards through history, including a rook moved implicitly by castling. Capture/check jump points and the timed timeline are derived from recorded moves. Pressure describes attack geometry; it is not a legal-mobility map, material score, skill assessment or evaluation. Archetypes are editorial hypotheses with observable evidence prompts and an optional comparison, not classifications or automatic player assignments.

## Arena and Portal boundaries

The Arena highlights the last move in both render modes. The native renderer animates a known forward transition when the preceding and resulting FEN match the move, using the existing mesh templates and frame invalidation loop. Arbitrary jumps, context reconstruction and reduced-motion playback snap to the position. Pieces move visually only after chess.js has accepted the move. A captured piece animates out of the scene; it carries no picking target.

Portal still owns the read-only HUD and derives pressure deltas from the single validated SAN transition it already receives. It receives no additional history, identities, lens selections or review data. Authentication, origin pairing, private reply port and disconnect behavior are unchanged.

## Validation boundaries

Local Preview can exercise play, replay, recovery, sharing and the fallback. Hardware rendering and animation quality require a real WebGL2 runner; production authorization and D1 acceptance still require their separately approved environments. The existing Phase 2 acceptance register and criteria remain in force. The R024/R026/R027 source references were not present in the inspected checkout; this increment follows the implemented Arena palette and retains its existing presentation hierarchy.
