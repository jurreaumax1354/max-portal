import { describe, expect, it } from "vitest";
import { Kernel, ModuleRegistryImpl, type ModuleManifest } from "../index.js";

const module = (id: string, dependencies: string[] = [], capabilities: string[] = []): ModuleManifest => ({
  id, name: id, version: "1", category: "FOUNDATION", status: "ACTIVE", description: "",
  dependencies: dependencies.map((moduleId) => ({ moduleId, required: true })),
  capabilities: capabilities.map((id) => ({ id, name: id, description: "" })), domains: [], routes: [],
});

describe("runtime module registry", () => {
  it("registers, discovers by capability and returns independent manifests", () => {
    const kernel = new Kernel();
    const a = module("sports", [], ["game"]);
    kernel.modules.register(a);
    a.capabilities.push({ id: "changed", name: "Changed", description: "" });
    expect(kernel.context.modules).toBe(kernel.modules);
    expect(kernel.modules.get("sports")?.capabilities.map(({ id }) => id)).toEqual(["game"]);
    const found = kernel.modules.resolveCapability("game");
    expect(found.map(({ id }) => id)).toEqual(["sports"]);
    found[0]!.capabilities.length = 0;
    expect(kernel.modules.list()[0]!.capabilities.map(({ id }) => id)).toEqual(["game"]);
    expect(() => kernel.modules.register(a)).toThrow("Duplicate");
    kernel.modules.unregister("sports");
    expect(kernel.modules.get("sports")).toBeUndefined();
  });

  it("skips an absent optional dependency and checks versions when installed", () => {
    const registry = new ModuleRegistryImpl();
    registry.register({ ...module("sports"), dependencies: [{ moduleId: "feed", required: false, version: "2" }] });
    expect(registry.resolveDependencies("sports")).toEqual([]);
    registry.register(module("feed"));
    expect(() => registry.resolveDependencies("sports")).toThrow("Module version mismatch");
  });

  it("resolves dependencies in order and detects missing entries and cycles", () => {
    const registry = new ModuleRegistryImpl();
    registry.register(module("base"));
    registry.register(module("physics", ["base"]));
    registry.register(module("sports", ["physics", "base"]));
    expect(registry.resolveDependencies("sports").map(({ id }) => id)).toEqual(["base", "physics"]);
    registry.unregister("base");
    expect(() => registry.resolveDependencies("sports")).toThrow("Module not found: base");
    registry.register(module("base", ["sports"]));
    expect(() => registry.resolveDependencies("sports")).toThrow("cycle");
  });

  it("resolves canonical identifiers and aliases across dependency and lifecycle operations", () => {
    const registry = new ModuleRegistryImpl();
    registry.register({ ...module("max-sports", [], ["simulation"]), aliases: ["max-sport", "MAX-SPORTS"] });
    registry.register(module("consumer", ["max-sport", "MAX-SPORTS"]));
    expect(registry.get("max-sport")?.id).toBe("max-sports");
    expect(registry.get("MAX-SPORTS")?.id).toBe("max-sports");
    expect(registry.resolveDependencies("consumer").map((entry) => entry.id)).toEqual(["max-sports"]);
    expect(registry.resolveDependencies("max-sport")).toEqual([]);
    expect(() => registry.register(module("max-sport"))).toThrow("Duplicate");
    expect(() => registry.register({ ...module("other"), aliases: ["max-sports"] })).toThrow("Duplicate");
    expect(() => registry.register({ ...module("other"), aliases: ["dup", "dup"] })).toThrow("Duplicate");
    expect(() => registry.register({ ...module("other"), aliases: [" "] })).toThrow("Invalid module aliases");
    registry.unregister("max-sport");
    expect(registry.get("MAX-SPORTS")).toBeUndefined();
    registry.register(module("max-sport"));
    expect(registry.get("max-sport")?.id).toBe("max-sport");
  });

  it("detects dependency cycles that refer to an alias", () => {
    const registry = new ModuleRegistryImpl();
    registry.register({ ...module("max-sports", ["consumer"]), aliases: ["max-sport"] });
    registry.register(module("consumer", ["max-sport"]));
    expect(() => registry.resolveDependencies("max-sport")).toThrow("cycle");
  });

  it("orders deep graphs and isolates returned manifests", () => {
    const registry = new ModuleRegistryImpl();
    registry.register(module("0"));
    for (let i = 1; i <= 10000; i++) registry.register(module(String(i), [String(i - 1)]));
    const resolved = registry.resolveDependencies("10000");
    expect(resolved).toHaveLength(10000);
    expect(resolved.every(({ id }, index) => id === String(index))).toBe(true);
    resolved[1]!.dependencies.length = 0;
    expect(registry.get("1")?.dependencies).toHaveLength(1);
  });

  it("checks version constraints even for a previously visited alias target", () => {
    const registry = new ModuleRegistryImpl();
    registry.register({ ...module("base"), aliases: ["legacy"] });
    registry.register(module("first", ["base"]));
    const root = module("root", ["first", "legacy"]);
    root.dependencies[1]!.version = "2";
    registry.register(root);
    expect(() => registry.resolveDependencies("root")).toThrow("Module version mismatch: legacy");
  });
});
