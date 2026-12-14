import { fingerprint } from "../nfl-comparison.js";
import { qualify } from "./research.js";
import type { Source } from "../studio/workspace.js";
export async function blocks(s: Source, seed: number, exclude = "") {
  const { c, ready } = await qualify(s);
  if (!Number.isSafeInteger(seed) || seed < 0 || seed > 4294967295)
    throw Error("Invalid seed");
  const pools = [c.game.home, c.game.away].map((t) =>
    c.included.filter(
      (x) =>
        x.packet.team === t.id &&
        !x.packet.segments.some((y) => y.unit === exclude),
    ),
  );
  const config = {
    algorithm: "paired-block-v1",
    seed,
    exclude,
    source: c.digest,
    trials: 256,
  };
  let state = seed;
  const draw = () =>
    (state = (Math.imul(1664525, state) + 1013904223) >>> 0) / 4294967296;
  const runs =
    ready && pools.every((p) => p.length)
      ? Array.from({ length: config.trials }, () =>
          pools.map((p) => {
            const { ref, packet } = p[Math.floor(draw() * p.length)];
            const steps = packet.segments
              .slice()
              .sort((a, b) => a.period - b.period)
              .map((x) => ({
                event: x.id,
                cluster: s.game.sport === "NFL" ? x.drive : x.possession,
                points: x.points,
                kind: x.attack.kind,
                unit: x.unit,
                period: x.period,
              }));
            return {
              ref,
              steps,
              total: steps.reduce((n, x) => n + x.points, 0),
            };
          }),
        )
      : [];
  const summaries = pools.map((_, i) => {
    const xs = runs.map((r) => r[i].total).sort((a, b) => a - b);
    return xs.length
      ? {
          mean: xs.reduce((a, b) => a + b) / xs.length,
          range: [xs[0], xs[xs.length - 1]],
        }
      : null;
  });
  const body = {
    config,
    summaries,
    first: runs[0] ?? null,
    reason: runs.length ? null : "INSUFFICIENT_SUPPORT",
    sequence: await fingerprint(runs.map((r) => r.map((t) => t.ref))),
  };
  return { ...body, id: await fingerprint(body) };
}
