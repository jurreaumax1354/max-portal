import { IndexedDBStorage } from "../../../../../max-core/storage/indexeddb";
import type { Json } from "../../../../../max-core/contracts";
import { validProjectRef } from "../../../../../icvs/project-plan";
import type { FoundationObjective } from "../../../../../portal-os/foundation-plan";
import {
  validatePlan,
  type Plan,
} from "../../../../../icvs/foundation/contracts";
import { modes, previewMode } from "../../components/max-sim/modes";
import { verifyScenario } from "../../../../../portal-os/operations-reality";

export type Receipt = {
  mode: string;
  model: "max-sim-what-if@1.0.0";
  a: number;
  b: number;
};
export type Operation = FoundationObjective & {
  id: string;
  supersedes?: string;
  plan?: Plan;
  project?: string;
  comparison?: Receipt[];
};
const kinds = [
  "research",
  "commercial",
  "development",
  "math",
  "simulation",
  "sports",
];

export function parseJournal(value: unknown): Operation[] {
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.length > 12)
    throw Error("Saved objectives are unreadable.");
  const ids = new Set<string>();
  for (const row of value) {
    if (
      !row ||
      !validProjectRef(row.id) ||
      ids.has(row.id) ||
      !kinds.includes(row.kind) ||
      typeof row.goal !== "string" ||
      !row.goal.trim() ||
      row.goal.length > 100 ||
      (row.project !== undefined && !validProjectRef(row.project)) ||
      (row.supersedes !== undefined && !validProjectRef(row.supersedes))
    )
      throw Error("Saved objectives are unreadable.");
    if (
      row.plan !== undefined &&
      (validatePlan(row.plan).id !== row.id || row.plan.objective !== row.goal)
    )
      throw Error("Saved plan does not match its objective.");
    ids.add(row.id);
  }
  return value;
}

export function validateComparison(rows: unknown): rows is Receipt[] {
  if (!Array.isArray(rows) || rows.length !== modes.length) return false;
  return modes.every((mode, index) => {
    const r = rows[index];
    return (
      r?.mode === mode.id &&
      r.model === "max-sim-what-if@1.0.0" &&
      verifyScenario({
        ...mode,
        trials: 1000,
        seed: 17,
        replayVerified: true,
        successesA: r.a,
        successesB: r.b,
      })
    );
  });
}

export function compareLocally(role: string): Receipt[] {
  const results = modes.map(({ id }) => {
    const run = previewMode(role, id);
    if (!verifyScenario(run))
      throw Error("MAX-REALITY rejected this comparison.");
    return {
      mode: id,
      model: "max-sim-what-if@1.0.0" as const,
      a: run.successesA,
      b: run.successesB,
    };
  });
  return results;
}

export function operationJournal(
  actor: string,
  storage = new IndexedDBStorage(indexedDB),
  locks: Pick<LockManager, "request"> | undefined = navigator.locks,
) {
  const key = "intelligence-operations/v1/" + encodeURIComponent(actor);
  const read = async () => parseJournal(await storage.get(key));
  return {
    read,
    change: async (
      update: (rows: Operation[]) => Operation[] | Promise<Operation[]>,
    ) => {
      if (!locks)
        throw Error(
          "This browser cannot safely save concurrent objective changes.",
        );
      return locks.request(key, async () => {
        const next = parseJournal(await update(await read()));
        await storage.set(key, next as Json);
        return next;
      });
    },
  };
}
