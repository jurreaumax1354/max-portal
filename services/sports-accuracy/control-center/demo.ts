import { BASELINE_VERSION, simulate } from "../../sports-data/baseline.js";
import { fingerprint } from "../../sports-data/nfl-comparison.js";
import {
  model,
  pregameSchema,
  reconstructNfl,
  type PregameInput,
  type Qualification,
} from "../../sports-data/nfl-pregame-reconstruction.js";
import { rehearsalSource } from "../../sports-data/studio/rehearsal.js";
import { openGame } from "../../sports-data/studio/workspace.js";
import {
  EngineRegistry,
  OfflineOperations,
  type Engine,
  type Snapshot,
} from "./operations.js";

const common = {
  owner: "MAX-SPORTS",
  registeredBy: "WP003 local inventory",
  release: "Local inventory only",
} as const;
const releases: readonly Engine[] = [
  {
    ...common,
    id: "founder-engine",
    version: "unverified",
    name: "Founder engine · recovery record",
    classification: "RESEARCH",
    mode: "REFERENCE_ONLY",
    description:
      "Catalogue reservation. Distinct source and exact release have not been authenticated.",
    leagues: [],
    market: "RESEARCH_ONLY",
    source:
      "WP037 historical references; original archive and sidecar unavailable",
    inputs: "Unknown",
    confidence: "Unverified",
    output: "Unverified",
    abstains: "Execution unavailable",
  },
  {
    ...common,
    id: "neutral-baseline",
    version: "max-predict-baseline-v1",
    name: "Neutral baseline",
    classification: "BASELINE",
    mode: "OFFLINE_FIXTURE",
    description: "League-level score simulation with no team features.",
    leagues: ["NFL", "NBA"],
    market: "GAME_SCORE",
    source: `Worker sports.ts → baseline.ts / ${BASELINE_VERSION}`,
    inputs: "League, seed and trial count",
    confidence:
      "Route confidence is fixed at 55%; simulated win frequency is uncalibrated.",
    output: "Score estimate and trial win frequency",
    abstains: "Fixture gate blocks unknown league, inputs or authority.",
  },
  {
    ...common,
    id: "nfl-reconstruction",
    version: model,
    name: "NFL matchup reconstruction",
    classification: "CANDIDATE",
    mode: "OFFLINE_FIXTURE",
    description:
      "Own offense and opponent defense quarter bootstrap for retrospective research.",
    leagues: ["NFL"],
    market: "GAME_SCORE",
    source: "NFL recovery WP002 → nfl-pregame-reconstruction.ts, MAX-CORE",
    inputs: "Known cutoff, schedule and approved historical scoring periods",
    confidence: "Trial fraction only; calibrated confidence unavailable",
    output: "Retrospective score distribution or abstention",
    abstains:
      "Insufficient, stale, future, conflicting or unqualified evidence.",
  },
  {
    ...common,
    id: "sports-desk",
    version: "sports-desk-v1",
    name: "MAX-SIM · Intelligence Desk",
    classification: "SYNTHETIC",
    mode: "OFFLINE_FIXTURE",
    description:
      "Scenario probes and replay with an explicit shadow decision gate.",
    leagues: ["NFL", "NBA"],
    market: "RESEARCH_ONLY",
    source: "studio/workspace.ts, period-bootstrap-v1 and shadow-gate-v1",
    inputs: "Frozen fixture packets and matched historical periods",
    confidence: "Forecast confidence not supplied",
    output: "Scenario and evidence receipts",
    abstains: "The shadow gate abstains from issuing forecasts.",
  },
  {
    ...common,
    id: "sicm",
    version: "sicm-research",
    name: "SICM · research measurement",
    classification: "RESEARCH",
    mode: "REFERENCE_ONLY",
    description:
      "Six evidence-linked coherence dimensions. No independent forecasting power established.",
    leagues: ["NFL", "NBA"],
    market: "RESEARCH_ONLY",
    source:
      "sicm.ts, sicm-research.ts, NFL panels and studio proxies; distinct evidence rules",
    inputs: "TI, PS, FR, MG, CP and CSP with qualified evidence",
    confidence: "Not a probability model",
    output: "CI = TI + PS + (5-FR) + MG + (5-CP) + CSP",
    abstains: "Any required dimension unqualified, absent or conflicting.",
  },
  {
    ...common,
    id: "paired-research",
    version: "nfl-paired-replay-v1",
    name: "NFL paired replay",
    classification: "RESEARCH",
    mode: "REFERENCE_ONLY",
    description:
      "Paired pressure, explosive and turnover draws; outputs are event counts.",
    leagues: ["NFL"],
    market: "RESEARCH_ONLY",
    source: "nfl-scenarios.ts → MAX-CORE SimulationEngine",
    inputs: "Verified matched contexts and measured panels",
    confidence: "No game-winning probability",
    output: "Paired event frequencies",
    abstains: "Missing common support or evidence.",
  },
];

export async function controlCenterDemo() {
  const registry = new EngineRegistry();
  for (const e of releases) registry.register(e);
  const desk = await rehearsalSource();
  const { game, cutoff, archive } = desk;
  const source = "fixture://control-center";
  const input: PregameInput = {
    schema: pregameSchema,
    scope: "SYNTHETIC",
    cutoff,
    schedule: {
      source,
      revision: "1",
      game: game.id,
      home: game.home.id,
      away: game.away.id,
      kickoff: game.start,
      published: archive.packets[0].published,
      received: archive.packets[0].ingested,
      expires: game.start,
    },
    periods: archive.packets
      .filter((p) => p.ingested <= cutoff)
      .map((p) => ({
        source,
        revision: String(p.revision),
        event: p.game,
        team: p.team,
        opponent: p.rival,
        ended: p.ended,
        published: p.published,
        received: p.ingested,
        expires: game.start,
        scored: p.segments.map((s) => s.points),
        allowed: p.segments.map((s) => s.allowed),
      })),
  };
  const qualification = new Map<string, Qualification>();
  for (const row of [input.schedule, ...input.periods])
    qualification.set(await fingerprint(row), {
      scope: "SYNTHETIC",
      source,
      reviewer: "Fixture custodian",
      decisionRef: "fixture://control-center/decision",
      rightsRef: "fixture-only",
      freshnessPolicyRef: "fixture-before-kickoff",
      validFrom: row.received,
      validUntil: row.expires,
    });
  const snap: Snapshot = {
    origin: "SYNTHETIC",
    event: game.id,
    league: "NFL",
    kickoff: game.start,
    cutoff,
    observedAt:
      input.periods
        .map((p) => p.received)
        .sort()
        .at(-1) ?? input.schedule.received,
    references: [source, "fixture://frr"],
    features: { seed: 42, pregameDigest: await fingerprint(input) },
  };
  const snapshotId = await fingerprint(snap);
  const baseline = {
    engineId: "neutral-baseline",
    version: "max-predict-baseline-v1",
  };
  const candidate = { engineId: "nfl-reconstruction", version: model };
  const scenario = { engineId: "sports-desk", version: "sports-desk-v1" };
  const bindings = [
    {
      ...baseline,
      adapter: (s: Snapshot) => {
        const out = simulate(
          { leagueId: s.league },
          10_000,
          Number(s.features.seed),
        );
        return {
          kind: "PREDICTION" as const,
          home: out.projectedHomeScore,
          away: out.projectedAwayScore,
          pHome: out.homeWinProbability,
          explanation: "League profile only; no team features",
        };
      },
    },
    {
      ...candidate,
      intent: "REPLAY" as const,
      adapter: async (s: Snapshot) => {
        if (s.features.pregameDigest !== (await fingerprint(input)))
          throw Error("Fixture identity mismatch");
        const run = await reconstructNfl(
          input,
          qualification,
          Number(s.features.seed),
        );
        if (!run.projection)
          return {
            kind: "ABSTAIN" as const,
            explanation: run.reason ?? "Evidence withheld",
          };
        const d = run.projection.distribution;
        return {
          kind: "PREDICTION" as const,
          home: d.means[0],
          away: d.means[1],
          pHome: d.outcomes.home / 10_000,
          explanation:
            "Matched team quarter histories; raw win fraction, not calibrated",
        };
      },
    },
    {
      ...scenario,
      adapter: async (s: Snapshot) => {
        if (s.event !== game.id) throw Error("Fixture identity mismatch");
        const view = await openGame(desk, Number(s.features.seed), "behind");
        return {
          kind: "ABSTAIN" as const,
          explanation: `Shadow gate: ${view.gate.reason}. Desk receipt ${view.digest.slice(0, 12)}.`,
        };
      },
    },
  ];
  // Explicit virtual clock for the fictional timeline. No real issue records.
  const harness = new OfflineOperations(
    registry,
    bindings,
    [snapshotId],
    [baseline, candidate, scenario],
    () => game.start,
  );
  for (const e of [baseline, candidate, scenario])
    await harness.evaluate({ ...e, snapshotId, intent: "REPLAY" }, snap);
  return {
    engines: registry.list(),
    history: harness.history(),
    clock: "Fictional replay clock",
  };
}

export const blockers = [
  ["Data", "Zero qualified providers"],
  ["Portal", "Authenticated backend retrieval blocked"],
  ["Portal", "Persistent investigation grant administration unverified"],
  ["Digital Twin", "Actual governed video playback blocked"],
  ["Marketplace", "Durable entitlement enforcement unqualified"],
  ["MAX-INSTITUTE", "Institutional receipt and review pending"],
  ["Commercial", "Commercial activation unauthorized"],
] as const;
