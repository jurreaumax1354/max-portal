import { utc } from "../studio/evidence.js";

// Metadata only: audit a prospective split before any test outcomes are opened.
export interface GameEnvelope {
  game: string;
  opponent: string;
  kickoff: string;
  available: string;
  sequences: string[];
}
export function playerSplit(
  groups: {
    train: GameEnvelope[];
    validation: GameEnvelope[];
    sealed: GameEnvelope[];
  },
  protocol: { trained: string; frozen: string; unseenOpponents: boolean },
) {
  const trained = utc(protocol.trained),
    frozen = utc(protocol.frozen);
  if (trained >= frozen) throw Error("Invalid freeze order");
  const games = new Set<string>(),
    sequences = new Set<string>(),
    prior = new Set<string>();
  const check = (
    rows: GameEnvelope[],
    after: string | null,
    before: string | null,
  ) => {
    if (!rows.length) throw Error("Empty partition");
    return rows.map((row) => {
      const kickoff = utc(row.kickoff),
        available = utc(row.available);
      if (
        kickoff >= available ||
        (after && kickoff <= after) ||
        (before && available > before)
      )
        throw Error("Temporal leakage");
      if (
        !row.game.trim() ||
        games.has(row.game) ||
        !row.opponent.trim() ||
        !row.sequences.length
      )
        throw Error("Missing or repeated game identity");
      games.add(row.game);
      if (before) prior.add(row.opponent);
      else if (protocol.unseenOpponents && prior.has(row.opponent))
        throw Error("Opponent overlap");
      for (const id of row.sequences) {
        if (!id.trim() || sequences.has(id))
          throw Error("Missing or repeated sequence");
        sequences.add(id);
      }
      return row.game;
    });
  };
  return {
    train: check(groups.train, null, trained),
    validation: check(groups.validation, trained, frozen),
    sealed: check(groups.sealed, frozen, null),
  };
}
