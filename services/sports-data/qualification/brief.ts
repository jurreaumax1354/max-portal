import { investigation } from "./investigation.js";
import type { Source } from "../studio/workspace.js";
import { unique } from "../studio/evidence.js";
import { history, qualify } from "../twins/research.js";
import { sensitivity, response } from "./protocol.js";
import { trajectory } from "./trajectory.js";
import { lockPlan, unseal } from "./custody.js";
import { fingerprint } from "../nfl-comparison.js";

// Local fixture protocol fixed independently of the observed scores.
const rule = {
  minimum: 4,
  maximumBrier: 0.25,
  reviewer: "fixture-panel",
  benchmark: "neutral-baseline-v1 / 42",
};
export async function benchmark(s: Source) {
  const games = unique(s.trials.map((x) => x.game)).sort();
  if (
    games.includes(s.game.id) ||
    s.trials.some((x) => x.sport !== s.game.sport)
  )
    throw Error("Foreign cohort");
  const plan = await lockPlan(
    { ...rule, registered: "2099-01-01T00:00:00.000Z", split: s.split },
    games,
    [],
    "fixture-archive",
  );
  const report = await unseal(s, plan, plan.lock);
  return {
    rule,
    lock: plan.lock,
    archive: report.archive,
    models: report.report.models.map((m) => ({
      ...m,
      shortfall: Math.max(0, rule.minimum - m.eligible),
    })),
    abstentions: report.counts.abstentions,
    gate: report.candidate.action,
    forecast: report.candidate.id,
  };
}
export async function profiles(s: Source) {
  const { c, ready } = await qualify(s),
    nfl = s.game.sport === "NFL";
  const teams = [c.game.home, c.game.away];
  const people = teams.flatMap((team) =>
    team.players.map((p) => ({ p, team })),
  );
  if (unique(people.map((x) => x.p.id)).length !== people.length)
    throw Error("Ambiguous participant");
  const rows = people
    .map(({ p, team }) => {
      const probes = c.included
        .filter((x) => x.packet.team === team.id)
        .flatMap(({ packet, ref }) =>
          packet.segments
            .filter((x) => x.unit === p.id)
            .map((x) => ({
              game: packet.game,
              revision: packet.revision,
              ref,
              event: x.id,
              cluster: nfl ? x.drive : x.possession,
              hit: nfl
                ? x.attack.yards === null
                  ? null
                  : x.attack.yards >= 20
                : x.attack.made,
              turnover: x.turnover,
            })),
        );
      const hits = probes.filter((x) => x.hit === true).length,
        n = probes.length;
      const rate =
        ready && n && probes.every((x) => x.hit !== null && x.cluster)
          ? hits / n
          : null;
      return {
        id: p.id,
        name: p.name,
        position: p.position,
        team: team.name,
        teamId: team.id,
        availability:
          p.bulletins
            .slice()
            .sort((a, b) => b.updated.localeCompare(a.updated))[0]?.status ??
          "Unknown",
        hits,
        n,
        rate,
        probes,
      };
    })
    .sort((a, b) => (b.rate ?? -1) - (a.rate ?? -1));
  return rows.map((row) => ({
    ...row,
    rank:
      row.rate === null
        ? null
        : 1 + rows.filter((x) => x.rate !== null && x.rate > row.rate!).length,
  }));
}
export async function stability(s: Source) {
  const series = await history(s);
  return series.at(-1)!.teams.map(({ assessment: a }, i) => {
    const prior = series
      .slice(0, -1)
      .reverse()
      .map((x) => x.teams[i].assessment)
      .find(
        (x) => x.packet && x.packet !== a.packet && x.version === a.version,
      );
    return {
      ...a,
      prior: prior?.id ?? null,
      changes: a.facts.map((f) => {
        const old = prior?.facts.find((x) => x.key === f.key)?.score;
        return {
          key: f.key,
          periods: f.sample.map((v, i) => {
            const before = prior?.facts.find((x) => x.key === f.key)?.sample[i];
            return {
              period: i + 1,
              before: before ?? null,
              now: v,
              changed: before == null || v == null ? null : before !== v,
            };
          }),
          delta: old != null && f.score != null ? f.score - old : null,
        };
      }),
    };
  });
}
export async function network(s: Source) {
  const { c } = await qualify(s),
    first = "1970-01-01T00:00:00.000Z";
  const shared = unique(c.included.map((x) => x.packet.rival)).filter(
    (r) =>
      unique(
        c.included
          .filter((x) => x.packet.rival === r)
          .map((x) => x.packet.team),
      ).length > 1,
  );
  return {
    base: await sensitivity(s, first),
    exclusions: await Promise.all(
      shared.map(async (rival) => ({
        rival,
        metrics: await sensitivity(s, first, rival),
      })),
    ),
  };
}
export async function branch(s: Source, seed: number) {
  const base = await trajectory(s, seed),
    reply = await response(s, seed);
  const paired = reply.steps.map((x, i) => {
    const b = base.steps[i];
    if (!b || x.offset !== b.offset) throw Error("Unaligned period");
    return {
      offset: x.offset,
      base: b.score,
      reply: x.score,
      refs: [b.ref, x.ref],
      cluster: x.cluster,
      unit: x.unit,
    };
  });
  return {
    paired,
    config: reply.config,
    digest: await fingerprint([base.digest, reply.digest, paired]),
  };
}
export async function brief(s: Source) {
  const { c } = await qualify(s),
    players = await profiles(s),
    teams = await stability(s),
    geometry = await network(s),
    simulation = await branch(s, 42),
    audit = await benchmark(s);
  const body = {
    game: s.game.id,
    cutoff: c.cutoff,
    source: c.digest,
    players,
    teams,
    geometry,
    investigation: await investigation(s),
    simulation,
    audit,
    metric: s.game.sport === "NFL" ? "Explosive plays" : "Shots made",
  };
  return { ...body, id: await fingerprint(body) };
}
export type Brief = Awaited<ReturnType<typeof brief>>;
export function answer(b: Brief, player: string, text: string) {
  const p = b.players.find((x) => x.id === player);
  if (!p) throw Error("Unknown player");
  const a = b.teams.find((x) => x.team === p.teamId)!,
    last = b.simulation.paired.at(-1);
  const topic = text.toLowerCase();
  if (/coverage|missing|evidence/.test(topic)) {
    const packets = b.investigation.packets.filter((x) =>
      x.units.some((u) => u.player === player),
    );
    return `${p.name} · ${packets.filter((x) => x.complete).length}/${packets.length} complete linked packets as of ${b.cutoff}. ${packets.filter((x) => x.units.some((u) => u.player === player && u.status === null)).length} without a dated availability report. Unit probes only.`;
  }
  if (/changed|change|stability/.test(topic))
    return `${p.team} · ${a.changes.map((x) => x.key + ": " + (x.delta === null ? "unknown" : x.delta + " (" + x.periods.filter((y) => y.changed).length + " changed periods)")).join("; ")}. Packet differences, not evidence of a performance trend.`;
  if (/sample|precision/.test(topic))
    return `At ±0.10, 95% conditional precision requires ${b.investigation.precision.brier} independent games for a single mean Brier score. Four is a fixture check only.`;
  if (/predict|win|odds|accuracy|forecast/.test(topic))
    return `${b.audit.gate} · No authorized forecast. ${b.audit.models.map((m) => `${m.model}: ${m.eligible}/${b.audit.rule.minimum} required games`).join("; ")}. Synthetic benchmark only.`;
  if (/simulat|scenario|counterfactual/.test(topic))
    return last
      ? `Seed 42 · paired periods ${last.base.join("–")}; trailing-side response ${last.reply.join("–")}. Synthetic stress test only.`
      : "Insufficient scenario support.";
  if (/sicm|coherence|assessment/.test(topic))
    return `${p.team} · CI ${a.ci ?? "unavailable"}. ${a.facts.map((f) => `${f.key} ${f.score ?? "—"}`).join(" · ")}. ${a.limitation}`;
  if (/opponent|matchup|geometry/.test(topic))
    return `${b.geometry.exclusions.length} shared opponent(s). ${b.geometry.base.map((x) => `${x.name}: ${x.support} matched`).join("; ")}. Inspect exclusions before interpreting direction.`;
  if (/rank|compare|leader/.test(topic))
    return `${b.metric} · ${b.players.map((x) => `${x.name}: ${x.rank === null ? "unranked" : `${x.hits}/${x.n}`}`).join("; ")}. Unit-linked probes, not individual box scores.`;
  if (/player|profile|availability|available/.test(topic))
    return `${p.name} · ${p.team} · ${p.position}. Availability: ${p.availability}. ${p.n} linked period probes.`;
  return "I can compare players, explain SICM, inspect opponents, compare scenarios or check forecast eligibility. Ask about one of these topics.";
}
