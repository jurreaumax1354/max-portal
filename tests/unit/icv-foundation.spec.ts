import { describe, expect, it } from "vitest";
import { IDBFactory } from "fake-indexeddb";
import { IndexedDBStorage } from "../../max-core/storage/indexeddb";
import type { Json } from "../../max-core/contracts";
import { discover } from "../../icvs/foundation/discovery";
import {
  fixtureCatalogue,
  fixtureScope,
  readFixture,
} from "../../icvs/foundation/fixtures";
import {
  fixtureInput,
  record,
  resume,
  type Checkpoint,
  type Event,
} from "../../icvs/foundation/coordination";
import {
  capabilities,
  validatePlan,
  type Plan,
} from "../../icvs/foundation/contracts";
import {
  foundationIntent,
  planObjective,
  type FoundationObjective,
} from "../../portal-os/foundation-plan";

const plan = validatePlan({
  id: "fixture-study",
  protocol: 1,
  objective: "Describe the distribution in a synthetic archive",
  steps: [
    {
      id: "collect",
      description: "Read frozen sample records",
      parents: [],
      needs: [
        { capability: "research.retrieve", version: 1, knowledge: ["sources"] },
        { capability: "data.read", version: 1, knowledge: ["records"] },
      ],
    },
    {
      id: "review",
      description: "Inspect the independently validated receipt",
      parents: ["collect"],
      needs: [
        {
          capability: "reality.verify",
          version: 1,
          knowledge: ["verification"],
        },
        { capability: "handoff.accept", version: 1, knowledge: [] },
      ],
    },
  ],
});
const base = (): Checkpoint => ({ version: 1, plan, events: [] });

describe("identity, mandate and independent readiness", () => {
  it("discovers two named units that satisfy the complete combination", () => {
    const results = discover(
      fixtureCatalogue(plan),
      plan,
      "collect",
      fixtureScope,
    );
    expect(
      results.map((c) => [c.unit.id, c.stage, c.bindings?.length]),
    ).toEqual([
      ["fixture-archive", "EXECUTABLE", 2],
      ["fixture-library", "EXECUTABLE", 2],
    ]);
  });
  it("does not combine partial capabilities from unrelated identities", () => {
    const cat = fixtureCatalogue(plan);
    cat.units[0].capabilities.pop();
    cat.units[1].capabilities.shift();
    expect(
      discover(cat, plan, "collect", fixtureScope).map((c) => c.stage),
    ).toEqual(["REGISTERED", "REGISTERED"]);
  });
  it("rejects unrelated purpose and insufficient permission despite active registration", () => {
    const cat = fixtureCatalogue(plan);
    const [archive, library] = cat.mandates.filter(
      (m) => m.step === "collect" && m.unit !== "fixture-review",
    );
    archive.purpose = "Other objective";
    library.permissions = [];
    const decisions = discover(cat, plan, "collect", fixtureScope);
    expect(decisions.map((c) => c.stage)).toEqual(["AVAILABLE", "AVAILABLE"]);
    expect(decisions.every((c) => !c.mandate)).toBe(true);
  });
  it("rejects an unavailable executor and a missing research binding separately", () => {
    const cat = fixtureCatalogue(plan);
    cat.readiness.find(
      (r) => r.binding === "fixture-archive:data.read",
    )!.ready = false;
    cat.bindings = cat.bindings.filter(
      (b) => b.id !== "fixture-library:research.retrieve",
    );
    const results = discover(cat, plan, "collect", fixtureScope);
    expect(results[0]).toMatchObject({
      stage: "QUALIFIED",
      reason: expect.stringContaining("readiness"),
    });
    expect(results[1]).toMatchObject({
      stage: "QUALIFIED",
      reason: expect.stringContaining("binding"),
    });
  });
  it("rejects missing modules, stale and self-attested health", () => {
    const cat = fixtureCatalogue(plan);
    const readiness = cat.readiness.find(
      (r) => r.binding === "fixture-archive:data.read",
    )!;
    readiness.observer = "fixture-record-reader";
    cat.observers.push(readiness.observer);
    cat.readiness.find(
      (r) => r.binding === "fixture-library:data.read",
    )!.expires = fixtureScope.now;
    expect(
      discover(cat, plan, "collect", fixtureScope).map((c) => c.stage),
    ).toEqual(["QUALIFIED", "QUALIFIED"]);
    cat.modules = [];
    expect(
      discover(cat, plan, "collect", fixtureScope).map((c) => c.reason),
    ).toEqual(Array(2).fill("Required MAX module is unavailable"));
  });
  it("does not reuse a mandate when the exact plan revision changes", () => {
    const cat = fixtureCatalogue(plan);
    const changed = structuredClone(plan);
    changed.steps[0].description = "Different operation under the same ID";
    expect(
      discover(cat, changed, "collect", fixtureScope).map((c) => c.stage),
    ).toEqual(["AVAILABLE", "AVAILABLE"]);
  });
  it("hides candidate records from non-governors", () => {
    expect(
      discover(fixtureCatalogue(plan), plan, "collect", {
        ...fixtureScope,
        role: "Operator",
      }),
    ).toEqual([]);
  });
  it("keeps even authorized trusted-local readiness distinct from executable", () => {
    const cat = fixtureCatalogue(plan);
    cat.units.forEach((u) => (u.environment = "trusted-local"));
    cat.mandates.forEach((m) => (m.environment = "trusted-local"));
    cat.bindings.forEach((b) => {
      b.environment = "trusted-local";
      b.trust = "reviewed-local";
      Object.assign(b, capabilities[b.capability]);
    });
    const scope = { ...fixtureScope, environment: "trusted-local" as const };
    expect(discover(cat, plan, "collect", scope).map((c) => c.stage)).toEqual([
      "AUTHORIZED",
      "AUTHORIZED",
    ]);
    expect(() =>
      record(
        base(),
        { kind: "assign", step: "collect", unit: "fixture-archive" },
        cat,
        scope,
      ),
    ).toThrow("synthetic");
    expect(() =>
      readFixture(
        {
          plan: plan.id,
          step: "collect",
          unit: "fixture-archive",
          attempt: 1,
          parents: [],
          bindings: [],
        },
        "trusted-local",
      ),
    ).toThrow("Fixture-only");
  });
});

describe("objective-specific obligation graphs", () => {
  it.each<[FoundationObjective["kind"], string, string[]]>([
    [
      "research",
      "How does shoreline shade affect salt marsh growth?",
      ["research.retrieve", "reality.verify"],
    ],
    [
      "commercial",
      "Assess demand from existing data for a community tool library",
      ["data.read", "workflow.plan", "reality.verify"],
    ],
    [
      "development",
      "Design an offline checklist from authorized code",
      ["local.inspect", "workflow.plan", "reality.verify"],
    ],
    [
      "math",
      "Under which assumptions do these operators commute?",
      ["math.reason", "reality.verify"],
    ],
    [
      "simulation",
      "Compare rainfall scenarios using provided data",
      ["data.read", "sim.run", "reality.verify"],
    ],
    [
      "sports",
      "Compare recorded NBA possession observations",
      ["data.read", "sports.analyze", "reality.verify"],
    ],
    [
      "research",
      "Investigate pressure changes in recorded data using equations and counterfactuals",
      ["data.read", "math.reason", "sim.run", "reality.verify"],
    ],
  ])("builds a different graph for %s", (kind, goal, capabilities) => {
    const draft = planObjective("test", { kind, goal });
    expect(
      draft.plan?.steps.flatMap((s) => s.needs.map((n) => n.capability)),
    ).toEqual(capabilities);
    expect(draft.plan && validatePlan(draft.plan)).toBeTruthy();
  });
  it("combines external evidence and local code as parallel roots only when requested", () => {
    const draft = planObjective("dev", {
      kind: "development",
      goal: "Design a parser that follows current standards",
    });
    expect(
      draft.plan?.steps
        .slice(0, 3)
        .map((s) => [s.needs[0].capability, s.parents]),
    ).toEqual([
      ["local.inspect", []],
      ["research.retrieve", []],
      ["workflow.plan", ["inspect", "research"]],
    ]);
    expect(
      planObjective("vague", {
        kind: "research",
        goal: "a new scientific possibility",
      }).plan,
    ).toBeUndefined();
    expect(
      foundationIntent("Instead, let's simulate queue length scenarios")
        ?.redirect,
    ).toBe(true);
    expect(
      foundationIntent("Can we derive the eigenvalue bounds?")?.objective.kind,
    ).toBe("math");
    expect(
      foundationIntent("Analyze MAX-SPORTS recorded rebounds")?.objective.kind,
    ).toBe("sports");
    expect(foundationIntent("I approve")).toBeNull();
  });
});

describe("supervised fixture coordination", () => {
  const cat = fixtureCatalogue(plan);
  const apply = (c: Checkpoint, action: Parameters<typeof record>[1]) =>
    record(c, action, cat, fixtureScope);
  function running() {
    return apply(
      apply(base(), {
        kind: "assign",
        step: "collect",
        unit: "fixture-archive",
      }),
      { kind: "start", step: "collect" },
    );
  }
  function verified() {
    const c = running();
    const receipt = readFixture(
      fixtureInput(c, "collect", cat, fixtureScope),
      "synthetic-local",
    );
    const finished = apply(c, { kind: "complete", step: "collect", receipt });
    expect(resume(finished, cat, fixtureScope).work.get("collect")?.stage).toBe(
      "COMPLETED",
    );
    expect(() =>
      apply(finished, {
        kind: "assign",
        step: "review",
        unit: "fixture-review",
      }),
    ).toThrow("not verified");
    return apply(finished, { kind: "verify", step: "collect" });
  }
  it("requires a verified parent and an exact handoff before a dependent start", () => {
    const c = apply(verified(), {
      kind: "assign",
      step: "review",
      unit: "fixture-review",
    });
    expect(() => apply(c, { kind: "start", step: "review" })).toThrow(
      "handoff",
    );
    expect(() =>
      apply(c, { kind: "handoff", step: "review", parents: ["wrong"] }),
    ).toThrow("references");
    const accepted = apply(c, {
      kind: "handoff",
      step: "review",
      parents: [plan.id + "/collect/1"],
    });
    const started = apply(accepted, { kind: "start", step: "review" });
    expect(fixtureInput(started, "review", cat, fixtureScope).parents).toEqual([
      plan.id + "/collect/1",
    ]);
  });
  it("records handoff failure without executing the dependent step", () => {
    const c = apply(verified(), {
      kind: "assign",
      step: "review",
      unit: "fixture-review",
    });
    const failed = apply(c, {
      kind: "fail",
      step: "review",
      reason: "handoff-failed",
    });
    expect(resume(failed, cat, fixtureScope).work.get("review")).toMatchObject({
      stage: "FAILED",
      reason: "handoff-failed",
    });
    expect(() => fixtureInput(failed, "review", cat, fixtureScope)).toThrow(
      "running",
    );
  });
  it("reassigns a failed step with a new attempt and rejects the stale receipt", () => {
    const first = running();
    const stale = readFixture(
      fixtureInput(first, "collect", cat, fixtureScope),
      "synthetic-local",
    );
    const failed = apply(first, {
      kind: "fail",
      step: "collect",
      reason: "failed-fixture",
    });
    const next = apply(
      apply(failed, {
        kind: "assign",
        step: "collect",
        unit: "fixture-library",
      }),
      { kind: "start", step: "collect" },
    );
    expect(fixtureInput(next, "collect", cat, fixtureScope)).toMatchObject({
      unit: "fixture-library",
      attempt: 2,
    });
    expect(() =>
      apply(
        apply(next, { kind: "complete", step: "collect", receipt: stale }),
        { kind: "verify", step: "collect" },
      ),
    ).toThrow("verification failed");
  });
  it("does not replay an interrupted effect on cold reopen; preserves previous state on redirection", async () => {
    const db = new IDBFactory();
    const original = new IndexedDBStorage(db);
    await original.set("checkpoint", running() as unknown as Json);
    await original.close();
    const reopened = new IndexedDBStorage(db);
    const c = (await reopened.get("checkpoint")) as unknown as Checkpoint;
    expect(resume(c, cat, fixtureScope).work.get("collect")).toMatchObject({
      stage: "RUNNING",
      attempt: 1,
    });
    expect(() => apply(c, { kind: "start", step: "collect" })).toThrow(
      "missing",
    );
    const interrupted = apply(c, {
      kind: "fail",
      step: "collect",
      reason: "interrupted",
    });
    expect(() =>
      apply(interrupted, {
        kind: "assign",
        step: "collect",
        unit: "fixture-library",
      }),
    ).toThrow("Reconcile interrupted");
    const redirected = apply(interrupted, {
      kind: "redirect",
      successor: "study2",
    });
    expect(resume(redirected, cat, fixtureScope).successor).toBe("study2");
    expect(() =>
      apply(redirected, {
        kind: "assign",
        step: "collect",
        unit: "fixture-archive",
      }),
    ).toThrow("superseded");
    await reopened.close();
  });
  it("rejects modified evidence, wrong attempt and reordered events", () => {
    const c = running();
    const receipt = readFixture(
      fixtureInput(c, "collect", cat, fixtureScope),
      "synthetic-local",
    );
    for (const bad of [
      { ...receipt, total: 9 },
      { ...receipt, attempt: 3 },
      { ...receipt, parents: ["false"] },
    ]) {
      expect(() =>
        apply(apply(c, { kind: "complete", step: "collect", receipt: bad }), {
          kind: "verify",
          step: "collect",
        }),
      ).toThrow("verification failed");
    }
    expect(() =>
      resume(
        { ...c, events: [...c.events].reverse() as Event[] },
        cat,
        fixtureScope,
      ),
    ).toThrow("reordered");
  });
});
