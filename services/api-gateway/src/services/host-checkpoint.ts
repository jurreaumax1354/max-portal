import { copyJson, stableJson } from "../../../../max-core/state/value.js";
import type { SyncStorage } from "../../../../max-core/storage/index.js";
import { ProvenanceRecorder } from "../../../../max-core/provenance/ProvenanceRecorder.js";
import type { ProvenanceEvent } from "../../../../max-core/provenance/ProvenanceEvent.js";
import type { Kernel } from "../../../../max-core/runtime/index.js";
import { captureRuntimeSnapshot, restoreRuntimeSnapshot, type RecoveryFactories } from "../../../../max-core/runtime/recovery/RecoveryPolicy.js";

// Host-only: one isolated kernel per scope. The owner retains the approved digest
// outside the store. Neither selecting the latest checkpoint nor starting work is automatic.
type Scope = { ownerId: string; projectId: string; icvId: string };
function scopeKey({ ownerId, projectId, icvId }: Scope) {
  if (![ownerId, projectId, icvId].every(id => id.trim())) throw new Error("Missing checkpoint identity");
  return JSON.stringify([ownerId, projectId, icvId]);
}
async function digest(text: string) {
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, "0")).join("");
}

export async function saveHostCheckpoint(storage: SyncStorage, scope: Scope, kernel: Kernel, recorder: ProvenanceRecorder) {
  const key = scopeKey(scope);
  const snapshot = captureRuntimeSnapshot(kernel);
  const events = recorder.list();
  if (snapshot.icvs.length !== 1 || snapshot.icvs[0]?.id !== scope.icvId ||
      events.some(event => event.entityId !== scope.projectId || event.source !== scope.icvId) ||
      !recorder.verify(scope.projectId, () => undefined).valid) throw new Error("Incomplete or mixed checkpoint");
  const text = JSON.stringify({ key, snapshot, events });
  const receipt = await digest(text);
  const address = `kernel:${key}:${receipt}`;
  await storage.set(address, text);
  await storage.sync();
  if (await storage.get(address) !== text) throw new Error("Checkpoint not acknowledged");
  return receipt;
}

export async function recoverHostCheckpoint<T>(storage: SyncStorage, scope: Scope, receipt: string,
  factories: RecoveryFactories, replay: (state: T | undefined, event: ProvenanceEvent) => T | Promise<T>,
  authorize?: () => Promise<void>) {
  await authorize?.();
  const key = scopeKey(scope);
  await storage.recover();
  await authorize?.();
  const text = await storage.get(`kernel:${key}:${receipt}`);
  if (typeof text !== "string" || await digest(text) !== receipt) throw new Error("Missing or altered checkpoint");
  const saved = JSON.parse(text);
  if (saved.key !== key || saved.snapshot.icvs.length !== 1 || saved.snapshot.icvs[0].id !== scope.icvId)
    throw new Error("Checkpoint identity mismatch");
  const recorder = new ProvenanceRecorder();
  for (const event of saved.events) {
    if (event.entityId !== scope.projectId || event.source !== scope.icvId) throw new Error("Checkpoint scope mismatch");
    recorder.record(event);
  }
  // Establish complete lineage before exposing even the first event to the comparator.
  if (!recorder.verify(scope.projectId, () => undefined).valid) throw new Error("Checkpoint replay failed");
  let state: T | undefined;
  for (const event of recorder.list()) {
    await authorize?.();
    try {
      state = await replay(state, event);
    } catch (cause) {
      throw new Error("Checkpoint replay failed", { cause });
    }
  }
  await authorize?.();
  // Stateless journals may use an arbitrary replay accumulator. For a stateful ICV,
  // the independent reducer must produce its complete JSON state, not a success flag.
  const descriptor = saved.snapshot.icvs[0];
  const stateful = Object.hasOwn(descriptor, "state");
  const expected = stateful && state !== undefined ? stableJson(copyJson(state)) : undefined;
  if (stateful && (expected === undefined || stableJson(descriptor.state) !== expected))
    throw new Error("Checkpoint terminal state disagrees with replay");

  const kernel = await restoreRuntimeSnapshot(saved.snapshot, factories);
  await authorize?.();
  const restored = captureRuntimeSnapshot(kernel).icvs[0];
  if (!restored || restored.status.state !== "STOPPED" || kernel.running ||
      Object.hasOwn(restored, "state") !== stateful || (stateful && stableJson(restored.state) !== expected))
    throw new Error("Restored terminal state disagrees with replay");
  return { kernel, recorder };
}
