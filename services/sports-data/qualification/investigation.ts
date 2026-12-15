import type { Source } from "../studio/workspace.js";
import { qualify } from "../twins/research.js";
import { response, sensitivity } from "./protocol.js";
import { trajectory } from "./trajectory.js";
import { fingerprint } from "../nfl-comparison.js";

// Conditional planning only. Multiple bins use a simultaneous union bound.
export function precisionPlan(error: number, alpha: number, bins: number) {
  if (!(
    error > 0 &&
    error < 1 &&
    alpha > 0 &&
    alpha < 1 &&
    Number.isSafeInteger(bins) &&
    bins >= 1
  ))
    throw Error("Invalid precision");
  const blocks = (width: number, claims = 1) =>
    Math.ceil((width ** 2 * Math.log((2 * claims) / alpha)) / (2 * error ** 2));
  return {
    error,
    alpha,
    bins,
    brier: blocks(1),
    pairedBrier: blocks(2),
    calibrationPerBin: blocks(2, bins),
    logLoss: null,
    assumption:
      "Independent game blocks; fixed bins and claims. Unbounded log loss needs a separate tail assumption.",
  };
}
export async function investigation(s: Source) {
  const { c, intervals, coverage } = await qualify(s);
  const packets = c.included.map(({ packet: p, ref }, i) => ({
    ref,
    game: p.game,
    team: p.team,
    ended: p.ended,
    revision: p.revision,
    source: p.source,
    observed: p.observed,
    ingested: p.ingested,
    published: p.published,
    complete: coverage[i].complete,
    units: [...new Set(p.segments.map((x) => x.unit))].map((player) => ({
      player,
      events: p.segments.filter((x) => x.unit === player).map((x) => x.id),
      status:
        intervals.find(
          (x) =>
            x.player === player &&
            x.team === p.team &&
            x.from <= p.ended &&
            (!x.until || p.ended < x.until),
        )?.status ?? null,
    })),
  }));
  const first = "1970-01-01T00:00:00.000Z";
  const dates = [...new Set(packets.map((x) => x.ended))].sort();
  const windows = await Promise.all(
    [
      ...(dates.length > 1
        ? [{ label: "Recent", from: dates[1], unit: "" }]
        : []),
      ...[...new Set(packets.flatMap((x) => x.units.map((u) => u.player)))].map(
        (unit) => ({ label: `Without ${unit}`, unit, from: first }),
      ),
    ].map(async (w) => ({
      ...w,
      excluded: packets
        .filter(
          (x) => x.ended < w.from || x.units.some((u) => u.player === w.unit),
        )
        .map((x) => x.ref),
      metrics: (await sensitivity(s, w.from, "", w.unit)).map(
        ({ name, support, baseline, result }) => ({
          name,
          support,
          baseline,
          result,
        }),
      ),
    })),
  );
  const body = {
    version: "investigation-v1",
    source: c.digest,
    packets,
    windows,
    precision: precisionPlan(0.1, 0.05, 5),
  };
  return { ...body, id: await fingerprint(body) };
}
// The grant's evidence and paired trajectory bind the local comparison. No invented tracking.
export async function responsivePath(
  s: Source,
  base: Awaited<ReturnType<typeof trajectory>>,
) {
  const r = await response(s, base.config.seed);
  if (
    r.config.source !== base.config.cut ||
    r.config.baseline !== base.digest ||
    (await fingerprint([base.config, base.steps])) !== base.digest
  )
    throw Error("Unbound response");
  if (!r.steps.length) return null;
  const steps = r.steps.map((x, i) => {
    if (x.offset !== base.steps[i]?.offset || !x.cluster)
      throw Error("Unaligned response");
    return { ...x, offense: x.side, event: x.id };
  });
  return { ...r, steps };
}
