import { IDBFactory } from "fake-indexeddb";
import { expect, it } from "vitest";
import { IndexedDBStorage } from "../../../../../max-core/storage/indexeddb";
import { parseProjectPlan } from "../../../../../icvs/project-plan";
import {
  interpretObjective,
  needsClarification,
  objectivePlan,
  researchNeed,
} from "../../../../../portal-os/operations-objective";
import {
  compareLocally,
  operationJournal,
  validateComparison,
} from "../../bemax/routing/operations-journal";

it.each([
  ["I want to investigate a new scientific possibility.", "research", true],
  [
    "Let's explore whether ice crystals align in a low-voltage field",
    "research",
    false,
  ],
  [
    "I would like to evaluate customer demand for a music practice log",
    "commercial",
    false,
  ],
  [
    "Can we design an offline editor for soil observations?",
    "development",
    false,
  ],
  [
    "Instead, let's research how visitors discover museum captions",
    "research",
    false,
  ],
] as const)("plans %s as a draft", (prompt, kind, incomplete) => {
  const req = interpretObjective(prompt);
  expect(req?.type).toBe("propose");
  if (req?.type !== "propose") throw Error("No objective");
  expect(req.objective.kind).toBe(kind);
  expect(needsClarification(req.objective)).toBe(incomplete);
  expect(req.redirect).toBe(prompt.startsWith("Instead"));
  const plan = objectivePlan(req.objective);
  expect(parseProjectPlan(plan)).toEqual(plan);
  expect(plan.steps.map((s) => [s.capability, s.dependsOn])).toEqual([
    ["research", []],
    ["research", []],
    ["analysis", ["context", "evidence"]],
  ]);
  if (kind === "development")
    expect(researchNeed(req.objective)).toMatch(/repository/);
});

it.each([
  "I approve",
  "deploy production",
  "investigate MAX-SPORTS commercial readiness",
  "I want to assess MAX-GAMES streams",
])("does not turn %s into a new objective", (text) => {
  expect(interpretObjective(text)).toBeNull();
});

it("reopens separate objectives across storage connections and excludes another actor", async () => {
  const db = new IDBFactory();
  // Workerd lacks Web Locks. Emulate an exclusive lock while exercising real adapter transactions.
  let tail: Promise<unknown> = Promise.resolve();
  const request = (_name: string, callback: () => Promise<unknown>) => {
    const result = tail.then(callback);
    tail = result.catch(() => {});
    return result;
  };
  const open = (actor: string) =>
    operationJournal(actor, new IndexedDBStorage(db), { request } as Pick<
      LockManager,
      "request"
    >);
  const first = {
    id: "first",
    goal: "Assess a tidal marker",
    kind: "research" as const,
  };
  const second = {
    ...first,
    id: "second",
    goal: "Plan a measuring jig",
    supersedes: first.id,
  };
  await Promise.all([
    open("owner").change((rows) => [...rows, first]),
    open("owner").change((rows) => [...rows, second]),
  ]);
  await expect(
    open("owner").change(() => {
      throw Error("Interrupted");
    }),
  ).rejects.toThrow("Interrupted");
  expect(await open("owner").read()).toEqual([first, second]);
  expect(await open("other").read()).toEqual([]);
  expect(interpretObjective("Resume my saved objectives")?.type).toBe("resume");
});

it("refuses operator execution and rejects corrupted or reordered comparison evidence", () => {
  expect(() => compareLocally("Operator")).toThrow("Governor");
  const comparison = compareLocally("Governor");
  expect(validateComparison(comparison)).toBe(true);
  expect(
    validateComparison([
      { ...comparison[0], a: comparison[0].a + 1 },
      comparison[1],
    ]),
  ).toBe(false);
  expect(validateComparison([...comparison].reverse())).toBe(false);
  expect(
    validateComparison([
      { ...comparison[0], model: "observation" },
      comparison[1],
    ]),
  ).toBe(false);
});
