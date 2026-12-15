import { fingerprint } from "../nfl-comparison.js";
import { utc } from "./evidence.js";
export type Tick = {
  game: string;
  seq: number;
  id: string;
  observed: string;
  points: [number, number];
  media: null | {
    source: string;
    frame: number;
    fps: number;
    reviewed: boolean;
  };
};
export async function reconstruct(game: string, events: Tick[], asOf: string) {
  utc(asOf);
  const ids = new Set<string>(),
    sequence = new Map<number, Tick>();
  let duplicates = 0;
  for (const e of structuredClone(events)) {
    if (utc(e.observed) > asOf) continue;
    if (
      e.game !== game ||
      !e.id ||
      !Number.isSafeInteger(e.seq) ||
      e.seq < 1 ||
      e.points.length !== 2 ||
      e.points.some((x) => !Number.isSafeInteger(x) || x < 0)
    )
      throw Error("Invalid event");
    const old = sequence.get(e.seq);
    if (old && (await fingerprint(old)) === (await fingerprint(e))) {
      duplicates++;
      continue;
    }
    if (old || ids.has(e.id)) throw Error("Conflicting event");
    ids.add(e.id);
    sequence.set(e.seq, e);
  }
  const score = [0, 0],
    states = [];
  for (let i = 1; sequence.has(i); i++) {
    const e = sequence.get(i)!,
      m = e.media;
    if (
      m &&
      (!m.source.startsWith("fixture://") ||
        !Number.isFinite(m.fps) ||
        m.fps <= 0 ||
        !Number.isSafeInteger(m.frame) ||
        m.frame < 0)
    )
      throw Error("Unqualified media");
    score[0] += e.points[0];
    score[1] += e.points[1];
    states.push({
      ...e,
      score: [...score],
      seconds: m?.reviewed ? m.frame / m.fps : null,
    });
  }
  const body = {
    version: "synthetic-tape-v1",
    game,
    asOf,
    duplicates,
    states,
    pending: [...sequence.keys()]
      .filter((n) => n > states.length)
      .sort((a, b) => a - b),
    health:
      states.length < sequence.size
        ? "GAP"
        : states.length
          ? "CONTIGUOUS"
          : "EMPTY",
    live: false,
  };
  return { ...body, digest: await fingerprint(body) };
}
