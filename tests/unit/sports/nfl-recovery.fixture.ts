import { fingerprint } from "../../../services/sports-data/nfl-comparison.js";
import type {
  PregameInput,
  Qualification,
} from "../../../services/sports-data/nfl-pregame-reconstruction.js";

export const stamp = (day: number) =>
  new Date(Date.UTC(2020, 0, day)).toISOString();

export function matchup(away = "away", offset = 0): PregameInput {
  const source = "fixture://nfl-recovery";
  const schedule = {
    source,
    game: `target-${away}-${offset}`,
    home: "home",
    away,
    revision: "1",
    published: stamp(1 + offset),
    received: stamp(2 + offset),
    expires: stamp(20 + offset),
    kickoff: stamp(18 + offset),
  };
  return {
    schema: "nfl-asof-quarters-v1",
    scope: "SYNTHETIC",
    cutoff: stamp(17 + offset),
    schedule,
    periods: ["home", away].flatMap((team, side) =>
      [0, 1, 2].map((n) => ({
        event: `${team}-prior-${n}-${offset}`,
        team,
        opponent: `other-${n}`,
        source,
        revision: "1",
        ended: stamp(5 + n + offset),
        published: stamp(6 + n + offset),
        received: stamp(7 + n + offset),
        expires: stamp(19 + offset),
        scored:
          side === 0
            ? [3, 7, 7, n]
            : away === "strong"
              ? [7, 14, 3, n]
              : [0, 3, 7, n],
        allowed:
          side === 0
            ? [7, 3, 0, n]
            : away === "strong"
              ? [0, 3, 3, n]
              : [7, 7, 3, n],
      })),
    ),
  };
}

export async function approvals(input: PregameInput) {
  const decisions = new Map<string, Qualification>();
  for (const row of [input.schedule, ...input.periods])
    decisions.set(await fingerprint(row), {
      scope: "SYNTHETIC",
      source: row.source,
      reviewer: "fixture-reviewer",
      decisionRef: "fixture-only",
      rightsRef: "fixture-only",
      freshnessPolicyRef: "fixture-expiry",
      validFrom: row.received,
      validUntil: row.expires,
    });
  return decisions;
}
