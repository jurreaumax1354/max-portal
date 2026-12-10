export type ModuleCategory = "FOUNDATION" | "COMPUTATION" | "INTELLIGENCE";
export type ModuleAvailability = "PLANNED" | "READ_ONLY";

export interface ModuleManifest {
  id: string;
  aliases?: string[];
  name: string;
  category: ModuleCategory;
  owners: string[];
  usedBy: string[];
  dependencies: string[];
  availability: ModuleAvailability;
  description: string;
  domain?: string;
  capabilities?: string[];
  governedBy?: string[];
  eligibleICVs?: string[];
}
