import { env } from "cloudflare:test";
import { describe, it, expect } from "vitest";
import {
  D1SyncStore,
  DurableObjectSync,
  SyncStorage,
  MemoryStorage,
} from "../../../max-core/index.js";

const bindings = env as unknown as { DB: D1Database; MAX_CORE_SCHEMA: string };

describe("MAX-CORE D1 integration", () => {
  it("commits sync batches, resolves conflicts, isolates scopes and restores tombstones", async () => {
    await bindings.DB.prepare(bindings.MAX_CORE_SCHEMA).run();
    const durable = new DurableObjectSync(
      new D1SyncStore(bindings.DB, "test-core"),
    );
    const a = new SyncStorage(new MemoryStorage(), durable, "a");
    const b = new SyncStorage(new MemoryStorage(), durable, "b");
    await a.set("key", { count: 1 });
    await b.set("key", { count: 2 });
    await b.sync();
    await a.sync();
    expect(await a.get("key")).toEqual({ count: 2 });
    await a.remove("key");
    await a.sync();
    await b.sync();
    expect(await b.get("key")).toBeUndefined();
    const restarted = new SyncStorage(
      new MemoryStorage(),
      new DurableObjectSync(new D1SyncStore(bindings.DB, "test-core")),
      "c",
    );
    await restarted.recover();
    expect(await restarted.get("key")).toBeUndefined();
    expect(
      await new D1SyncStore(bindings.DB, "different-scope").exchange([]),
    ).toEqual([]);
  });
});

it("recovers a witnessed ICV checkpoint from local D1 without dispatching work", async () => {
  const { saveHostCheckpoint, recoverHostCheckpoint } = await import("../../../services/api-gateway/src/services/host-checkpoint");
  const { Kernel } = await import("../../../max-core/runtime/index");
  const { ProvenanceRecorder } = await import("../../../max-core/provenance/ProvenanceRecorder");
  await bindings.DB.prepare(bindings.MAX_CORE_SCHEMA).run();
  const storage = () => new SyncStorage(new MemoryStorage(),
    new DurableObjectSync(new D1SyncStore(bindings.DB, "host-test")), crypto.randomUUID());
  const scope = { projectId: "orchid", ownerId: "owner", icvId: "analysis-icv" };
  const kernel = new Kernel();
  const factory = () => ({ id: scope.icvId, name: "Analysis", async initialize() { throw new Error("unexpected start"); },
    async execute() { throw new Error("unexpected dispatch"); }, async shutdown() {} });
  kernel.icvs.register(factory());
  const factories = { icvs: new Map([[scope.icvId, factory]]), objects: new Map() };
  const journal = new ProvenanceRecorder();
  const event = { id: "first", entityId: scope.projectId, source: scope.icvId, type: "sum", timestamp: 1,
    dependencies: [], version: "1", payload: { add: 4, result: 4 } };
  journal.record(event);
  journal.record({ ...event, id: "second", dependencies: [event.id], timestamp: 2, payload: { add: 3, result: 7 } });
  const receipt = await saveHostCheckpoint(storage(), scope, kernel, journal);
  const recover = (projectId: string, digest: string, offset = 0) => recoverHostCheckpoint<number>(storage(),
    { ...scope, projectId }, digest, factories, (total, entry) => {
      const { add, result } = entry.payload as { add: number; result: number };
      const next = (total ?? offset) + add;
      if (next !== result) throw new Error("unexpected output");
      return next;
    });
  const visited: string[] = [];
  await expect(recoverHostCheckpoint<number>(storage(), scope, receipt, factories, async (_, entry) => {
    visited.push(entry.id);
    await Promise.resolve();
    throw new Error("delayed mismatch");
  })).rejects.toThrow("replay failed");
  expect(visited).toEqual(["first"]);
  const awaited = await recoverHostCheckpoint<number>(storage(), scope, receipt, factories, async (sum = 0, entry) => {
    const { add, result } = entry.payload as { add: number; result: number };
    await Promise.resolve();
    if (sum + add !== result) throw new Error("divergence");
    return sum + add;
  });
  expect(awaited.kernel.running).toBe(false);
  expect(awaited.recorder.list()).toEqual(journal.list());
  const incomplete = new ProvenanceRecorder();
  incomplete.record({ ...event, dependencies: ["absent"] });
  await expect(saveHostCheckpoint(storage(), scope, kernel, incomplete)).rejects.toThrow("Incomplete");
  const restored = await recover(scope.projectId, receipt);
  expect(restored.kernel.runtime.status(scope.icvId).state).toBe("STOPPED");
  expect(restored.recorder.list()).toEqual(journal.list());
  await expect(recover("iris", receipt)).rejects.toThrow("Missing or altered");
  await expect(recover(scope.projectId, receipt, 1)).rejects.toThrow("replay failed");
  journal.record({ ...event, id: "third", source: "other", dependencies: ["second"] });
  await expect(saveHostCheckpoint(storage(), scope, kernel, journal)).rejects.toThrow("mixed checkpoint");
  await bindings.DB.prepare("UPDATE max_core_records SET value='\"altered\"' WHERE scope='host-test'").run();
  await expect(recover(scope.projectId, receipt)).rejects.toThrow("Missing or altered");
});
