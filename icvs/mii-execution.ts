import { executionOrder, resolveSpace, type MiiRun, type Space, type SpaceResult } from "./mii.js";

const concurrency = 4;

/** One bounded scheduler for registered targets and snapshot requirement graphs.
 * Edges order execution; the caller decides whether a terminal result permits a dependent action. */
export async function executeMiiGraph<T, R>(
  nodes: ReadonlyMap<string, T>,
  dependencies: (node: T) => readonly string[],
  execute: (node: T, prerequisites: readonly R[]) => Promise<R>,
  existing: ReadonlyMap<string, R> = new Map(),
) {
  const finished = new Map(existing);
  const pending = new Map([...nodes].filter(([id]) => !finished.has(id)));
  let batches = 0, widestBatch = 0;
  const active = new Set<Promise<void>>();
  let failed = false;
  let failure: unknown;
  while (pending.size || active.size) {
    const ready = failed ? [] : [...pending].filter(([, node]) => dependencies(node).every(id => finished.has(id)))
      .slice(0, concurrency - active.size);
    if (ready.length) batches++;
    for (const [id, node] of ready) {
      pending.delete(id);
      const task = (async () => execute(node, dependencies(node).map(key => finished.get(key)!)))()
        .then(result => { finished.set(id, result); })
        .catch(error => { if (!failed) { failed = true; failure = error; } })
        .finally(() => { active.delete(task); });
      active.add(task);
    }
    widestBatch = Math.max(widestBatch, active.size);
    if (!active.size) {
      if (failed) throw failure;
      if (pending.size) throw new Error("No executable MII dependency order");
      break;
    }
    await Promise.race(active);
  }
  if (failed) throw failure;
  return { completed: new Map([...nodes.keys()].map(id => [id, finished.get(id)!])), batches, widestBatch };
}

export const namedDependencies = (space: Space) => space.dependencies.map(id => resolveSpace(id)?.id ?? id.toUpperCase());

export function namedGraph(roots: readonly Space[]) {
  const nodes = new Map<string, Space>();
  for (const root of roots) for (const space of executionOrder(root))
    if (!nodes.has(space.id)) nodes.set(space.id, space);
  return nodes;
}

export function executionStatus(results: readonly SpaceResult[]): Pick<MiiRun, "status" | "next"> {
  if (results.length && results.every(item => item.verification.outcome === "passed" && !item.space.delta.length))
    return { status: "complete", next: "All registered checks passed. Reconcile again when the source or environment changes." };
  return {
    status: results.some(item => item.verification.outcome === "passed") ? "partial" : "blocked",
    next: results.some(item => item.verification.outcome === "failed")
      ? "Restore the failed bound check, then run the same target with a new command key."
      : "All available checks have run. Resolve the recorded dependencies or approvals, then run this target again.",
  };
}

export function projectResults(root: Space, results: ReadonlyMap<string, SpaceResult>) {
  return executionOrder(root).map(space => {
    const result = results.get(space.id);
    if (!result) throw new Error("Incomplete MII execution");
    return result;
  });
}
