// Synthetic FRR WP001 replay. No external feed, grant or storage.
import { capture, type Action, type Packet } from "./evidence.js";
import type { Source } from "./workspace.js";
const stamp = (d: number) => new Date(Date.UTC(2099, 0, d)).toISOString();
const namespace = "fixture://frr";
const club = (id: string, name: string) => ({
  id,
  name,
  players: [
    {
      id: id + "-p",
      name: "Synthetic " + id,
      position: "QB",
      status: "active",
      bulletins: [
        { status: "Fixture only", updated: stamp(3) },
        { status: "Future fixture", updated: stamp(12) },
      ],
    },
  ],
});
export async function rehearsalSource(): Promise<Source> {
  const home = club("h", "Harbor Owls"),
    away = club("a", "Mesa Lights");
  const game: Source["game"] = {
    sport: "NFL",
    id: "frr-synthetic-nfl",
    start: stamp(11),
    home,
    away,
  };
  const action = (j: number, side: number): Action => ({
    kind: j % 2 ? "run" : "pass",
    pressure: j % 2 ? null : side === 0,
    yards: side === 0 ? 12 : 4,
    made: null,
    down: 2,
    distance: 5,
    zone: "midfield",
    transition: null,
    rebound: null,
    foul: null,
  });
  const packets = [home, away].flatMap((team, i) =>
    [0, 1, 2].map((n): Packet => ({
      sport: "NFL",
      game: team.id + "-prior-" + n,
      team: team.id,
      rival: "rival-" + n,
      source: namespace + "/" + team.id + "/" + n,
      revision: 1,
      ended: stamp(2 + n),
      published: stamp(3 + n),
      observed: stamp(4 + n),
      ingested: stamp(5 + n),
      segments: Array.from({ length: 4 }, (_, j) => ({
        id: team.id + "-" + n + "-" + j,
        unit: team.players[0].id,
        period: j + 1,
        state: j < 2 ? "level" : "behind",
        points: [3, 7, 0, 10][(j + i + n) % 4],
        allowed: [0, 3, 7, 0][j],
        plan: j !== 2,
        turnover: j === i,
        opponentTurnover: j === 1 - i,
        drive: "drive" + j,
        possession: "pos" + j,
        attack: action(j, i),
        faced: action(j, 1 - i),
      })),
    })),
  );
  const late = { ...packets[0], revision: 2, ingested: stamp(12) };
  const archive = await capture({
    namespace,
    scope: "SYNTHETIC",
    license: "fixture-only",
    version: "packet-v1",
    read: async () => [...packets, late],
  });
  const events: Source["events"] = packets[0].segments.map((s, i) => ({
    game: packets[0].game,
    seq: i + 1,
    id: s.id,
    observed: packets[0].observed,
    points: [s.points, s.allowed],
    media: null,
  }));
  return {
    game,
    cutoff: stamp(10),
    archive,
    events,
    trials: [],
    split: stamp(2),
    runtime: { storage: "fixture", verified: false, id: "not-persisted" },
  };
}
