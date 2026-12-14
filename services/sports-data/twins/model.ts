import type { Source } from "../studio/workspace.js";
import { openGame } from "../studio/workspace.js";
import { fingerprint } from "../nfl-comparison.js";
import { blocks } from "./blocks.js";
export const arenas = {
  NFL: { length: 120, width: 53.33, slots: 11, surface: "gridiron" },
  NBA: { length: 94, width: 50, slots: 5, surface: "hardwood" },
} as const;
export function catalog({ game: g, events }: Source) {
  const make = (
    kind: "game" | "team" | "player" | "historical" | "simulation",
    entity: string,
    label: string,
  ) => ({
    id: [g.id, kind, entity].join("~"),
    kind,
    entity,
    label,
    game: g.id,
    sport: g.sport,
  });
  return [
    make("game", g.id, "Matchup"),
    make("simulation", g.id, "Simulation"),
    ...(events.length
      ? [make("historical", events[0].game, "Historical replay")]
      : []),
    ...[g.home, g.away].flatMap((t) => [
      make("team", t.id, t.name),
      ...t.players.map((p) => make("player", p.id, p.name)),
    ]),
  ];
}
export const cameras = ["Broadcast", "Overhead", "End line"] as const;
export async function twin(s: Source, id: string, seed: number) {
  const identity = catalog(s).find((x) => x.id === id);
  if (!identity) throw Error("Unknown twin");
  const history = identity.kind === "historical",
    arena = arenas[s.game.sport];
  const view = await openGame(s, seed, "all"),
    baseline = {
      identity,
      focus:
        [view.cut.game.home, view.cut.game.away]
          .flatMap((t) =>
            t.players.map((p) => ({
              team: t.id,
              player: p.id,
              name: p.name,
              status:
                p.bulletins
                  .slice()
                  .sort((a, b) => b.updated.localeCompare(a.updated))[0]
                  ?.status ?? "UNKNOWN",
            })),
          )
          .find((p) => p.player === identity.entity) ?? null,
      arena,
      cutoff: s.cutoff,
      evidence: view.cut.digest,
      version: "spatial-v1",
      scope: "SYNTHETIC",
      tracking: false,
      cameras,
    };
  const sim = history ? null : await blocks(s, seed);
  const prior = view.cut.included.find(
    (x) => x.packet.game === identity.entity,
  );
  const teams = history
    ? [prior?.packet.team, prior?.packet.rival]
    : [s.game.home.id, s.game.away.id];
  const events = history
    ? view.tape?.health === "CONTIGUOUS" && prior
      ? view.tape.states.map((t) => ({
          event: t.id,
          points: t.score,
          at: t.observed,
          frame: t.seconds,
          refs: [prior.ref],
          action: prior.packet.segments.find((x) => x.id === t.id)!.attack.kind,
        }))
      : []
    : (sim?.first?.[0].steps.map((x, i) => ({
        event: x.event,
        points: sim.first!.map((b) =>
          b.steps.slice(0, i + 1).reduce((n, y) => n + y.points, 0),
        ),
        at: s.cutoff,
        frame: null,
        refs: sim.first!.map((b) => b.ref),
        action: x.kind,
      })) ?? []);
  const states = events.map((e, i) => ({
    ...e,
    revision: i + 1,
    offset: i * 4000,
    formation: formation(identity.sport, i, e.action),
    possession: teams[0],
  }));
  const body = {
    ...baseline,
    teams,
    states,
    clock: "relative-ms",
    classification: history
      ? "RECONSTRUCTED_SYNTHETIC_EVENTS"
      : "COUNTERFACTUAL_SYNTHETIC",
    positions: "SYNTHETIC • NO TRACKING",
    provenance: history ? (view.tape?.digest ?? null) : (sim?.id ?? null),
    config: sim?.config ?? null,
    health: states.length ? "READY" : "UNAVAILABLE",
    lifecycle: "FROZEN",
  };
  return { ...body, digest: await fingerprint(body) };
}
export type Twin = Awaited<ReturnType<typeof twin>>;
// World units are yards or feet. Anonymous formation slots are never tracking records.
function formation(sport: Source["game"]["sport"], i: number, action: string) {
  const nfl = sport === "NFL",
    advance = nfl ? [-19, -7, 4, 16][i] : [-20, 1, 18, 26][i];
  const pattern = nfl
    ? [
        [-6, 0],
        [-1, -6],
        [-1, -3],
        [-1, 0],
        [-1, 3],
        [-1, 6],
        [-9, 5],
        [-2, -17],
        [0, 19],
        [-4, 12],
        [-3, -11],
      ]
    : [
        [-6, 0],
        [0, -16],
        [2, 17],
        [7, -7],
        [8, 6],
      ];
  const slots = [0, 1].flatMap((side) =>
    pattern.map(([x, z], j) => ({
      side,
      number: j + 1,
      x: advance + (side ? 3 - x : x) + (j > 6 && action === "pass" ? 7 : 0),
      z: z + Math.sin(i * 2 + j) * 3,
    })),
  );
  return {
    slots,
    ball: { x: slots[0].x + 1, z: slots[0].z, y: nfl ? 1.3 : 3 },
  };
}
