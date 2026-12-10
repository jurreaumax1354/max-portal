import { copyJson } from "../state/value.js";
import type { ModuleManifest } from "./ModuleManifest.js";
import type { ModuleRegistry } from "./ModuleRegistry.js";

/** Runtime declarations are independent of the Portal's product catalog. */
export class ModuleRegistryImpl implements ModuleRegistry {
  private readonly modules = new Map<string, ModuleManifest>();
  private readonly aliases = new Map<string, string>();

  register(manifest: ModuleManifest): void {
    if (!manifest || [manifest.id, manifest.name, manifest.version, manifest.category, manifest.status]
      .some((value) => typeof value !== "string" || !value.trim())) throw new TypeError("Invalid module manifest");
    if (!["FOUNDATION", "COMPUTATION", "INTELLIGENCE", "VISUALIZATION"].includes(manifest.category) ||
        !["PLANNED", "INSTALLED", "ACTIVE", "UNAVAILABLE"].includes(manifest.status) ||
        typeof manifest.description !== "string" ||
        !Array.isArray(manifest.capabilities) || !Array.from(manifest.capabilities).every((c) =>
          c && typeof c.id === "string" && c.id.trim() && typeof c.name === "string" && c.name.trim() && typeof c.description === "string") ||
        !Array.isArray(manifest.dependencies) || !Array.from(manifest.dependencies).every((d) =>
          d && typeof d.moduleId === "string" && d.moduleId.trim() && typeof d.required === "boolean" &&
          (d.version === undefined || (typeof d.version === "string" && d.version.trim()))))
      throw new TypeError("Invalid module manifest");
    for (const values of [manifest.domains, manifest.routes]) {
      if (!Array.isArray(values) || values.some((value) => typeof value !== "string" || !value.trim()))
        throw new TypeError("Invalid module manifest list");
    }
    if (manifest.aliases !== undefined && (!Array.isArray(manifest.aliases) || manifest.aliases.some((alias) => typeof alias !== "string" || !alias.trim() || alias !== alias.trim())))
      throw new TypeError("Invalid module aliases");
    const identifiers = [manifest.id, ...(manifest.aliases ?? [])];
    if (new Set(identifiers).size !== identifiers.length || identifiers.some((id) => this.modules.has(id) || this.aliases.has(id)))
      throw new Error(`Duplicate module or alias: ${manifest.id}`);
    this.modules.set(manifest.id, copyJson(manifest));
    for (const alias of manifest.aliases ?? []) this.aliases.set(alias, manifest.id);
  }

  unregister(id: string): void {
    const canonicalId = this.aliases.get(id) ?? id;
    const manifest = this.modules.get(canonicalId);
    if (!manifest) return;
    for (const alias of manifest.aliases ?? []) this.aliases.delete(alias);
    this.modules.delete(canonicalId);
  }
  get(id: string): ModuleManifest | undefined {
    const manifest = this.modules.get(this.aliases.get(id) ?? id);
    return manifest && copyJson(manifest);
  }
  list(): ModuleManifest[] { return [...this.modules.values()].map((manifest) => copyJson(manifest)); }
  resolveCapabilities(capability: string): ModuleManifest[] {
    return this.resolveCapability(capability);
  }
  resolveCapability(capability: string): ModuleManifest[] {
    return this.list().filter((module) => module.capabilities.some(({ id }) => id === capability));
  }
  resolveDependencies(id: string): ModuleManifest[] {
    const visiting = new Set<string>();
    const visited = new Set<string>();
    const result: ModuleManifest[] = [];
    const root = this.get(id);
    if (!root) throw new Error(`Module not found: ${id}`);
    const visit = (key: string) => {
      const module = this.get(key);
      if (!module) throw new Error(`Module not found: ${key}`);
      const canonicalId = module.id;
      if (visiting.has(canonicalId)) throw new Error(`Module dependency cycle: ${canonicalId}`);
      if (visited.has(canonicalId)) return;
      visiting.add(canonicalId);
      for (const dependency of module.dependencies) {
        const target = this.get(dependency.moduleId);
        if (!target && !dependency.required) continue;
        if (target && dependency.version !== undefined && target.version !== dependency.version)
          throw new Error(`Module version mismatch: ${dependency.moduleId}`);
        visit(dependency.moduleId);
      }
      visiting.delete(canonicalId);
      visited.add(canonicalId);
      if (canonicalId !== root.id) result.push(module);
    };
    visit(id);
    return result;
  }
}
