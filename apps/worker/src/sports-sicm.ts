import {
  dimensions,
  implementation,
  isPanel,
  matches,
  researchCI,
  specification,
  type Dimension,
  type Measurement,
  type ResearchVersion,
  type Panel,
} from "../../../services/sports-data/sicm-research.js";
import { sha256 } from "./access.js";
import { canonical } from "./sports-pregame.js";
import { measureJson } from "./sports-bytes.js";
import { readMatchup, matchupInputs } from "./sports-matchup.js";

type Snapshot = Awaited<ReturnType<typeof readMatchup>>;
type Fact = Snapshot["included"][number];
type Request = {
  scope: "SYNTHETIC_RESEARCH";
  snapshotId: string;
  team: string;
  version: ResearchVersion;
};
type Result = Measurement & {
  dimension: Dimension;
  category: string;
  version: string;
  signal: string;
  explanation: string;
  limitations: string;
  missing: string[];
  conflicts: string[];
  matched: string[];
  required: string[];
  rejected: { id: string; reason: string }[];
};

// WP011 omits excluded values. Recover only the field identity of recorded
// conflicts, with no lookup of newer observations or mutable roster data.
async function conflicts(db: D1Database, snapshot: Snapshot) {
  const records = [];
  for (const item of snapshot.excluded) {
    if (item.reason !== "conflicting") continue;
    const body = await db
      .prepare(
        "SELECT body FROM sports_matchup_observations WHERE id=? AND game=?",
      )
      .bind(item.id, snapshot.game)
      .first<string>("body");
    if (!body || (await sha256(body)) !== item.id)
      throw Error("Missing or corrupt conflict reference");
    const { source } = JSON.parse(body) as Fact;
    records.push({
      id: item.id,
      team: source.team,
      category: source.category,
      field: source.field,
      player: source.player,
    });
  }
  return records;
}
function panel(fact: Fact, contexts: readonly string[]) {
  const s = fact.source,
    v = s.value as { priorGame: string; ended: string; quarters: Panel };
  if (
    !v ||
    typeof v.priorGame !== "string" ||
    !v.priorGame.trim() ||
    v.priorGame === s.game ||
    !s.published ||
    typeof v.ended !== "string" ||
    !Number.isFinite(Date.parse(v.ended)) ||
    new Date(v.ended).toISOString() !== v.ended ||
    v.ended > s.published ||
    !isPanel(v.quarters, contexts)
  )
    return null;
  return v;
}
async function derive(db: D1Database, request: Request) {
  if (
    request.scope !== "SYNTHETIC_RESEARCH" ||
    Object.keys(request).sort().join(",") !== "scope,snapshotId,team,version"
  )
    throw Error("Research only: no operational approval or score overrides");
  const { snapshotId, team, version } = request;
  const spec = specification(version),
    snapshot = await readMatchup(db, snapshotId);
  const { homeTeamId, awayTeamId, leagueId } = snapshot.schedule;
  if (
    leagueId !== spec.league ||
    !snapshot.schedule.reference.startsWith("fixture://") ||
    ![homeTeamId, awayTeamId].includes(team)
  )
    throw Error("Expected synthetic NFL participant");
  const opponent = team === homeTeamId ? awayTeamId : homeTeamId;
  const disputed = await conflicts(db, snapshot);
  const results = {} as Record<Dimension, Result>;
  const links: Partial<Record<Dimension, string[]>> = {};
  for (const dimension of dimensions) {
    const rule = spec.rules[dimension];
    const inputs = [
      [team, rule.left],
      [rule.opponent ? opponent : team, rule.right],
    ] as const;
    const result: Result = {
      dimension,
      category: rule.category,
      signal: rule.signal,
      version: implementation,
      status: "UNAVAILABLE",
      score: null,
      limitations: rule.limitation,
      required: inputs.map(([t, f]) => `${t}:${f}`),
      missing: [],
      conflicts: [],
      rejected: [],
      evidence: [],
      matched: [],
      explanation: "",
    };
    const panels: Panel[] = [];
    const games = new Map<string, string>();
    for (const [subject, field] of inputs) {
      const relevant = (
        s: Pick<Fact["source"], "team" | "category" | "field" | "player">,
      ) =>
        s.team === subject &&
        s.category === rule.category &&
        s.field === field &&
        s.player === null;
      result.conflicts.push(...disputed.filter(relevant).map((x) => x.id));
      let selected: Panel | undefined;

      for (const fact of snapshot.included.filter((x) => relevant(x.source))) {
        const s = fact.source,
          value = panel(fact, spec.contexts);
        if (
          !value ||
          !s.reference.startsWith("fixture://") ||
          !spec.quality.some((q) => q === s.quality)
        ) {
          result.rejected.push({
            id: fact.id,
            reason: !value
              ? "Invalid historical quarter panel"
              : "Unsupported source or quality",
          });
          continue;
        }
        const context = canonical([value.priorGame, value.ended]);
        if (games.has(subject) && games.get(subject) !== context)
          result.conflicts.push(...result.evidence, fact.id);
        games.set(subject, context);
        selected = value.quarters;
        result.evidence.push(fact.id);
      }
      if (!selected) result.missing.push(`${subject}:${field}`);
      else panels.push(selected);
    }
    if (snapshot.missing.length)
      result.missing.push(
        ...snapshot.missing.map((t) => `${t}:confirmed identity`),
      );
    if (result.conflicts.length) {
      result.status = "CONFLICTING_EVIDENCE";
      result.explanation =
        "Resolve conflicting source records before measuring.";
    } else if (result.missing.length) {
      result.status =
        result.evidence.length || result.rejected.length
          ? "INSUFFICIENT_EVIDENCE"
          : "UNAVAILABLE";
      result.explanation =
        "Supply the missing eligible fields and both confirmed team identities.";
    } else {
      result.matched = spec.contexts.filter((q) =>
        matches(rule.relation, panels[0][q], panels[1][q]),
      );
      result.status = "MEASURED";
      result.score = 1 + result.matched.length;
      result.explanation = `${rule.name}: ${rule.signal} Matched ${result.matched.length}/4 quarters; 1 + ${result.matched.length} = ${result.score}.`;
    }
    results[dimension] = result;
    links[dimension] = result.evidence;
  }
  const inputs = matchupInputs(snapshot, links);
  const ci = researchCI(results);
  const specBody = canonical(spec),
    specHash = await sha256(specBody);
  const record = {
    scope: request.scope,
    snapshotId,
    snapshotFingerprint: snapshot.id,
    game: snapshot.game,
    team,
    opponent,
    leagueId,
    sport: "american-football",
    cutoff: snapshot.cutoff,
    policy: snapshot.policy,
    version,
    specHash,
    state: spec.state,
    implementation,
    results,
    excluded: snapshot.excluded,
    ci,
    status: ci === null ? "PARTIAL" : "COMPLETE_RESEARCH",
    decision: inputs.prediction.decision,
  };
  measureJson("snapshot", record);
  const body = canonical(record),
    id = await sha256(body);
  return { id, record, body, specBody, specHash };
}

// The timestamp belongs to the first persistence receipt, outside the reproducible measurement.
export async function assessSicm(db: D1Database, request: Request) {
  const { id, record, body, specBody, specHash } = await derive(db, request);
  await db.batch([
    db
      .prepare(
        "INSERT INTO sports_sicm_specs(version,fingerprint,body) SELECT ?1,?2,?3 WHERE NOT EXISTS(SELECT 1 FROM sports_sicm_specs WHERE version=?1)",
      )
      .bind(record.version, specHash, specBody),
    db
      .prepare(
        `INSERT INTO sports_sicm_assessments(id,snapshot,team,version,body) SELECT ?1,?2,?3,?4,?5 WHERE EXISTS(SELECT 1 FROM sports_sicm_specs WHERE version=?4 AND fingerprint=?6 AND body=?7) AND NOT EXISTS(SELECT 1 FROM sports_sicm_assessments WHERE id=?1)`,
      )
      .bind(
        id,
        record.snapshotId,
        record.team,
        record.version,
        body,
        specHash,
        specBody,
      ),
  ]);
  return readSicm(db, id);
}
export async function readSicm(db: D1Database, id: string) {
  const row = await db
    .prepare(
      `SELECT a.*,s.body AS spec,s.fingerprint FROM sports_sicm_assessments a JOIN sports_sicm_specs s ON s.version=a.version WHERE a.id=?`,
    )
    .bind(id)
    .first<{
      snapshot: string;
      team: string;
      version: ResearchVersion;
      created_at: string;
      body: string;
      spec: string;
      fingerprint: string;
    }>();
  if (!row) throw Error("Missing assessment or incompatible specification");
  const calculated = await derive(db, {
    scope: "SYNTHETIC_RESEARCH",
    snapshotId: row.snapshot,
    team: row.team,
    version: row.version,
  });
  if (
    calculated.id !== id ||
    calculated.body !== row.body ||
    calculated.specBody !== row.spec ||
    calculated.specHash !== row.fingerprint
  )
    throw Error("SICM verification failed");
  return {
    id,
    fingerprint: id,
    createdAt: row.created_at,
    ...calculated.record,
  };
}
export async function sicmViews(db: D1Database, id: string) {
  const a = await readSicm(db, id);
  const ref = {
    assessmentId: id,
    snapshotId: a.snapshotId,
    team: a.team,
    game: a.game,
    cutoff: a.cutoff,
    version: a.version,
    scope: a.scope,
  };
  return {
    simulation: ref,
    prediction: { ...ref, decision: a.decision },
    gameCenter: {
      ...ref,
      status: a.status,
      ci: a.ci,
      dimensions: a.results,
      excluded: a.excluded,
      improve:
        "Verify source context and corroborate against additional comparable games; research only.",
    },
  };
}
