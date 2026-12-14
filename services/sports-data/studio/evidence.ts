import { fingerprint } from "../nfl-comparison.js";
export type Sport = "NFL" | "NBA";
export type Club = {
  id: string;
  name: string;
  players: {
    id: string;
    name: string;
    position: string;
    status: string;
    bulletins: { status: string; updated: string }[];
  }[];
};
export type Game = {
  sport: Sport;
  id: string;
  start: string;
  home: Club;
  away: Club;
};
export type Segment = {
  id: string;
  period: number;
  state: "level" | "behind";
  points: number;
  allowed: number;
  plan: boolean | null;
  turnover: boolean | null;
  opponentTurnover: boolean | null;
  unit: string;
  drive: string | null;
  possession: string | null;
  // First eligible snap or shot of this synthetic segment, plus the opposing observation.
  attack: Action;
  faced: Action;
};
export type Action = {
  kind: "pass" | "run" | "rim" | "three";
  pressure: boolean | null;
  yards: number | null;
  made: boolean | null;
  down: number | null;
  distance: number | null;
  zone: string;
  transition: boolean | null;
  rebound: boolean | null;
  foul: boolean | null;
};
export type Packet = {
  sport: Sport;
  game: string;
  team: string;
  rival: string;
  ended: string;
  published: string;
  observed: string;
  ingested: string;
  source: string;
  revision: number;
  segments: Segment[];
};
export type Feed = {
  namespace: string;
  scope: "SYNTHETIC";
  license: "fixture-only";
  version: "packet-v1";
  read: () => Promise<Packet[]>;
};
export function utc(t: string) {
  if (!Number.isFinite(Date.parse(t)) || new Date(t).toISOString() !== t)
    throw Error("Invalid UTC timestamp");
  return t;
}
export const unique = <T>(items: T[]) => [...new Set(items)];
export async function capture(feed: Feed) {
  if (
    feed.scope !== "SYNTHETIC" ||
    feed.license !== "fixture-only" ||
    feed.version !== "packet-v1" ||
    !feed.namespace.startsWith("fixture://")
  )
    throw Error("No authorized adapter");
  let attempts = 0;
  for (;;) {
    try {
      attempts++;
      const packets = structuredClone(await feed.read());
      return {
        version: feed.version,
        scope: feed.scope,
        license: feed.license,
        namespace: feed.namespace,
        attempts,
        packets,
      };
    } catch (error) {
      if (
        attempts === 3 ||
        !(error instanceof Error) ||
        error.message !== "TEMPORARY"
      )
        throw error;
    }
  }
}
export type Archive = Awaited<ReturnType<typeof capture>>;
export async function freeze(archive: Archive, game: Game, cutoff: string) {
  if (
    utc(cutoff) >= utc(game.start) ||
    !["NFL", "NBA"].includes(game.sport) ||
    !game.id ||
    !game.home.id ||
    !game.away.id ||
    game.home.id === game.away.id ||
    archive.scope !== "SYNTHETIC" ||
    archive.version !== "packet-v1" ||
    archive.license !== "fixture-only" ||
    !archive.namespace.startsWith("fixture://")
  )
    throw Error("Invalid historical boundary");
  game = structuredClone(game);
  const playerIds = [...game.home.players, ...game.away.players].map(
    (p) => p.id,
  );
  if (
    playerIds.some((x) => !x) ||
    unique(playerIds).length !== playerIds.length
  )
    throw Error("Ambiguous roster");
  for (const club of [game.home, game.away])
    for (const player of club.players)
      player.bulletins = player.bulletins.filter(
        (b) => utc(b.updated) <= cutoff,
      );
  const excluded: { ref: string; reason: string }[] = [],
    versions = new Map<string, { packet: Packet; ref: string }[]>();
  for (const p of structuredClone(archive.packets)) {
    const ref = await fingerprint([archive.namespace, p]);
    const clocks = [p.ended, p.published, p.observed, p.ingested].map(utc);
    if (clocks.some((t) => t > cutoff)) {
      excluded.push({ ref, reason: "later than cutoff" });
      continue;
    }
    if (
      clocks.some((t, i) => i > 0 && t < clocks[i - 1]) ||
      !p.source.startsWith(archive.namespace + "/") ||
      !p.game ||
      p.game === game.id ||
      p.sport !== game.sport ||
      ![game.home.id, game.away.id].includes(p.team) ||
      !p.rival ||
      p.rival === p.team ||
      !Number.isSafeInteger(p.revision) ||
      p.revision < 1
    )
      throw Error("Source or identity conflict");
    const ids = p.segments.map((x) => x.id);
    if (
      unique(ids).length !== ids.length ||
      p.segments.some(
        (x) =>
          !x.id ||
          ![game.home, game.away]
            .find((t) => t.id === p.team)
            ?.players.some((player) => player.id === x.unit) ||
          [x.plan, x.turnover, x.opponentTurnover].some(
            (v) => v !== null && typeof v !== "boolean",
          ) ||
          !Number.isInteger(x.period) ||
          x.period < 1 ||
          !["level", "behind"].includes(x.state) ||
          [x.points, x.allowed].some(
            (n) => !Number.isSafeInteger(n) || n < 0,
          ) ||
          [x.attack, x.faced].some(
            (a) =>
              [a.made, a.pressure, a.foul, a.transition, a.rebound].some(
                (v) => v !== null && typeof v !== "boolean",
              ) ||
              [a.down, a.distance, a.yards].some(
                (v) => v !== null && !Number.isFinite(v),
              ) ||
              !(
                p.sport === "NFL" ? ["pass", "run"] : ["rim", "three"]
              ).includes(a.kind),
          ),
      )
    )
      throw Error("Invalid segment");
    const group = versions.get(p.game) ?? [];
    if (
      group.some(
        (x) =>
          x.packet.team !== p.team ||
          x.packet.rival !== p.rival ||
          x.packet.ended !== p.ended ||
          (x.packet.revision === p.revision && x.ref !== ref) ||
          (x.packet.revision > p.revision && x.packet.ingested < p.ingested) ||
          (x.packet.revision < p.revision && x.packet.ingested > p.ingested),
      )
    )
      throw Error("Conflicting revision");
    if (group.some((x) => x.ref === ref))
      excluded.push({ ref, reason: "duplicate" });
    else group.push({ packet: p, ref });
    versions.set(p.game, group);
  }
  const included = [...versions.values()]
    .map((g) => {
      const [latest, ...prior] = g.sort(
        (a, b) => b.packet.revision - a.packet.revision,
      );
      for (const x of prior)
        excluded.push({ ref: x.ref, reason: "superseded" });
      return latest;
    })
    .sort((a, b) => a.ref.localeCompare(b.ref));
  if (unique(included.map((x) => x.packet.source)).length !== included.length)
    throw Error("Repeated packet source across games");
  const body = {
    version: "cut-v1",
    scope: archive.scope,
    license: archive.license,
    namespace: archive.namespace,
    cutoff,
    game,
    included,
  };
  return {
    ...body,
    excluded,
    digest: await fingerprint(body),
    ageHours: included.length
      ? (Date.parse(cutoff) -
          Math.max(...included.map((x) => Date.parse(x.packet.ingested)))) /
        3600000
      : null,
  };
}
export type Cut = Awaited<ReturnType<typeof freeze>>;
