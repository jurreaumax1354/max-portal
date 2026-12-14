import {
  compare,
  crossGame,
  fingerprint,
  incompatible,
  replay,
  type Entry,
  type Frozen,
} from "./nfl-comparison.js";
import {
  qualify,
  qualificationPolicy,
  impact,
  type Frame,
} from "./nfl-qualification.js";
import { dimensions } from "./sicm-research.js";
import { metrics, type Sample } from "./nfl-geometry.js";
export type Snapshot = {
  entry: Entry;
  receipts: string[];
  catalogs: { game: string; source: Frozen["observed"]["schedule"] }[];
  report: {
    samples: Sample[];
    sources: {
      id: string;
      priorGame: string;
      published: string | null;
      observed: string | null;
      ingested: string;
      reference: string;
      fingerprint: string;
      eventReceipt: string;
    }[];
  };
};
const version = "nfl-team-timeline-v1";
const encode = JSON.stringify;
export const dossier = (s: Snapshot) => s.entry.dossier;
export function catalog(all: Snapshot[], team: string) {
  const groups = new Map<string, Snapshot[]>();
  for (const s of all) {
    const d = dossier(s),
      game = d.geometry.game,
      group = groups.get(game) ?? [];
    if (
      group.some(
        (x) =>
          encode(dossier(x).observed.schedule) !== encode(d.observed.schedule),
      )
    )
      throw Error("Conflicting canonical game");
    if (d.teams.some((t) => t.team === team)) groups.set(game, [...group, s]);
  }
  return [...groups.values()].sort((a, b) =>
    dossier(a[0]).observed.schedule.gameDate.localeCompare(
      dossier(b[0]).observed.schedule.gameDate,
    ),
  );
}
export function panel(d: Frozen, team: string) {
  const side = d.teams.findIndex((t) => t.team === team);
  if (side < 0) throw Error("Unknown team");
  return {
    assessment: d.teams[side],
    role: side ? "Away" : "Home",
    opponent: d.teams[1 - side].team,
    side,
  };
}
export function structure(d: Frozen, team: string) {
  const { side } = panel(d, team);
  const orient = (v?: number[]) =>
    !v ? null : side ? [v[2], v[3], v[0], v[1]] : v;
  return d.comparisons.map((c) => ({
    metric: c.metric,
    raw: orient(c.raw?.values),
    matched: orient(c.matched?.values),
    support: c.support,
    change: c.change,
    beneficiary: c.beneficiary,
    reason: c.reason,
    denominators: orient(
      [0, 1, 2, 3].map((i) =>
        c.strata.reduce((sum, s) => sum + s.exposures[i], 0),
      ),
    ),
  }));
}
async function frame(s: Snapshot, team: string): Promise<Frame> {
  const d = dossier(s),
    { side, opponent } = panel(d, team),
    { game, cutoff, sides } = d.geometry;
  if ((await fingerprint(s.report)) !== d.geometry.geometryId)
    throw Error("Geometry evidence mismatch");
  if (
    s.catalogs.length !== s.entry.priorGames.length ||
    s.report.sources.length !== s.catalogs.length
  )
    throw Error("Prior receipt count mismatch");
  for (const [i, prior] of s.entry.priorGames.entries()) {
    const receipt = s.catalogs[i];
    if (
      (await fingerprint(receipt)) !== prior.receipt ||
      receipt.game !== prior.game ||
      receipt.source.gameDate !== prior.gameDate ||
      receipt.source.neutral !== prior.neutral ||
      receipt.source.homeTeamId !== prior.homeTeamId ||
      receipt.source.awayTeamId !== prior.awayTeamId
    )
      throw Error("Prior receipt mismatch");
  }
  const profiles = [
    sides[side].defense,
    sides[side].protection,
    sides[1 - side].defense,
    sides[1 - side].protection,
  ];
  const links = s.report.samples.map(
    ({ gameId, play, hash, reference, observation }) => {
      const source = s.report.sources.find(
        (x) => x.id === observation && x.priorGame === gameId,
      );
      const prior = s.entry.priorGames.find(
        (x) =>
          x.game === gameId &&
          x.observation === observation &&
          x.receipt === source?.eventReceipt,
      );
      if (
        !prior ||
        !source ||
        ![prior.homeTeamId, prior.awayTeamId].every(
          (t) => t === play.offense || t === play.defense,
        )
      )
        throw Error("Prior evidence mismatch");
      const unit = profiles.findIndex((p) => p.team === play[p.unit]);
      if (unit < 0) throw Error("Unknown profile");
      const p = profiles[unit],
        rate = p.rates.pressure;
      return {
        game: gameId,
        date: prior.gameDate,
        team: p.team,
        rival: p.team === play.offense ? play.defense : play.offense,
        observation,
        source: source.reference,
        digest: source.fingerprint,
        published: source.published ?? "",
        observed: source.observed ?? "",
        ingested: source.ingested,
        play: play.id,
        hash,
        drive: null,
        possession: play.possession,
        unit,
        pressure: rate.eligible.includes(reference)
          ? rate.events.includes(reference)
          : null,
        reason: rate.excluded.find((x) => x.ref === reference)?.reason ?? null,
        measures: metrics.filter((m) =>
          p.rates[m].eligible.includes(reference),
        ),
      };
    },
  );
  return {
    id: d.dossierId,
    focus: team,
    target: game,
    opponent,
    cutoff,
    start: [cutoff, ...links.map((x) => x.date)].sort()[0],
    version: encode([
      d.geometry.policy,
      d.geometry.normalization,
      d.geometry.geometryPolicy,
      d.matchingPolicy,
      d.teams.map((t) => [t.version, t.implementation, t.specHash]),
    ]),
    links,
  };
}
export function changes(a: Frozen, b: Frozen, team: string) {
  const fields = (d: Frozen) => {
    const p = panel(d, team),
      s = structure(d, team);
    return {
      "Eligible observations": d.observed.included.map((x) => x.id),
      "Excluded or missing": [
        d.observed.excluded,
        d.observed.rejected,
        dimensions.map((k) => p.assessment.results[k].missing),
      ],
      Opponent: p.opponent,
      "Opportunity denominators": s.map((x) => x.denominators),
      "Common support": s.map((x) => x.support),
      "SICM assessment": [
        p.assessment.id,
        dimensions.map((k) => p.assessment.results[k].score),
      ],
      "Structural measurements": s.map((x) => [x.raw, x.matched]),
      "Scenario assumptions": d.runs.map((r) => [
        r.name,
        r.assumption,
        r.seed,
        r.trials,
      ]),
      "Scenario inputs": d.runs.map((r) => [
        r.name,
        r.outputs.map((o) => o.rates),
      ]),
      "Policy versions": [
        d.geometry.policy,
        d.geometry.geometryPolicy,
        d.matchingPolicy,
        p.assessment.version,
        p.assessment.specHash,
        p.assessment.implementation,
        d.runs.map((r) => r.algorithm),
      ],
      "Scenario results": d.runs.map((r) => r.outputs.map((o) => o.events)),
    };
  };
  const left = fields(a),
    right = fields(b),
    issues = incompatible(a, b);
  const delta = (Object.keys(left) as (keyof typeof left)[]).flatMap((k) =>
    encode(left[k]) !== encode(right[k])
      ? [{ label: String(k), before: encode(left[k]), after: encode(right[k]) }]
      : [],
  );
  const ids = (d: Frozen) => d.observed.included.map((x) => x.id);
  return {
    sources: [a.dossierId, b.dossierId],
    issues,
    entered: ids(b).filter((id) => !ids(a).includes(id)),
    left: ids(a).filter((id) => !ids(b).includes(id)),
    delta,
    attribution: issues.length
      ? "Incompatible versions: " + issues.join(", ")
      : delta.length
        ? "Traceable field changes only"
        : "UNATTRIBUTED_CHANGE",
  };
}
export type Selection = {
  team: string;
  ids: string[];
  scenario: string;
  compareId: string;
  anchorId?: string;
};
export async function timeline(all: Snapshot[], selection: Selection) {
  const { team, ids, scenario, compareId } = selection;
  const lookup = (id: string) => {
    const hits = all.filter((x) => dossier(x).dossierId === id);
    if (hits.length !== 1) throw Error("Unavailable or ambiguous dossier");
    panel(dossier(hits[0]), team);
    return hits[0];
  };
  const selected = ids.map(lookup),
    groups = catalog(selected, team);
  if (!ids.length || groups.length !== ids.length)
    throw Error("Select one snapshot per game");
  const rows = groups.map((g) => g[0]),
    ds = rows.map(dossier),
    other = lookup(compareId),
    b = dossier(other);
  const anchor = selection.anchorId
    ? dossier(lookup(selection.anchorId))
    : (ds.find((d) => d.geometry.game === b.geometry.game) ?? ds[0]);
  if (!ids.includes(anchor.dossierId)) throw Error("Unavailable anchor");
  if (!ds.every((d) => d.runs.some((r) => r.name === scenario)))
    throw Error("Unavailable scenario");
  const checks = await Promise.all(ds.map(replay));
  await replay(b);
  await frame(other, team);
  const frames = await Promise.all(rows.map((x) => frame(x, team)));
  const report = ds.length > 1 ? await compare(rows.map((x) => x.entry)) : null;
  const one = ds[0],
    unsupported = one.comparisons.some((c) => !c.matched),
    complete =
      !unsupported &&
      one.teams.every((t) => t.ci !== null) &&
      !one.observed.rejected.length &&
      !one.observed.excluded.some((x) => x.reason === "conflicting");
  const base = report?.coverage ?? {
    games: 1,
    complete: +complete,
    partial: +!complete,
    unsupported: +unsupported,
    incompatible: 0,
    abstained: 1,
    accuracyEligible: 0,
    replayed: +(
      checks[0].some((c) => c.status === "VERIFIED") &&
      !checks[0].some((c) => c.status === "UNAVAILABLE")
    ),
  };
  async function window(fs: Frame[]) {
    const from = fs.map((x) => x.start).sort()[0],
      asOf = fs
        .map((x) => x.cutoff)
        .sort()
        .at(-1)!;
    const q = await qualify(fs, from, asOf);
    const history = crossGame(
      ds.filter((d) => fs.some((f) => f.id === d.dossierId)),
    );
    const pressure = history.findings.find(
      (x) => x.metric === "pressure" && x.focal === team,
    );
    return { q, history, pressure };
  }
  const full = await window(frames),
    recent = await window(frames.slice(-2));
  const perGame = await Promise.all(
    frames.map((f) => qualify([f], f.start, f.cutoff)),
  );
  const windowChange = {
    leaving: full.q.included
      .filter((x) => !recent.q.included.some((y) => x.ref === y.ref))
      .map((x) => x.ref),
    entering: recent.q.included
      .filter((x) => !full.q.included.some((y) => x.ref === y.ref))
      .map((x) => x.ref),
    shared: recent.q.counts.games.filter((g) =>
      full.q.counts.games.includes(g),
    ),
  };
  const warnings = perGame.map((q, i) => [
    ...new Set([
      ...q.warnings,
      ...Object.entries(full.q.relationships)
        .filter(([, v]) =>
          v.some((item) => {
            const id = frames[i].id;
            if (Array.isArray(item)) return item.includes(id);
            if ("ids" in item) return item.ids.includes(id);
            const refs = "refs" in item ? item.refs : [item.ref];
            return refs.some((ref) => JSON.parse(ref)[0] === id);
          }),
        )
        .map(([k]) => k),
    ]),
  ]);
  const coverage = {
    ...base,
    dependencyWarnings: warnings.filter((w) => w.length).length,
  };
  const effects = (
    ["adjusted", "drive", "possession", "opponent", "recent"] as const
  ).map((method) => {
    const x = method === "recent" ? recent.q.adjusted : full.q[method];
    return {
      method,
      defense: impact(full.q.raw?.defense ?? null, x?.defense ?? null),
      protection: impact(full.q.raw?.protection ?? null, x?.protection ?? null),
    };
  });
  const refs = [...rows, other].map((s) => {
    const d = dossier(s);
    return {
      id: d.dossierId,
      game: d.geometry.game,
      cutoff: d.geometry.cutoff,
      snapshot: d.geometry.snapshotId,
      geometry: d.geometry.geometryId,
      policy: d.matchingPolicy,
      evidencePolicy: d.geometry.policy,
      normalization: d.geometry.normalization,
      measurement: d.geometry.geometryPolicy,
      assessments: d.teams.map((t) => [
        t.id,
        t.version,
        t.specHash,
        t.implementation,
      ]),
      runs: d.runs.map((r) => [r.name, r.algorithm, r.fingerprint]),
    };
  });
  const body = {
    version,
    selection,
    refs,
    coverage,
    policy: qualificationPolicy,
    qualification: [
      full.q.fingerprint,
      recent.q.fingerprint,
      ...perGame.map((x) => x.fingerprint),
    ],
  };
  const saved = { ...body, digest: await fingerprint(body) };
  return {
    windowChange,
    saved,
    rows,
    checks,
    full,
    recent,
    perGame,
    warnings,
    coverage,
    effects,
    masked: report?.maskedPressure,
    change: changes(anchor, b, team),
    anchor,
    b,
  };
}
export type Timeline = Awaited<ReturnType<typeof timeline>>;
export async function reopen(all: Snapshot[], saved: Timeline["saved"]) {
  const { digest, ...body } = saved;
  if (saved.version !== version || (await fingerprint(body)) !== digest)
    throw Error("Incompatible or damaged selection");
  const current = await timeline(all, saved.selection);
  if (current.saved.digest !== digest)
    throw Error("Selection evidence or policy changed");
  return current;
}
