import { SimulationEngine } from "../../max-core/simulation/engine.js";
import { fingerprint } from "./nfl-comparison.js";
import { periodBootstrap } from "./studio/period-bootstrap.js";

export const model = "nfl-matchup-quarter-bootstrap-v1";
export const trials = 10_000;
export const pregameSchema = "nfl-asof-quarters-v1";
const minGames = 3;
type Scope = "SYNTHETIC" | "LICENSED_RESEARCH";

interface Receipt {
  source: string;
  revision: string;
  published: string;
  received: string;
  expires: string;
}

export interface PregameSchedule extends Receipt {
  game: string;
  home: string;
  away: string;
  kickoff: string;
}

export interface QuarterEvidence extends Receipt {
  event: string;
  team: string;
  opponent: string;
  ended: string;
  scored: number[];
  allowed: number[];
}

export interface PregameInput {
  schema: typeof pregameSchema;
  scope: Scope;
  cutoff: string;
  schedule: PregameSchedule;
  periods: QuarterEvidence[];
}

/** Supplied by separate governed custody; never read from the model input. */
export interface Qualification {
  source: string;
  scope: Scope;
  reviewer: string;
  decisionRef: string;
  rightsRef: string;
  freshnessPolicyRef: string;
  validFrom: string;
  validUntil: string;
}

export type QualificationRegistry = ReadonlyMap<string, Qualification>;
export const isUtc = (s: string) =>
  typeof s === "string" &&
  Number.isFinite(Date.parse(s)) &&
  new Date(s).toISOString() === s;

function exact(value: unknown, names: string) {
  const keys = names.split(" ");
  return (
    !!value &&
    typeof value === "object" &&
    !Array.isArray(value) &&
    Object.keys(value).length === keys.length &&
    keys.every((k) => Object.hasOwn(value, k))
  );
}
const key = (s: string) =>
  typeof s === "string" && !!s.trim() && s.length <= 256;
const receiptKeys = "source revision published received expires";

function receiptValid(r: Receipt, cutoff: string) {
  return (
    key(r.source) &&
    key(r.revision) &&
    [r.published, r.received, r.expires].every(isUtc) &&
    r.published <= r.received &&
    r.received <= cutoff &&
    cutoff < r.expires
  );
}

function validQuarters(v: number[]) {
  return (
    Array.isArray(v) &&
    v.length === 4 &&
    Array.from(v).every((n) => Number.isSafeInteger(n) && n >= 0 && n <= 99)
  );
}

async function qualify(
  r: Receipt,
  scope: Scope,
  cutoff: string,
  registry: QualificationRegistry,
) {
  const digest = await fingerprint(r);
  const q = registry.get(digest);
  if (
    !q ||
    q.scope !== scope ||
    q.source !== r.source ||
    !key(q.decisionRef) ||
    !key(q.rightsRef) ||
    !key(q.freshnessPolicyRef) ||
    !key(q.reviewer) ||
    !isUtc(q.validFrom) ||
    !isUtc(q.validUntil) ||
    q.validFrom > cutoff ||
    cutoff >= q.validUntil
  )
    return null;
  return { digest, qualification: structuredClone(q) };
}

type EvidenceReference = NonNullable<Awaited<ReturnType<typeof qualify>>>;

async function freeze(input: PregameInput, registry: QualificationRegistry) {
  const { schedule: s, scope, cutoff, periods } = input;
  if (
    !exact(input, "schema scope cutoff schedule periods") ||
    input.schema !== pregameSchema ||
    (scope !== "SYNTHETIC" && scope !== "LICENSED_RESEARCH") ||
    !exact(s, receiptKeys + " game home away kickoff") ||
    ![s.game, s.home, s.away].every(key) ||
    s.home === s.away ||
    !isUtc(s.kickoff) ||
    !isUtc(cutoff) ||
    cutoff >= s.kickoff ||
    !Array.isArray(periods) ||
    periods.length > 64
  )
    return { reason: "INVALID_PREGAME_CONTRACT" } as const;
  const scheduleRef =
    receiptValid(s, cutoff) && (await qualify(s, scope, cutoff, registry));
  if (!scheduleRef) return { reason: "UNQUALIFIED_SCHEDULE" } as const;
  const unique = new Map<
    string,
    { p: QuarterEvidence; ref: EvidenceReference }
  >();
  for (const p of periods) {
    if (
      !exact(p, receiptKeys + " event team opponent ended scored allowed") ||
      !key(p.event) ||
      p.event === s.game ||
      ![s.home, s.away].includes(p.team) ||
      !key(p.opponent) ||
      p.opponent === p.team ||
      !isUtc(p.ended) ||
      p.ended > p.published ||
      !validQuarters(p.scored) ||
      !validQuarters(p.allowed)
    )
      return { reason: "INVALID_OR_TARGET_GAME_EVIDENCE" } as const;
    if (!receiptValid(p, cutoff))
      return { reason: "STALE_OR_POST_CUTOFF_EVIDENCE" } as const;
    const ref = await qualify(p, scope, cutoff, registry);
    if (!ref) return { reason: "UNQUALIFIED_QUARTER_EVIDENCE" } as const;
    const id = JSON.stringify([p.team, p.event]);
    const prior = unique.get(id);
    if (prior && prior.ref.digest !== ref.digest)
      return { reason: "CONFLICTING_EVENT_REVISIONS" } as const;
    unique.set(id, { p, ref });
  }
  // Two views of the same previous head-to-head must reconcile.
  for (const { p } of unique.values()) {
    const otherTeam = p.team === s.home ? s.away : s.home;
    const other = unique.get(JSON.stringify([otherTeam, p.event]))?.p;
    if (
      other &&
      (p.opponent !== otherTeam ||
        other.opponent !== p.team ||
        other.ended !== p.ended ||
        other.allowed.some((n, i) => n !== p.scored[i]) ||
        other.scored.some((n, i) => n !== p.allowed[i]))
    )
      return { reason: "CONFLICTING_EVENT_VIEWS" } as const;
  }
  const records = [...unique.values()].sort((a, b) =>
    a.ref.digest < b.ref.digest ? -1 : a.ref.digest > b.ref.digest ? 1 : 0,
  );
  const sides = [s.home, s.away].map((team) =>
    records.filter(({ p }) => p.team === team),
  );
  if (sides.some((side) => side.length < minGames))
    return { reason: "INSUFFICIENT_MATCHUP_HISTORY" } as const;

  // Equal support for offense and opponent defense even if sample sizes differ.
  // Select an equal number of most recent games from both sides.
  const n = Math.min(...sides.map((side) => side.length));
  const [home, away] = sides.map((side) =>
    side
      .sort((a, b) =>
        a.p.ended < b.p.ended ? 1 : a.p.ended > b.p.ended ? -1 : 0,
      )
      .slice(0, n),
  );
  return {
    reason: null,
    evidence: {
      schedule: scheduleRef,
      home: home.map((x) => x.ref),
      away: away.map((x) => x.ref),
    },
    pools: [
      [...home.flatMap((x) => x.p.scored), ...away.flatMap((x) => x.p.allowed)],
      [...away.flatMap((x) => x.p.scored), ...home.flatMap((x) => x.p.allowed)],
    ].map((values) => values.map((points) => ({ points }))),
  } as const;
}

/** Local replay only. Never issues a pregame ledger version or accepts a final score. */
export async function reconstructNfl(
  input: PregameInput,
  registry: QualificationRegistry,
  seed: number,
) {
  if (!Number.isInteger(seed) || seed < 0 || seed > 0xffffffff)
    throw Error("Invalid seed");
  const frozen = structuredClone(input);
  if (
    !frozen?.schedule ||
    ![frozen.schedule.game, frozen.schedule.home, frozen.schedule.away].every(
      key,
    )
  )
    throw Error("Missing reconstruction identity");
  const cut = await freeze(frozen, new Map(structuredClone([...registry])));
  const metadata = {
    version: model,
    kind: "RETROSPECTIVE" as const,
    game: frozen.schedule.game,
    home: frozen.schedule.home,
    away: frozen.schedule.away,
    cutoff: frozen.cutoff,
    kickoff: frozen.schedule.kickoff,
    scope: frozen.scope,
    seed,
    inputDigest: await fingerprint(frozen),
    issuedAt: null,
  };
  if (cut.reason !== null) {
    const abstention = {
      ...metadata,
      decision: "ABSTAIN" as const,
      reason: cut.reason,
      projection: null,
    };
    return { ...abstention, id: await fingerprint(abstention) };
  }
  const engine = new SimulationEngine({
    id: "max-sim-nfl-reconstruction",
    version: model,
    dependencies: [
      cut.evidence.schedule.digest,
      ...cut.evidence.home.map((x) => x.digest),
      ...cut.evidence.away.map((x) => x.digest),
    ],
    // MAX-CORE metadata is not forecasting confidence. Calibration is unestablished.
    confidence: 0,
    initial: {
      scores: {} as Record<string, number>,
      outcomes: { home: 0, away: 0, tied: 0 },
      means: [0, 0],
    },
    step: () => periodBootstrap(cut.pools, seed, trials),
  });
  const distribution = engine.advance({
    seed,
    trials,
    inputDigest: metadata.inputDigest,
    pools: cut.pools,
  });
  if (!engine.verifyReplay().valid) throw Error("Simulation replay mismatch");
  const { home, away } = distribution.outcomes;
  const body = {
    ...metadata,
    decision: "RECONSTRUCTED" as const,
    evidence: cut.evidence,
    trials,
    projection: {
      distribution,
      homeMargin: Number(
        (distribution.means[0] - distribution.means[1]).toFixed(4),
      ),
      winner:
        home === away
          ? null
          : home > away
            ? frozen.schedule.home
            : frozen.schedule.away,
      modelConfidence: home === away ? null : Math.max(home, away) / trials,
      confidenceKind: "UNCALIBRATED_TRIAL_FRACTION" as const,
      calibratedConfidence: null,
    },
  };
  return { ...body, id: await fingerprint(body) };
}

export type NflReconstruction = Awaited<ReturnType<typeof reconstructNfl>>;

export async function verifyReconstruction(entry: NflReconstruction) {
  const { id, ...body } = entry;
  return id === (await fingerprint(body));
}
