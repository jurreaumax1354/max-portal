import type { SyncStorage } from "../../../../max-core/storage/index.js";
import { ProvenanceRecorder } from "../../../../max-core/provenance/ProvenanceRecorder.js";
import type { ProvenanceReplay } from "../../../../max-core/provenance/ProvenanceTypes.js";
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
  factories: RecoveryFactories, replay: ProvenanceReplay<T>) {
  const key = scopeKey(scope);
  await storage.recover();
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
  if (!recorder.verify(scope.projectId, replay).valid) throw new Error("Checkpoint replay failed");
  const kernel = await restoreRuntimeSnapshot(saved.snapshot, factories);
  return { kernel, recorder };
}
