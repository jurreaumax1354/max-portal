import { metrics, type geometry } from "./nfl-geometry.js";
import { matchGeometry, matchingPolicy } from "./nfl-matched.js";
import { algorithm, scenarios, type PanelReview } from "./nfl-scenarios.js";
import { dimensions } from "./sicm-research.js";
import {
  history,
  historyPolicy,
  type deletionSensitivity,
} from "./nfl-history.js";

export const comparisonVersion = "nfl-comparison-v1";
type Assessment = PanelReview & { implementation: string };
type Run = ReturnType<typeof scenarios>[number] & {
  algorithm: string;
  seed: number;
  trials: number;
  fingerprint: string;
  executedTrials: number;
  limitation: string;
  sources: {
    snapshotId: string;
    geometryId: string;
    assessments: { id: string }[];
  };
};
export type Frozen = {
  scope: "SYNTHETIC_RESEARCH";
  version: string;
  dossierId: string;
  matchingPolicy: string;
  teams: Assessment[];
  runs: Run[];
  comparisons: ReturnType<typeof matchGeometry>;
  interpretation: string;
  geometry: {
    scope: "SYNTHETIC_RESEARCH";
    game: string;
    cutoff: string;
    snapshotId: string;
    geometryId: string;
    geometryPolicy: string;
    policy: string;
    normalization: string;
    sides: ReturnType<typeof geometry>;
    limitation: string;
    excluded: number;
  };
  observed: {
    scheduleId: string;
    schedule: {
      homeTeamId: string;
      awayTeamId: string;
      neutral: boolean;
      gameDate: string;
    };
    included: {
      id: string;
      field: string;
      fingerprint: string;
      quality: string;
      reference: string;
      ingested: string;
    }[];
    excluded: { id: string; fingerprint: string; reason: string }[];
    rejected: { id: string; reason: string }[];
  };
  prediction: {
    decision: "abstain";
    forecast: null;
    modelEligible: false;
    dossierId: string;
    scenarioIds: string[];
  };
  accuracy: {
    gradeEligible: false;
    reason: string;
    dossierId: string;
    predictionVersionId: null;
  };
};
export type Entry = {
  dossier: Frozen;
  priorGames: {
    game: string;
    homeTeamId: string;
    awayTeamId: string;
    neutral: boolean;
    gameDate: string;
    receipt: string;
    observation: string;
  }[];
  sensitivity: ReturnType<typeof deletionSensitivity> | null;
};
// Browser-safe JSON ordering for WP014's string-keyed records. The received
// dossier and run hashes are checked against the Worker canonical digests.
function encode(value: unknown) {
  return JSON.stringify(value, (_, v) =>
    v && typeof v === "object" && !Array.isArray(v)
      ? Object.fromEntries(
          Object.keys(v)
            .sort()
            .map((k) => [k, v[k]]),
        )
      : v,
  );
}
export async function fingerprint(value: unknown) {
  const bytes = new TextEncoder().encode(encode(value));
  return Array.from(
    new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)),
    (b) => b.toString(16).padStart(2, "0"),
  ).join("");
}
function versions(d: Frozen) {
  return {
    dossier: d.version,
    selection: d.geometry.policy,
    normalization: d.geometry.normalization,
    geometry: d.geometry.geometryPolicy,
    matching: d.matchingPolicy,
    assessments: d.teams.map((t) => [t.version, t.specHash, t.implementation]),
    algorithms: d.runs.map((r) => r.algorithm),
  };
}
export function incompatible(a: Frozen, b: Frozen) {
  const x = versions(a),
    y = versions(b);
  return (Object.keys(x) as (keyof typeof x)[]).filter(
    (k) => encode(x[k]) !== encode(y[k]),
  );
}
export async function replay(d: Frozen) {
  const { dossierId, prediction, accuracy, ...body } = d;
  const { snapshotId, geometryId, cutoff } = d.geometry;
  const schedule = d.observed.schedule;
  if (
    d.scope !== "SYNTHETIC_RESEARCH" ||
    d.geometry.scope !== d.scope ||
    prediction.decision !== "abstain" ||
    prediction.modelEligible !== false ||
    prediction.forecast !== null ||
    accuracy.gradeEligible !== false ||
    accuracy.predictionVersionId !== null ||
    accuracy.dossierId !== dossierId ||
    prediction.dossierId !== dossierId ||
    d.teams.length !== 2 ||
    schedule.homeTeamId !== d.teams[0].team ||
    schedule.awayTeamId !== d.teams[1].team ||
    d.observed.included.some((x) => x.ingested > cutoff) ||
    (await fingerprint(body)) !== dossierId
  )
    throw Error("Invalid frozen dossier or abstention");
  if (
    encode(prediction.scenarioIds) !== encode(d.runs.map((r) => r.fingerprint))
  )
    throw Error("Broken scenario links");
  const current =
    d.version === "nfl-dossier-v1" &&
    d.matchingPolicy === matchingPolicy &&
    d.runs.every((r) => r.algorithm === algorithm);
  if (
    current &&
    encode(matchGeometry(d.geometry.sides)) !== encode(d.comparisons)
  )
    throw Error("Geometry mismatch");
  const config = d.runs[0];
  const generated = current
    ? scenarios(d.comparisons, d.teams, config.seed, config.trials)
    : null;
  if (generated && generated.length !== d.runs.length)
    throw Error("Scenario count mismatch");
  return Promise.all(
    d.runs.map(async (run, i) => {
      const { fingerprint: output, ...signed } = run;
      const {
        sources,
        algorithm: version,
        seed,
        trials,
        name,
        assumption,
        outputs,
        reason,
      } = run;
      if (
        (await fingerprint(signed)) !== output ||
        sources.snapshotId !== snapshotId ||
        sources.geometryId !== geometryId ||
        encode(sources.assessments.map((a) => a.id)) !==
          encode(d.teams.map((t) => t.id))
      )
        throw Error("Scenario provenance mismatch");
      if (
        generated &&
        (seed !== config.seed ||
          trials !== config.trials ||
          encode(generated[i]) !==
            encode({ name, assumption, outputs, reason }) ||
          run.executedTrials !== (outputs.length ? trials : 0))
      )
        throw Error("Scenario replay mismatch");
      return {
        name,
        input: await fingerprint({
          sources,
          version,
          seed,
          trials,
          name,
          assumption,
        }),
        output,
        status: !generated
          ? "UNAVAILABLE"
          : !outputs.length
            ? "WITHHELD"
            : "VERIFIED",
      };
    }),
  );
}
export function differences(a: Frozen, b: Frozen) {
  const describe = (c: Frozen["comparisons"][number]) =>
    `${c.change} (${c.beneficiary ?? "no alignment"}; ${c.matched?.values.map((v) => (100 * v).toFixed(1) + "%").join("/") ?? "unavailable"}; weight ${c.support})`;
  const issues = incompatible(a, b);
  const out: { kind: string; description: string; references: string[] }[] = [];
  const add = (
    kind: string,
    description: string,
    references = [a.dossierId, b.dossierId],
  ) => out.push({ kind, description, references });
  if (issues.length) add("Incompatible versions", issues.join(", "));
  if (a.geometry.cutoff !== b.geometry.cutoff)
    add("Historical cutoff", `${a.geometry.cutoff} → ${b.geometry.cutoff}`);
  const ids = (d: Frozen) => d.observed.included.map((x) => x.id);
  const left = ids(a),
    right = ids(b);
  add(
    "Observed evidence",
    `${left.filter((id) => !right.includes(id)).length} only on left · ${right.filter((id) => !left.includes(id)).length} only on right · exclusions ${a.geometry.excluded} → ${b.geometry.excluded}`,
    [a.geometry.snapshotId, b.geometry.snapshotId],
  );
  a.teams.forEach((t, i) => {
    const u = b.teams[i];
    const refs = [t.id, u.id];
    const role = i ? "Away" : "Home";
    if (t.team !== u.team)
      add("Team identity", `${role}: ${t.team} → ${u.team}`, refs);
    for (const k of dimensions) {
      const x = t.results[k],
        y = u.results[k];
      if (x.score === null || y.score === null)
        add(
          "Missing evidence",
          `${role} ${k}: ${x.score ?? x.status} → ${y.score ?? y.status}`,
          refs,
        );
      else if (x.score !== y.score)
        add(
          issues.length ? "Scores not comparable" : "Measured score",
          `${role} ${k}: ${x.score} → ${y.score}`,
          refs,
        );
    }
  });
  for (const x of a.comparisons) {
    const y = b.comparisons.find((c) => c.metric === x.metric)!;
    const refs = [a.geometry.geometryId, b.geometry.geometryId];
    if (x.reason || y.reason)
      add(
        "Missing evidence",
        `${x.metric}: ${x.reason ?? "supported"} → ${y.reason ?? "supported"}`,
        refs,
      );
    else if (
      encode(x.matched) !== encode(y.matched) ||
      x.beneficiary !== y.beneficiary ||
      x.support !== y.support ||
      x.change !== y.change
    )
      add(
        issues.length ? "Geometry not comparable" : "Research interpretation",
        `${x.metric}: ${describe(x)} → ${describe(y)}`,
        refs,
      );
  }
  for (const x of a.runs) {
    const y = b.runs.find((r) => r.name === x.name);
    if (!y) {
      add("Scenario unavailable", x.name);
      continue;
    }
    const refs = [x.fingerprint, y.fingerprint];
    if (x.algorithm !== y.algorithm)
      add(
        "Simulation algorithm",
        `${x.name}: ${x.algorithm} → ${y.algorithm}`,
        refs,
      );
    if (x.assumption !== y.assumption)
      add(
        "Scenario assumption",
        `${x.name}: ${x.assumption} → ${y.assumption}`,
        refs,
      );
    if (x.seed !== y.seed || x.trials !== y.trials)
      add(
        "Simulation configuration",
        `${x.name}: ${x.seed}/${x.trials} → ${y.seed}/${y.trials}`,
        refs,
      );
    if (x.reason || y.reason)
      add(
        "Scenario withheld",
        `${x.name}: ${x.reason ?? "available"} → ${y.reason ?? "available"}`,
        refs,
      );
    else
      for (const l of x.outputs) {
        const r = y.outputs.find((v) => v.metric === l.metric);
        if (!r || encode(l) !== encode(r))
          add(
            !r
              ? "Missing evidence"
              : issues.length
                ? "Scenario not comparable"
                : "Scenario events",
            `${x.name} / ${l.metric}: ${l.events.join("/")} → ${r?.events.join("/") ?? "unavailable"}`,
            refs,
          );
      }
  }
  return out;
}
export function crossGame(ds: Frozen[]) {
  if (
    ds.length < 2 ||
    new Set(ds.map((d) => d.geometry.game)).size !== ds.length
  )
    return { reason: "Requires distinct canonical games", findings: [] };
  if (ds.some((d) => incompatible(ds[0], d).length))
    return { reason: "Incompatible versions", findings: [] };
  const common = ds[0].teams.filter((t) =>
    ds.every((d) => d.teams.some((x) => x.team === t.team)),
  );
  if (!common.length) return { reason: "No common team", findings: [] };
  const focal = common[0].team;
  const packets = ds.map((d) =>
    d.observed.included
      .filter((x) => x.field.startsWith("nfl-plays:"))
      .map((x) => x.field.slice(10)),
  );
  if (new Set(packets.flat()).size !== packets.flat().length)
    return { reason: "Shared prior game; pooling withheld", findings: [] };
  const findings = metrics.map((metric) =>
    history(
      ds.map((d, i) => {
        const reverse = d.teams[1].team === focal;
        const c = d.comparisons.find((x) => x.metric === metric)!;
        const orient = (v: number[]) =>
          reverse ? [v[2], v[3], v[0], v[1]] : v;
        return {
          game: d.geometry.game,
          cutoff: d.geometry.cutoff,
          dossierId: d.dossierId,
          opponent: d.teams[reverse ? 0 : 1].team,
          focal,
          metric,
          reason: c.reason,
          packets: packets[i],
          strata: c.strata.map((s) => ({
            ...s,
            events: orient(s.events),
            exposures: orient(s.exposures),
          })),
        };
      }),
    ),
  );
  return { reason: null, findings };
}
export async function compare(entries: Entry[]) {
  if (entries.length < 2 || entries.length > 6)
    throw RangeError("Select 2–6 dossiers");
  entries = structuredClone(entries);
  const ds = entries.map((x) => x.dossier);
  for (const { dossier, priorGames, sensitivity } of entries) {
    const packets = dossier.observed.included.filter(
      (x) =>
        x.field.startsWith("nfl-plays:") &&
        !dossier.observed.rejected.some((y) => x.id === y.id),
    );
    if (
      priorGames.length !== packets.length ||
      packets.some(
        (x) =>
          !priorGames.some(
            (g) =>
              g.observation === x.id &&
              x.field === "nfl-plays:" + g.game &&
              g.gameDate < dossier.geometry.cutoff,
          ),
      )
    )
      throw Error("Historical game reference mismatch");
    if (
      sensitivity &&
      encode(sensitivity.before) !==
        encode(dossier.comparisons.find((c) => c.metric === "pressure"))
    )
      throw Error("Sensitivity source mismatch");
  }
  if (new Set(ds.map((d) => d.dossierId)).size !== ds.length)
    throw Error("Duplicate dossier");
  const checks = await Promise.all(ds.map(replay));
  const games = [...new Set(ds.map((d) => d.geometry.game))];
  const ledger = games.map((game) => {
    const indexes = ds.flatMap((d, i) => (d.geometry.game === game ? [i] : []));
    const group = indexes.map((i) => ds[i]);
    const identity = (d: Frozen) =>
      encode([d.teams.map((t) => t.team), d.observed.schedule.neutral]);
    if (group.some((d) => identity(d) !== identity(group[0])))
      throw Error("Conflicting canonical identity");
    const unsupported = group.some((d) =>
      d.comparisons.some((c) => !c.matched),
    );
    return {
      game,
      dossiers: group.map((d) => d.dossierId),
      complete:
        !unsupported &&
        group.every(
          (d) =>
            d.teams.every((t) => t.ci !== null) &&
            !d.observed.rejected.length &&
            !d.observed.excluded.some((x) => x.reason === "conflicting"),
        ),
      unsupported,
      abstained: group.some((d) => d.prediction.decision === "abstain"),
      incompatible: group.some((d) =>
        ds.some((other) => incompatible(d, other).length > 0),
      ),
      replayed: indexes.every(
        (i) =>
          checks[i].some((x) => x.status === "VERIFIED") &&
          checks[i].every((x) => x.status !== "UNAVAILABLE"),
      ),
      accuracyEligible: group.every(
        (d) => d.accuracy.gradeEligible && d.prediction.decision !== "abstain",
      ),
    };
  });
  const complete = ledger.filter((x) => x.complete).length;
  const coverage = {
    games: ledger.length,
    complete,
    partial: ledger.length - complete,
    abstained: ledger.filter((x) => x.abstained).length,
    incompatible: ledger.filter((x) => x.incompatible).length,
    unsupported: ledger.filter((x) => x.unsupported).length,
    replayed: ledger.filter((x) => x.replayed).length,
    accuracyEligible: ledger.filter((x) => x.accuracyEligible).length,
  };
  const cohort = crossGame(ds);
  const masked =
    cohort.findings.length && entries.every((e) => e.sensitivity)
      ? (crossGame(
          entries.map(({ dossier: d, sensitivity: s }) => ({
            ...d,
            comparisons: d.comparisons.map((c) =>
              c.metric === "pressure" ? s!.after : c,
            ),
          })),
        ).findings.find((f) => f.metric === "pressure") ?? null)
      : null;
  const report = {
    version: comparisonVersion,
    scope:
      "Synthetic research • references and derived results only; no raw provider data",
    historyPolicy,
    entries,
    checks,
    ledger,
    coverage,
    history: cohort,
    maskedPressure: masked,
    differences: ds.slice(1).map((d) => differences(ds[0], d)),
  };
  return { ...report, fingerprint: await fingerprint(report) };
}
export type Comparison = Awaited<ReturnType<typeof compare>>;
export async function reconstruct(saved: Comparison) {
  const { fingerprint: expected, ...body } = saved;
  if (
    saved.version !== comparisonVersion ||
    (await fingerprint(body)) !== expected
  )
    throw Error("Comparison integrity mismatch");
  const fresh = await compare(saved.entries);
  if (fresh.fingerprint !== expected)
    throw Error("Comparison reconstruction mismatch");
  return fresh;
}
