import { utc, type Sport } from "../studio/evidence.js";
import { fingerprint } from "../nfl-comparison.js";
export type Rights = {
  source: string;
  game: string;
  sport: Sport;
  expires: string;
  scope: "SYNTHETIC";
  permissions: ("coordinates" | "frames")[];
  roster: string[];
};
type Feed = {
  source: string;
  game: string;
  revision: number;
  prior: string | null;
  basis: "NFL_CENTER_YARDS" | "NBA_CENTER_FEET";
  hz: number;
  start: string;
  published: string;
  offsetMs: number;
  frames: {
    index: number;
    time: string;
    event: string;
    positions: { id: string; x: number; z: number; confidence: number }[];
  }[];
};
export async function tracking(
  r: Rights,
  f: Feed,
  at: string,
  previous?: {
    revision: number;
    digest: string;
    game: string;
    source: string;
    published: string;
  },
) {
  if (
    !r.source.startsWith("fixture://") ||
    r.scope !== "SYNTHETIC" ||
    !r.game ||
    !["NFL", "NBA"].includes(r.sport) ||
    r.source !== f.source ||
    r.game !== f.game ||
    utc(at) >= utc(r.expires) ||
    !r.permissions.includes("coordinates") ||
    !r.roster.length ||
    new Set(r.roster).size !== r.roster.length ||
    r.roster.some((x) => !x || x === "ball")
  )
    throw Error("Rights unavailable");
  const nfl = r.sport === "NFL";
  if (
    f.basis !== (nfl ? "NFL_CENTER_YARDS" : "NBA_CENTER_FEET") ||
    f.revision !== (previous?.revision ?? 0) + 1 ||
    f.prior !== (previous?.digest ?? null) ||
    (previous &&
      (previous.source !== f.source ||
        previous.game !== f.game ||
        previous.published > f.published)) ||
    !Number.isFinite(f.hz) ||
    f.hz <= 0 ||
    !Number.isFinite(f.offsetMs) ||
    utc(f.published) > at ||
    !f.frames.length
  )
    throw Error("Incompatible tracking");
  const ids = [...r.roster, "ball"],
    start = Date.parse(utc(f.start));
  let prior = -1;
  const timeline = f.frames.map((x) => {
    if (
      !x.event ||
      !Number.isSafeInteger(x.index) ||
      x.index <= prior ||
      utc(x.time) > f.published ||
      Date.parse(x.time) !== start + Math.round((x.index * 1000) / f.hz) ||
      new Set(x.positions.map((p) => p.id)).size !== x.positions.length ||
      x.positions.some(
        (p) =>
          !ids.includes(p.id) ||
          ![p.x, p.z, p.confidence].every(Number.isFinite) ||
          Math.abs(p.x) > (nfl ? 60 : 47) ||
          Math.abs(p.z) > (nfl ? 26.667 : 25) ||
          p.confidence < 0 ||
          p.confidence > 1,
      )
    )
      throw Error("Invalid spatial sample");
    const gap = x.index - prior - 1;
    prior = x.index;
    return {
      event: x.event,
      missing: ids.filter((id) => !x.positions.some((p) => p.id === id)),
      gap,
      mediaMs:
        r.permissions.includes("frames") &&
        (x.index * 1000) / f.hz + f.offsetMs >= 0
          ? (x.index * 1000) / f.hz + f.offsetMs
          : null,
    };
  });
  return {
    revision: f.revision,
    game: f.game,
    source: f.source,
    published: f.published,
    digest: await fingerprint([r, f]),
    timeline,
    health: timeline.some((x) => x.missing.length || x.gap)
      ? "UNAVAILABLE"
      : "SYNTHETIC",
    trackingAuthorized: false,
  };
}
// Only explicitly reviewed local references may join the replay timeline.
export async function align(
  r: Rights,
  feed: Feed,
  at: string,
  review: {
    game: string;
    source: string;
    digest: string;
    reviewer: string;
    events: string[];
    at: string;
  },
  previous?: Parameters<typeof tracking>[3],
) {
  const data = await tracking(r, feed, at, previous);
  if (
    !r.permissions.includes("frames") ||
    !review.reviewer.trim() ||
    review.source !== r.source ||
    review.digest !== data.digest ||
    review.game !== r.game ||
    utc(review.at) > at ||
    review.at < data.published
  )
    throw Error("No reviewed media rights");
  const frames = data.timeline.map((x, i) => ({
    ...x,
    index: feed.frames[i].index,
    at: feed.frames[i].time,
    available:
      review.events.includes(x.event) &&
      x.mediaMs !== null &&
      x.gap === 0 &&
      !x.missing.length,
  }));
  return {
    version: "mock-alignment-v1",
    frames,
    reference: await fingerprint([data.digest, review]),
    continuous: frames.every((x) => x.available),
    video: false,
  };
}
