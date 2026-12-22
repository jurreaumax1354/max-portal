import { expect, it } from "vitest";
import { executeMiiGraph, executionStatus, namedDependencies, namedGraph, projectResults } from "../../icvs/mii-execution";
import { resolveSpace, type Space, type SpaceResult } from "../../icvs/mii";

const target = (name: string) => resolveSpace(name)!;
const success = { outcome: "passed" as const, evidence: "Synthetic check" };

function runGraph(roots: Space[], verify: (space: Space, parents: readonly SpaceResult[]) => Promise<SpaceResult["verification"]>) {
  return executeMiiGraph<Space, SpaceResult>(namedGraph(roots), namedDependencies,
    async (space, parents) => ({ space, verification: await verify(space, parents) }));
}

it("runs independent checks concurrently, within the bound, and verifies a shared prerequisite once", async () => {
  let release = () => {};
  const wait = new Promise<void>(resolve => { release = resolve; });
  const started: string[] = [];
  const completed: string[] = [];
  const roots = [target("MAX-SIM"), target("MAX-PHYSICS"), target("MAX-ONTOLOGY"), target("MAX-CHESS"), target("MAX-IDENTITY")];
  const run = runGraph(roots, async space => {
    started.push(space.id);
    await wait;
    completed.push(space.id);
    return success;
  });
  expect(started).toEqual(["MAX-CORE", "PORTAL-OS1", "MAX-CHESS", "MAX-IDENTITY"]);
  expect(completed).toEqual([]);
  release();
  const plan = await run;
  expect(plan.widestBatch).toBe(4);
  expect(plan.batches).toBeGreaterThanOrEqual(2);
  expect(started.filter(id => id === "MAX-CORE")).toHaveLength(1);
  expect(projectResults(roots[0]!, plan.completed).map(item => item.space.id))
    .toEqual(["MAX-CORE", "PORTAL-OS1", "MAX-SIM"]);
});

it("records a failed dependency and still runs independent observations", async () => {
  const roots = [target("MAX-SIM"), target("MAX-CHESS")];
  const plan = await runGraph(roots, async (space, prerequisites) => {
    if (space.id === "MAX-CORE") return { outcome: "failed", boundary: "runtime", evidence: "Fixture failure" };
    if (space.id === "MAX-SIM") {
      expect(prerequisites.map(item => item.verification.outcome)).toEqual(["failed", "passed"]);
    }
    return success;
  });
  expect(plan.completed.get("MAX-CORE")?.verification).toMatchObject({ outcome: "failed", boundary: "runtime" });
  expect(plan.completed.get("MAX-SIM")?.verification.outcome).toBe("passed");
  expect(plan.completed.get("MAX-CHESS")?.verification.outcome).toBe("passed");
  expect(executionStatus(projectResults(roots[0]!, plan.completed))).toMatchObject({ status: "partial", next: expect.stringContaining("failed") });
});

it("only marks a fully verified target with no outstanding requirements complete", () => {
  const space: Space = { ...target("MAX-CHESS"), delta: [] };
  expect(executionStatus([{ space, verification: success }]).status).toBe("complete");
  expect(executionStatus([{ space: target("MAX-CHESS"), verification: success }]).status).toBe("partial");
  expect(executionStatus([{ space, verification: { outcome: "blocked", evidence: "No approval" } }]).status).toBe("blocked");
});

it("starts a ready dependent while an unrelated check is still running", async () => {
  let releasePeer = () => {};
  let notifyReady = () => {};
  const peer = new Promise<void>(resolve => { releasePeer = resolve; });
  const ready = new Promise<void>(resolve => { notifyReady = resolve; });
  let peerFinished = false;
  const run = runGraph([target("MAX-CHESS"), target("MAX-PHYSICS")], async space => {
    if (space.id === "MAX-CHESS") {
      await peer;
      peerFinished = true;
    }
    if (space.id === "MAX-PHYSICS") notifyReady();
    return success;
  });
  try {
    await ready;
    expect(peerFinished).toBe(false);
  } finally {
    releasePeer();
  }
  expect((await run).completed.size).toBe(3);
});
