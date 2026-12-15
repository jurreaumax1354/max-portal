import { fingerprint } from "../nfl-comparison.js";
import { utc, unique } from "../studio/evidence.js";
import { adjudicate, exposure, reconcile, type Sample } from "./evidence.js";
import { qualify, restrict } from "../twins/research.js";
import type { Source } from "../studio/workspace.js";
import { trajectory } from "./trajectory.js";
export type Witness = {
  issuer: string;
  game: string;
  sport: Sample["sport"];
  issued: string;
  events: string[];
  authorized: string[];
  expires: string;
};
export type Delivery = { sample: Sample; observed: string; grant: string };
// Supplied by the archive custodian separately from the adapter under test.
export async function onboard(
  w: Witness,
  read: () => Promise<Delivery[]>,
  at: string,
) {
  if (
    !w.issuer.startsWith("fixture://") ||
    !w.events.length ||
    unique(w.events).length !== w.events.length ||
    utc(w.issued) > utc(at) ||
    utc(w.expires) <= at
  )
    throw Error("Witness unavailable");
  const archive = structuredClone(await read())
    .filter((x) => utc(x.sample.received) <= at)
    .sort((a, b) => a.sample.revision - b.sample.revision);
  const streams = new Map<string, Sample>(),
    log: {
      ref: string;
      provider: string;
      observed: string;
      grant: string;
      revision: number;
      published: string;
      ingested: string;
    }[] = [];
  for (const { sample: s, observed, grant } of archive) {
    if (
      !grant.trim() ||
      s.license !== "fixture-only" ||
      !s.external ||
      !s.provider.startsWith("fixture://") ||
      w.issuer === s.provider ||
      !w.authorized.includes(s.provider) ||
      s.sport !== w.sport ||
      s.canonical !== w.game ||
      utc(s.published) > utc(observed) ||
      observed > s.received
    )
      throw Error("Unauthorized or inconsistent delivery");
    const prior = streams.get(s.provider);
    if (
      s.revision !== (prior?.revision ?? 0) + 1 ||
      (prior &&
        (prior.external !== s.external ||
          prior.received > s.received ||
          prior.published > s.published))
    )
      throw Error("Revision discontinuity");
    const ref = await fingerprint({ s, observed, grant });
    log.push({
      ref,
      provider: s.provider,
      observed,
      grant,
      revision: s.revision,
      published: s.published,
      ingested: s.received,
    });
    streams.set(s.provider, { ...s, expected: w.events });
  }
  const current = [...streams.values()],
    report = await reconcile(current, at),
    status = report.games[0]?.status ?? "MISSING";
  const sources = current.map((s, i) => ({
    coverage: report.games[0].results[i],
    intervals: exposure(s),
    events: s.events.map((e) => ({
      ...e,
      status,
      ref: log.find(
        (x) => x.provider === s.provider && x.revision === s.revision,
      )!.ref,
      duplicate: s.events.filter((z) => z.id === e.id).length > 1,
    })),
  }));
  return {
    status,
    at,
    sources,
    log,
    digest: await fingerprint([w, log, at]),
    operational: false,
  };
}
type Panel = Parameters<typeof adjudicate>[0];
export async function blind(
  a: Panel,
  raters: [string, string],
  chair: string,
  nonce: string,
) {
  if (
    !nonce ||
    new Set([...raters, chair]).size !== 3 ||
    [...raters, chair].some((x) => !x.trim())
  )
    throw Error("Reviewer separation required");
  a = structuredClone(a);
  raters = [...raters];
  const definitions: Record<string, string> = {
    TI: "Plan adherence",
    PS: a.version.startsWith("NFL")
      ? "Clean pass or rush conversion"
      : "Shot made",
    FR: "Turnover",
    MG: "Positive scoring gap with matched geometry",
    CP: "Conceded while scoreless",
    CSP: "Turnover-free scoring edge",
  };
  const tasks = await Promise.all(
    raters.flatMap((author) =>
      a.segments.map(async (segment) => ({
        author,
        segment,
        token: await fingerprint([nonce, author, segment, a.id]),
      })),
    ),
  );
  return {
    assignment(author: string) {
      if (!raters.includes(author)) throw Error("Not assigned");
      return tasks
        .filter((x) => x.author === author)
        .map((x) => ({ token: x.token, definitions: { ...definitions } }));
    },
    resolve(
      votes: { author: string; token: string; key: string; value: boolean }[],
      decisions: Parameters<typeof adjudicate>[3],
    ) {
      const labels = votes.map((v) => {
        const task = tasks.find(
          (x) => x.token === v.token && x.author === v.author,
        );
        if (!task) throw Error("Unknown assignment");
        return { ...v, assessment: a.id, segment: task.segment };
      });
      if (
        unique(labels.map((l) => l.token + ":" + l.key)).length !== votes.length
      )
        throw Error("Duplicate label");
      return adjudicate(a, labels, chair, decisions).map((r) => ({
        ...r,
        reviewers: [...raters],
        definition: definitions[r.key],
        source: a.source,
        segments: a.segments,
        limitation: "Synthetic proxy; no external validation",
      }));
    },
  };
}
export async function sensitivity(
  s: Source,
  from: string,
  rival = "",
  unit = "",
) {
  const { c, ready } = await qualify(s),
    base = await restrict(c, "1970-01-01T00:00:00.000Z"),
    after = await restrict(c, from, rival, unit);
  return after.g.metrics.map((m, i) => {
    const prev = base.g.metrics[i].pooled,
      cur = m.pooled;
    const comparable =
      ready &&
      !!prev.gaps &&
      !!cur.gaps &&
      !!cur.support &&
      !cur.missing.length;
    const teams = [s.game.home.id, s.game.away.id];
    return {
      name: m.name,
      source: c.digest,
      policy: after.policy,
      rows: m.rows,
      counts: cur.counts,
      support: cur.support,
      dependency: after.g.dependency,
      result: !comparable
        ? "INSUFFICIENT_SUPPORT"
        : teams.includes(prev.advantage) &&
            teams.includes(cur.advantage) &&
            prev.advantage !== cur.advantage
          ? "REVERSED"
          : cur.advantage,
      baseline: ready ? prev.advantage : "WITHHELD",
    };
  });
}
// Reassign only intact, previously qualified source blocks. No estimated player effect.
export async function response(
  s: Source,
  seed: number,
  change?: { team: string; remove: string; replace: string },
) {
  const { c, ready } = await qualify(s),
    base = await trajectory(s, seed),
    sides = [s.game.home, s.game.away];
  const config = {
    version: "reply-v1",
    seed,
    change: change ?? null,
    source: c.digest,
    baseline: base.digest,
    assumption: "Trailing team supplies next paired period; alternate on ties",
  };
  if (
    change &&
    (!sides.some((t) => t.id === change.team) ||
      change.remove === change.replace ||
      !change.replace ||
      !change.remove)
  )
    throw Error("Invalid substitution");
  const blocks = sides.map((team, i) => {
    const pool = c.included.filter((x) => x.packet.team === team.id);
    if (change?.team === team.id) {
      if (
        !pool.some((x) =>
          x.packet.segments.some((y) => y.unit === change.remove),
        )
      )
        return undefined;
      const eligible = pool.filter((x) =>
        x.packet.segments.every((y) => y.unit === change.replace),
      );
      return eligible.length ? eligible[seed % eligible.length] : undefined;
    }
    return pool.find((x) => x.ref === base.steps[i]?.ref);
  });
  const steps = [],
    score = [0, 0];
  if (ready && blocks.every(Boolean))
    for (let i = 0; i < 4; i++) {
      const side = score[0] === score[1] ? i % 2 : Number(score[1] < score[0]),
        block = blocks[side]!,
        seg = block.packet.segments.find((y) => y.period === i + 1)!;
      score[side] += seg.points;
      score[1 - side] += seg.allowed;
      steps.push({
        side,
        offset: 4000 * i,
        ref: block.ref,
        id: seg.id,
        cluster: s.game.sport === "NFL" ? seg.drive : seg.possession,
        unit: seg.unit,
        action: seg.attack.kind,
        zone: seg.attack.zone,
        transition: seg.attack.transition,
        score: [...score],
      });
    }
  return {
    config,
    steps,
    status: steps.length ? "SYNTHETIC_COUNTERFACTUAL" : "INSUFFICIENT_SUPPORT",
    digest: await fingerprint([config, steps]),
  };
}
