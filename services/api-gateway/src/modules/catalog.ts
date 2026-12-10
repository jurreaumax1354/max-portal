import type { ModuleCategory, ModuleManifest } from "./types.js";
import sportsModule from "../../../../registries/modules/max-sport.json";

const specs: ReadonlyArray<readonly [string, ModuleCategory]> = [
  ["MAX-IDENTITY", "FOUNDATION"], ["MAX-MEMORY", "FOUNDATION"],
  ["MAX-ONTOLOGY", "FOUNDATION"], ["MAX-GOVERNANCE", "FOUNDATION"],
  ["MAX-MATH", "COMPUTATION"], ["MAX-PHYSICS", "COMPUTATION"],
  ["MAX-SIM", "COMPUTATION"], ["MAX-COMPUTE", "COMPUTATION"],
  ["MAX-VIEW", "INTELLIGENCE"], ["MAX-REASONING", "INTELLIGENCE"],
  ["MAX-RENDER", "INTELLIGENCE"], ["MAX-KNOWLEDGE", "INTELLIGENCE"],
  ["MAX-REALITY", "INTELLIGENCE"],
];

/** Product catalog, not runtime discovery or evidence that a module is deployed. */
export function listModules(): ModuleManifest[] {
  const gameModules = new Set(["MAX-SIM", "MAX-PHYSICS", "MAX-VIEW", "MAX-RENDER"]);
  const existing: ModuleManifest[] = specs.map(([id, category]) => ({
    id, name: id, category,
    owners: [],
    usedBy: gameModules.has(id) ? ["MAX-GAMES"] : [],
    dependencies: [],
    availability: id === "MAX-SIM" ? "READ_ONLY" : "PLANNED",
    description: id === "MAX-SIM" ? "Recorded scenario viewer" : "Runtime connection not verified",
  }));
  return [...existing, {
    id: sportsModule.id, aliases: [...sportsModule.aliases], name: sportsModule.name,
    category: "INTELLIGENCE", owners: [sportsModule.owner], usedBy: [],
    dependencies: [...sportsModule.dependencies], availability: "PLANNED",
    description: sportsModule.description, domain: sportsModule.domain,
    capabilities: [...sportsModule.capabilities], governedBy: [...sportsModule.governedBy],
    eligibleICVs: [...sportsModule.eligibleICVs],
  }];
}

export function getModule(id: string): ModuleManifest | undefined {
  const normalized = id.toLowerCase();
  return listModules().find((module) => module.id.toLowerCase() === normalized || module.aliases?.some((alias) => alias.toLowerCase() === normalized));
}
