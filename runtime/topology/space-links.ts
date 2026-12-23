import moduleIndex from "../../registries/modules/index.json";
import sports from "../../registries/modules/max-sport.json";
import icvIndex from "../../registries/icvs/index.json";
import research from "../../registries/icvs/research-icv.json";
import workflow from "../../registries/workflows/report-generation.json";
import topology from "../../registries/topology/topology.json";
import { validateTopology } from "./validate.js";

/** Inspect local declaration references only. An indexed ID does not establish runtime availability. */
export function checkSpaceLinks(modules = moduleIndex.modules, icvs = icvIndex.icvs) {
  validateTopology(topology);
  const moduleIds = new Set(modules);
  const icvIds = new Set(icvs);
  if (moduleIds.size !== modules.length || icvIds.size !== icvs.length ||
      sports.aliases.some(alias => moduleIds.has(alias))) {
    throw new Error("Duplicate or ambiguous registry identity");
  }
  const links: { source: string; relation: string; target: string; indexed: boolean }[] = [];
  function link(source: string, relation: string, id: string, registry: Set<string>) {
    const target = registry === moduleIds && sports.aliases.includes(id) ? sports.id : id;
    links.push({ source, relation, target, indexed: registry.has(target) });
  }
  for (const node of topology.nodes) link("topology", "node", node.id, moduleIds);
  for (const id of sports.dependencies) link(sports.id, "depends_on", id, moduleIds);
  for (const id of sports.governedBy) link(sports.id, "governed_by", id, moduleIds);
  for (const id of sports.eligibleICVs) link(sports.id, "eligible_icv", id, icvIds);
  link(research.id, "supervisor", research.supervisor, moduleIds);
  for (const id of workflow.sequence) link(workflow.id, "step", id, icvIds);
  return { links, unresolved: links.filter(link => !link.indexed) };
}
