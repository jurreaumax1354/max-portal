import type { ModuleCapability } from "./ModuleCapability.js";
import type { ModuleDependency } from "./ModuleDependency.js";

export interface ModuleManifest {
  id: string;
  /** Alternative identifiers resolve to this manifest's canonical id. */
  aliases?: string[];
  name: string;
  version: string;
  category: "FOUNDATION" | "COMPUTATION" | "INTELLIGENCE" | "VISUALIZATION";
  status: "PLANNED" | "INSTALLED" | "ACTIVE" | "UNAVAILABLE";
  capabilities: ModuleCapability[];
  dependencies: ModuleDependency[];
  routes: string[];
  domains: string[];
  description: string;
}
