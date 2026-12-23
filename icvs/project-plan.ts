import { MAX_LAYER, isMaxLayerFormat, maxLayerIdeaLimit, maxLayerSteps, type MaxLayerFormat } from "./max-layer.js";

export const projectLeaseMs = 120_000;
export const capabilityTargets = { research: "research-icv", analysis: "analysis-icv", writing: "writer-icv", review: "review-icv" } as const;
export type ProjectCapability = keyof typeof capabilityTargets;
export type ProjectStepInput = { key: string; name: string; capability: ProjectCapability; dependsOn: string[] };
export type ProjectPlan = { name: string; module: string; steps: ProjectStepInput[]; discovery?: { template: typeof MAX_LAYER; idea: string; format: MaxLayerFormat }; conversationId?: string };

export const validProjectRef = (value: unknown): value is string => typeof value === "string" && /^[A-Za-z0-9_-]{1,120}$/.test(value);

/** Validate an explicit, bounded dependency graph without granting execution authority. */
export function parseProjectPlan(input: Record<string, unknown>): ProjectPlan | null {
  if ("template" in input) {
    if (Object.keys(input).some((key) => !["template", "name", "idea", "format", "conversationId"].includes(key)) ||
        ("conversationId" in input && !validProjectRef(input.conversationId)) ||
        input.template !== MAX_LAYER || typeof input.name !== "string" ||
        !input.name.trim() || input.name.length > 160 || typeof input.idea !== "string" ||
        !input.idea.trim() || input.idea.length > maxLayerIdeaLimit || !isMaxLayerFormat(input.format)) return null;
    return { name: input.name.trim(), module: "max-media",
      steps: maxLayerSteps.map((step) => ({ ...step, dependsOn: [...step.dependsOn] })),
      discovery: { template: MAX_LAYER, idea: input.idea.trim(), format: input.format },
      ...(validProjectRef(input.conversationId) ? { conversationId: input.conversationId } : {}) };
  }
  if (Object.keys(input).some((key) => !["name", "module", "steps"].includes(key)) ||
      typeof input.name !== "string" || !input.name.trim() || input.name.length > 160 ||
      typeof input.module !== "string" || !/^[a-z0-9][a-z0-9-]{0,79}$/.test(input.module) ||
      !Array.isArray(input.steps) || input.steps.length < 1 || input.steps.length > 8) return null;
  const steps: ProjectStepInput[] = [];
  for (const item of input.steps) {
    if (!item || typeof item !== "object" || Array.isArray(item)) return null;
    const step = item as Record<string, unknown>;
    if (Object.keys(step).some((key) => !["key", "name", "capability", "dependsOn"].includes(key)) ||
        typeof step.key !== "string" || !/^[a-z][a-z0-9-]{0,39}$/.test(step.key) ||
        typeof step.name !== "string" || !step.name.trim() || step.name.length > 160 ||
        typeof step.capability !== "string" || !Object.hasOwn(capabilityTargets, step.capability) ||
        !Array.isArray(step.dependsOn) || step.dependsOn.length > 7 ||
        !step.dependsOn.every((key) => typeof key === "string") || new Set(step.dependsOn).size !== step.dependsOn.length) return null;
    steps.push({ key: step.key, name: step.name.trim(), capability: step.capability as ProjectCapability, dependsOn: step.dependsOn as string[] });
  }
  const byKey = new Map(steps.map((step) => [step.key, step]));
  if (byKey.size !== steps.length || steps.some((step) => step.dependsOn.some((key) => !byKey.has(key) || key === step.key))) return null;
  const visiting = new Set<string>(), done = new Set<string>();
  function visit(key: string): boolean {
    if (visiting.has(key)) return false;
    if (done.has(key)) return true;
    visiting.add(key);
    if (!byKey.get(key)!.dependsOn.every(visit)) return false;
    visiting.delete(key);
    done.add(key);
    return true;
  }
  if (!steps.every((step) => visit(step.key))) return null;
  return { name: input.name.trim(), module: input.module, steps };
}

/** A bounded investigation ends after analysis. Both steps still require Governor review. */
export function investigationPlan(name: string, module: string): ProjectPlan {
  return { name, module, steps: [
    { key: "research", name: `Research ${name}`, capability: "research", dependsOn: [] },
    { key: "analysis", name: `Analyze ${name}`, capability: "analysis", dependsOn: ["research"] },
  ] };
}

/** Ordinary project graph: no additional execution privileges or provider routes. */
export function miiPlan(name: string, module: string): ProjectPlan {
  return { name, module, steps: [
    { key: "research", name: `Research ${name}`, capability: "research", dependsOn: [] },
    { key: "dependencies", name: "Map dependencies, owners and unverified interfaces from the evidence", capability: "analysis", dependsOn: ["research"] },
    { key: "continuity", name: "Draft incident, recovery and verification criteria; flag missing evidence", capability: "writing", dependsOn: ["research"] },
    { key: "readiness", name: "Assess readiness against the evidence and both plans; identify blockers and required approvals", capability: "review", dependsOn: ["research", "dependencies", "continuity"] },
  ] };
}
