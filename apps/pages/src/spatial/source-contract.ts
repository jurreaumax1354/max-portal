import type { ModuleManifest } from "../types/module";

// Never infer identity from a display name, alias, substring or neighboring node.
export function declaredSource(catalog: unknown, id: string) {
  if (!Array.isArray(catalog)) return;
  const matches = catalog.filter((entry) => entry?.id === id);
  if (matches.length !== 1) return;
  const entry: Partial<ModuleManifest> = matches[0];
  const names = (value: unknown): value is string[] =>
    Array.isArray(value) &&
    value.every((item) => typeof item === "string" && item.trim());
  if (
    (entry.availability !== "READ_ONLY" && entry.availability !== "PLANNED") ||
    typeof entry.description !== "string" ||
    !names(entry.owners) ||
    !names(entry.dependencies)
  )
    return;
  return {
    availability: entry.availability,
    description: entry.description,
    owners: entry.owners,
    dependencies: entry.dependencies,
  };
}
