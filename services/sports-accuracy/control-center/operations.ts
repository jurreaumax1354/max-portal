import { fingerprint } from "../../sports-data/nfl-comparison.js";
import { utc } from "../../sports-data/studio/evidence.js";

export type Classification =
  | "RESEARCH"
  | "SYNTHETIC"
  | "BASELINE"
  | "CANDIDATE"
  | "QUALIFICATION"
  | "QUALIFIED"
  | "SUSPENDED"
  | "RETIRED";
export type Scope = "SYNTHETIC" | "HISTORICAL_REPLAY" | "REAL_WORLD";
export type Sport = "NFL" | "NBA";
export type Market = "GAME_SCORE" | "RESEARCH_ONLY";
export type Engine = Readonly<{
  id: string;
  version: string;
  name: string;
  owner: string;
  description: string;
  classification: Classification;
  leagues: readonly Sport[];
  market: Market;
  mode: "OFFLINE_FIXTURE" | "REFERENCE_ONLY";
  source: string;
  inputs: string;
  confidence: string;
  output: string;
  abstains: string;
  registeredBy: string;
  release: string;
}>;
export type Snapshot = {
  origin: Scope;
  event: string;
  league: Sport;
  kickoff: string;
  cutoff: string;
  observedAt: string;
  references: string[];
  features: Record<string, string | number>;
};
type Decision =
  | {
      kind: "PREDICTION";
      home: number;
      away: number;
      pHome: number | null;
      explanation: string;
    }
  | { kind: "ABSTAIN" | "SCENARIO"; explanation: string };
export type Adapter = (
  input: Readonly<Snapshot>,
) => Promise<Decision> | Decision;
export type Request = {
  engineId: string;
  version: string;
  snapshotId: string;
  intent: "PREGAME" | "REPLAY";
};

const identity = (id: string, version: string) => JSON.stringify([id, version]);
const safeId = (s: string) =>
  typeof s === "string" && /^[a-z0-9][a-z0-9.-]{0,127}$/.test(s);
const score = (n: number) => Number.isFinite(n) && n >= 0 && n <= 250;
const sampleFloor = 10;

export class EngineRegistry {
  #entries = new Map<string, Engine>();

  register(engine: Engine) {
    const key = identity(engine.id, engine.version);
    if (!safeId(engine.id) || !safeId(engine.version) || this.#entries.has(key))
      throw new Error("Invalid or duplicate engine release");
    const prior = this.list().find((e) => e.id === engine.id);
    if (prior && prior.owner !== engine.owner)
      throw new Error("Engine owner mismatch");
    this.#entries.set(key, structuredClone(engine));
  }

  get(id: string, version: string) {
    const row = this.#entries.get(identity(id, version));
    return row ? structuredClone(row) : undefined;
  }

  list() {
    return structuredClone([...this.#entries.values()]);
  }
}

type Binding = {
  engineId: string;
  version: string;
  adapter: Adapter;
  intent?: Request["intent"];
};
export type Final = {
  event: string;
  league: Sport;
  origin: Scope;
  kickoff: string;
  finalizedAt: string;
  source: string;
  home: number;
  away: number;
  correctionReason?: string;
  close?: {
    source: string;
    quotedAt: string;
    homeHandicap: number;
    kind: "PREGAME_CLOSE";
  };
};
type Execution = {
  schema: "engine-execution-v1";
  engineId: string;
  version: string;
  origin: Scope;
  league: Sport;
  event: string;
  kickoff: string;
  cutoff: string;
  snapshotId: string;
  executedAt: string;
  intent: Request["intent"];
  market: Market;
  references: string[];
  status: "COMPLETED" | "FAILED";
  output: Decision;
  validation: "SYNTHETIC_ONLY";
  audit: "LOCAL_CONTENT_HASH";
};
export type Receipt = Readonly<Execution & { id: string }>;
type Outcome = Readonly<
  Final & { id: string; supersedes: string | null; recordedAt: string }
>;
type Annotation = Readonly<{
  id: string;
  receiptId: string;
  reason: string;
  recordedAt: string;
}>;

function validateDecision(value: Decision, market: Market) {
  if (
    !value ||
    typeof value.explanation !== "string" ||
    !value.explanation.trim()
  )
    throw new Error("Missing explanation");
  if (value.kind === "PREDICTION") {
    if (
      market !== "GAME_SCORE" ||
      !score(value.home) ||
      !score(value.away) ||
      (value.pHome !== null &&
        (!Number.isFinite(value.pHome) || value.pHome < 0 || value.pHome > 1))
    )
      throw new Error("Invalid score forecast");
    return {
      kind: value.kind,
      home: value.home,
      away: value.away,
      pHome: value.pHome,
      explanation: value.explanation,
    };
  }
  if (
    value.kind !== "ABSTAIN" &&
    !(value.kind === "SCENARIO" && market === "RESEARCH_ONLY")
  )
    throw new Error("Unsupported engine output");
  return { kind: value.kind, explanation: value.explanation };
}

/** Volatile, synthetic-only rehearsal. Permissions and snapshot pins come from its host, not the request. */
export class OfflineOperations {
  #bindings = new Map<string, Binding>();
  #pins: Set<string>;
  #permissions: Set<string>;
  #receipts = new Map<string, Receipt>();
  #outcomes: Outcome[] = [];
  #annotations: Annotation[] = [];

  constructor(
    private readonly registry: EngineRegistry,
    bindings: Binding[],
    approvedSnapshotIds: readonly string[],
    permitted: readonly { engineId: string; version: string }[],
    private readonly clock: () => string,
  ) {
    this.#pins = new Set(approvedSnapshotIds);
    this.#permissions = new Set(
      permitted.map((p) => identity(p.engineId, p.version)),
    );
    for (const b of bindings) {
      const key = identity(b.engineId, b.version);
      if (!registry.get(b.engineId, b.version) || this.#bindings.has(key))
        throw new Error("Invalid or duplicate adapter binding");
      this.#bindings.set(key, { ...b });
    }
  }

  async evaluate(req: Request, snapshot: Snapshot) {
    const { engineId, version, snapshotId, intent } = req;
    const key = identity(engineId, version);
    const e = this.registry.get(engineId, version);
    const binding = this.#bindings.get(key);
    if (
      !e ||
      !binding ||
      (binding.intent !== undefined && binding.intent !== intent) ||
      !this.#permissions.has(key) ||
      e.mode !== "OFFLINE_FIXTURE" ||
      e.classification === "SUSPENDED" ||
      e.classification === "RETIRED"
    )
      throw new Error("Execution not authorized");

    const s = structuredClone(snapshot);
    if (
      (intent !== "PREGAME" && intent !== "REPLAY") ||
      s.origin !== "SYNTHETIC" ||
      !safeId(s.event) ||
      !e.leagues.includes(s.league) ||
      !this.#pins.has(snapshotId) ||
      (await fingerprint(s)) !== snapshotId ||
      !s.references.length ||
      s.references.some((ref) => !ref.startsWith("fixture://")) ||
      utc(s.observedAt) > utc(s.cutoff) ||
      utc(s.cutoff) >= utc(s.kickoff)
    )
      throw new Error("Invalid or unapproved input provenance");
    const before = utc(this.clock());
    if (before < s.observedAt || (intent === "PREGAME" && before >= s.cutoff))
      throw new Error("Outside permitted execution window");

    let output: Decision;
    let status: Execution["status"] = "COMPLETED";
    try {
      output = validateDecision(
        await binding.adapter(structuredClone(s)),
        e.market,
      );
    } catch {
      status = "FAILED";
      output = {
        kind: "ABSTAIN",
        explanation: "Adapter failed; no output accepted",
      };
    }

    const executedAt = utc(this.clock());
    if (executedAt < before || (intent === "PREGAME" && executedAt >= s.cutoff))
      throw new Error("Execution crossed the pregame cutoff");
    const body: Execution = {
      schema: "engine-execution-v1",
      engineId,
      version,
      event: s.event,
      origin: s.origin,
      league: s.league,
      kickoff: s.kickoff,
      cutoff: s.cutoff,
      snapshotId,
      references: s.references,
      executedAt,
      intent,
      market: e.market,
      validation: "SYNTHETIC_ONLY",
      audit: "LOCAL_CONTENT_HASH",
      status,
      output,
    };
    const id = await fingerprint(body);
    const row = { ...body, id };
    const original = [...this.#receipts.values()].find(
      (x) =>
        x.intent === "PREGAME" &&
        intent === "PREGAME" &&
        x.engineId === engineId &&
        x.version === version &&
        x.event === s.event &&
        x.league === s.league &&
        x.origin === s.origin &&
        x.market === e.market,
    );
    if (original && original.id !== id)
      throw new Error("Original pregame receipt already exists");
    this.#receipts.set(id, structuredClone(row));
    return structuredClone(row);
  }

  async recordFinal(final: Final) {
    const f = structuredClone(final);
    const now = utc(this.clock());
    if (
      f.origin !== "SYNTHETIC" ||
      !f.source.startsWith("fixture://") ||
      !Number.isSafeInteger(f.home) ||
      !Number.isSafeInteger(f.away) ||
      !score(f.home) ||
      !score(f.away) ||
      utc(f.finalizedAt) <= utc(f.kickoff) ||
      f.finalizedAt > now ||
      ![...this.#receipts.values()].some((r) => resultMatches(r, f))
    )
      throw new Error("Invalid or unknown final result");
    if (
      f.close &&
      (f.close.kind !== "PREGAME_CLOSE" ||
        !f.close.source.startsWith("fixture://") ||
        utc(f.close.quotedAt) >= f.kickoff ||
        !Number.isSafeInteger(f.close.homeHandicap * 2) ||
        Math.abs(f.close.homeHandicap) > 250)
    )
      throw new Error("Invalid closing line");

    const prior = this.#outcomes.filter((r) => resultMatches(r, f)).at(-1);
    if (
      prior &&
      (!f.correctionReason?.trim() ||
        now < prior.recordedAt ||
        f.finalizedAt < prior.finalizedAt)
    )
      throw new Error("Correction requires a reason and later evidence");
    if (!prior && f.correctionReason !== undefined)
      throw new Error("No final result to correct");
    const body = { ...f, supersedes: prior?.id ?? null, recordedAt: now };
    const row = { ...body, id: await fingerprint(body) };
    if (
      this.#outcomes.filter((r) => resultMatches(r, f)).at(-1)?.id !== prior?.id
    )
      throw new Error("Concurrent result revision");
    this.#outcomes.push(row);
    return structuredClone(row);
  }

  async annotate(receiptId: string, reason: string) {
    if (!this.#receipts.has(receiptId) || !reason.trim())
      throw new Error("Unknown receipt or missing reason");
    const body = { receiptId, reason, recordedAt: utc(this.clock()) };
    const row = { ...body, id: await fingerprint(body) };
    if (!this.#annotations.some((a) => a.id === row.id))
      this.#annotations.push(row);
    return structuredClone(row);
  }

  history() {
    return structuredClone({
      receipts: [...this.#receipts.values()],
      outcomes: this.#outcomes,
      annotations: this.#annotations,
    });
  }
}

const resultMatches = (
  a: Pick<Receipt, "event" | "league" | "origin" | "kickoff">,
  b: Final,
) =>
  a.event === b.event &&
  a.league === b.league &&
  a.origin === b.origin &&
  a.kickoff === b.kickoff;

export function comparable(a: Receipt, b: Receipt) {
  return (
    a.event === b.event &&
    a.league === b.league &&
    a.kickoff === b.kickoff &&
    a.cutoff === b.cutoff &&
    a.snapshotId === b.snapshotId &&
    a.origin === b.origin &&
    a.market === b.market &&
    a.intent === b.intent &&
    a.output.kind === "PREDICTION" &&
    b.output.kind === "PREDICTION"
  );
}

export function measure(
  history: ReturnType<OfflineOperations["history"]>,
  filter: {
    engineId: string;
    version: string;
    league: Sport;
    market: Market;
    origin: Scope;
    from: string;
    until: string;
    asOf: string;
  },
) {
  if (utc(filter.from) >= utc(filter.until))
    throw new Error("Invalid evaluation window");
  const asOf = utc(filter.asOf);
  const rows = history.receipts.filter(
    (r) =>
      r.engineId === filter.engineId &&
      r.version === filter.version &&
      r.league === filter.league &&
      r.market === filter.market &&
      r.origin === filter.origin &&
      r.intent === "PREGAME" &&
      r.executedAt <= asOf &&
      r.executedAt < r.cutoff &&
      r.cutoff < r.kickoff &&
      r.kickoff >= filter.from &&
      r.kickoff < filter.until,
  );
  let predicted = 0,
    abstained = 0,
    failed = 0,
    ungraded = 0,
    wins = 0,
    losses = 0,
    pushes = 0,
    noWinner = 0,
    atsW = 0,
    atsL = 0,
    atsP = 0;
  const errors: number[] = [],
    margins: number[] = [],
    binary: { p: number; actual: number }[] = [];
  for (const row of rows) {
    if (row.status === "FAILED") {
      failed++;
      continue;
    }
    const prediction = row.output;
    if (prediction.kind === "ABSTAIN") {
      abstained++;
      continue;
    }
    if (prediction.kind !== "PREDICTION") continue;
    predicted++;
    const final = history.outcomes
      .filter((x) => resultMatches(row, x) && x.recordedAt <= asOf)
      .at(-1);
    if (!final) {
      ungraded++;
      continue;
    }
    const margin = prediction.home - prediction.away,
      actual = final.home - final.away;
    if (actual === 0) pushes++;
    else if (margin === 0) noWinner++;
    else if (Math.sign(actual) === Math.sign(margin)) wins++;
    else losses++;
    errors.push(
      (Math.abs(prediction.home - final.home) +
        Math.abs(prediction.away - final.away)) /
        2,
    );
    margins.push(Math.abs(margin - actual));
    if (actual !== 0 && prediction.pHome !== null)
      binary.push({ p: prediction.pHome, actual: Number(actual > 0) });
    if (final.close) {
      const pick = Number((margin + final.close.homeHandicap).toFixed(6));
      const cover = actual + final.close.homeHandicap;
      if (pick !== 0) {
        if (cover === 0) atsP++;
        else if (Math.sign(pick) === Math.sign(cover)) atsW++;
        else atsL++;
      }
    }
  }
  const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
  const bins = [0, 1, 2, 3, 4].map((bin) => {
    const entries = binary.filter(
      (x) => Math.min(4, Math.floor(x.p * 5)) === bin,
    );
    return {
      bin,
      count: entries.length,
      meanProbability:
        entries.length < sampleFloor ? null : mean(entries.map((x) => x.p)),
      observed:
        entries.length < sampleFloor
          ? null
          : mean(entries.map((x) => x.actual)),
    };
  });
  const graded = errors.length,
    atsN = atsW + atsL + atsP;
  return {
    opportunities: rows.length,
    predicted,
    abstained,
    failed,
    ungraded,
    graded,
    atsN,
    coverage: rows.length >= sampleFloor ? predicted / rows.length : null,
    abstentionRate: rows.length >= sampleFloor ? abstained / rows.length : null,
    scoreError: graded >= sampleFloor ? mean(errors) : null,
    marginError: graded >= sampleFloor ? mean(margins) : null,
    straightUp:
      graded >= sampleFloor
        ? { wins, losses, pushes, noWinner, accuracy: wins / graded }
        : null,
    ats:
      atsN >= sampleFloor ? { wins: atsW, losses: atsL, pushes: atsP } : null,
    brier:
      binary.length >= sampleFloor
        ? mean(binary.map((x) => (x.p - x.actual) ** 2))
        : null,
    binarySample: binary.length,
    bins,
  };
}
