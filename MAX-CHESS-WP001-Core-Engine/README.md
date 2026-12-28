# MAX-CHESS WP001 — Core Engine Adapter

## Purpose

This package establishes a single MAX-CHESS domain boundary around the established
`chess.js` rules engine. It exposes legal move generation, validated move application,
game status, FEN/PGN serialization, move history, and deterministic replay.

## Important implementation boundary

This is an implementation candidate, not a verified integration into `max-portal`.
It does not replace the repository's existing engine until the authoritative source
has been inspected and compatibility has been established.

The package delegates chess-rule correctness to the pinned dependency rather than
claiming a newly invented rules engine. Confirm dependency version, licensing,
repository policy, and existing engine reuse before merging.

## Run

```bash
npm install
npm run typecheck
npm test
```

## Acceptance coverage

- Initial legal move count
- Illegal move rejection and state preservation
- Checkmate and result
- Stalemate
- Castling availability
- En passant availability
- Promotion
- PGN round trip
- Replay position integrity
- FEN validation

## Known scope limitations

This first package does not implement persistence, clocks, multiplayer, tournament
administration, engine evaluation, MAX-FLOW, archetypes, or QGA experiments.
Those are separate work packages and integration boundaries.
