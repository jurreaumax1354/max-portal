import { coherenceIndex, type SicmDimensions } from "./sicm.js";

export const dimensions = [
  "TI",
  "PS",
  "FR",
  "MG",
  "CP",
  "CSP",
] as const satisfies readonly (keyof SicmDimensions)[];
export type Dimension = (typeof dimensions)[number];
export type ResearchVersion = "nfl-panel-v1" | "nfl-panel-v2";
export const implementation = "sicm-panel-1";
// Four matched contexts; retain the paired facts rather than accepting a supplied rating.
const rules = {
  TI: {
    signal: "Opening offensive snap followed the recorded pass/run plan.",
    name: "Team Identity",
    category: "form",
    left: "plannedPass",
    right: "executedPass",
    opponent: false,
    relation: "same",
    limitation:
      "Play calling can change with score and personnel. This measures plan adherence only.",
  },
  PS: {
    signal: "Last third down was converted without a turnover.",
    name: "Pressure Stability",
    category: "stat",
    left: "lateThirdDownConverted",
    right: "lateThirdDownTurnover",
    opponent: false,
    relation: "without",
    limitation:
      "Field position and distance vary; no emotional state is inferred.",
  },
  FR: {
    signal:
      "Starting left tackle was absent and the replacement changed during the quarter.",
    name: "Fragmentation Risk",
    category: "lineup",
    left: "starterAbsent",
    right: "replacementChanged",
    opponent: false,
    relation: "both",
    limitation:
      "Role churn is observed disruption, not an injury forecast or causal effect.",
  },
  MG: {
    signal:
      "Defense recorded a sack and this opponent conceded a sack in the corresponding quarter.",
    name: "Matchup Geometry",
    category: "stat",
    left: "generatedPressure",
    right: "allowedPressure",
    opponent: true,
    relation: "both",
    limitation:
      "Paired pressure tendencies omit blockers, scheme changes and venue.",
  },
  CP: {
    signal:
      "Offense lost possession on a trailing drive and this opponent forced a turnover while ahead.",
    name: "Collapse Probability",
    category: "form",
    left: "trailingDriveTurnover",
    right: "forcedTurnoverWhileLeading",
    opponent: true,
    relation: "both",
    limitation:
      "Adverse turnover overlap is vulnerability, not a calibrated probability.",
  },
  CSP: {
    signal:
      "Offense increased its count of 20+ yard plays versus the preceding game’s same quarter and this opponent allowed a 20+ yard play.",
    name: "Coherence Spike Potential",
    category: "stat",
    left: "improvedExplosivePlays",
    right: "allowedExplosivePlay",
    opponent: true,
    relation: "both",
    limitation:
      "Observed improvement may regress. No underdog, odds or future upside claim.",
  },
} as const;
export function specification(version: ResearchVersion) {
  if (version !== "nfl-panel-v1" && version !== "nfl-panel-v2")
    throw Error("Unknown research specification");
  return {
    version,
    state: "RESEARCH",
    implementation,
    league: "league_nfl",
    contexts: ["first", "second", "third", "fourth"],
    scale: "one plus matched quarters",
    quality:
      version === "nfl-panel-v1" ? ["confirmed", "reported"] : ["confirmed"],
    rules: structuredClone(rules),
  } as const;
}
export type Panel = Record<string, boolean>;
export function isPanel(
  value: unknown,
  contexts: readonly string[],
): value is Panel {
  return (
    !!value &&
    typeof value === "object" &&
    !Array.isArray(value) &&
    Object.keys(value).length === contexts.length &&
    contexts.every(
      (key) =>
        Object.hasOwn(value, key) && typeof (value as Panel)[key] === "boolean",
    )
  );
}
export function matches(
  relation: "same" | "both" | "without",
  a: boolean,
  b: boolean,
) {
  return relation === "same" ? a === b : relation === "both" ? a && b : a && !b;
}
export type Measurement = {
  status:
    | "MEASURED"
    | "UNAVAILABLE"
    | "INSUFFICIENT_EVIDENCE"
    | "CONFLICTING_EVIDENCE";
  score: number | null;
  evidence: string[];
};
export function researchCI(results: Record<Dimension, Measurement>) {
  const scores = {} as SicmDimensions;
  for (const key of dimensions) {
    const row = results[key];
    if (
      !row ||
      row.status !== "MEASURED" ||
      !Number.isInteger(row.score) ||
      row.score === null ||
      row.score < 1 ||
      row.score > 5 ||
      !Array.isArray(row.evidence) ||
      Array.from(row.evidence).some(id => typeof id !== "string" || !id.trim() || id !== id.trim()) ||
      new Set(row.evidence).size < 2
    )
      return null;
    scores[key] = row.score;
  }
  return coherenceIndex(scores);
}
