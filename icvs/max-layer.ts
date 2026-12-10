export const MAX_LAYER = "max-layer-discovery-v1";
export const maxLayerFormats = ["auto", "Book", "Documentary", "Essay Series", "Research Project", "Curriculum", "Manifesto", "Framework"] as const;
export type MaxLayerFormat = typeof maxLayerFormats[number];
export const maxLayerIdeaLimit = 2000;
export const discoverySections = [
  ["observation", "Observation"],
  ["surfaceSubject", "Surface Subject"],
  ["hiddenSubject", "Hidden Subject"],
  ["humanProblem", "Human Problem"],
  ["psychology", "Psychological Architecture"],
  ["culture", "Cultural Architecture"],
  ["history", "Historical Architecture"],
  ["systems", "Systems Architecture"],
  ["myth", "Mythic Architecture"],
  ["hiddenInsight", "Hidden Insight"],
  ["thesis", "Core Thesis"],
  ["question", "Central Question"],
  ["principle", "Timeless Principle"],
] as const;

export const maxLayerSteps = [
  { key: "discovery", name: "Stage 1 · MAX-LAYER discovery", capability: "analysis", dependsOn: [] },
  { key: "research", name: "Stage 2 · Research the approved question", capability: "research", dependsOn: ["discovery"] },
  { key: "structure", name: "Stage 2 · Design the work's structure", capability: "analysis", dependsOn: ["discovery", "research"] },
  { key: "narrative", name: "Stage 2 · Draft the narrative plan", capability: "writing", dependsOn: ["discovery", "research", "structure"] },
  { key: "review", name: "Stage 2 · Review the development package", capability: "review", dependsOn: ["discovery", "research", "structure", "narrative"] },
] as const;

export function isMaxLayerFormat(value: unknown): value is MaxLayerFormat {
  return maxLayerFormats.some((format) => format === value);
}
