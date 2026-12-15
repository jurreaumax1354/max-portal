// Validate only the two existing staff reads. Never expose event payloads in diagnostics.
type Row = Record<string, unknown>;
const text = (value: unknown): value is string => typeof value === "string" && !!value.trim();
const time = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value) && value >= 0;
function rows(value: unknown): Row[] {
  const seen = new Set<string>();
  if (!Array.isArray(value)) throw new Error("Expected a service list.");
  for (const row of value) {
    if (!text(row?.id) || seen.has(row.id)) throw new Error("Missing or duplicate service identity.");
    seen.add(row.id);
  }
  return value;
}
export function runtimeList(value: unknown) {
  return rows(value).map(({ id, name, state, updatedAt }) => {
    if (
      !text(id) ||
      !text(name) ||
      !text(state) ||
      !["CREATED", "RUNNING", "STOPPED", "FAILED"].includes(state) ||
      !time(updatedAt)
    )
      throw new Error("Invalid host runtime status.");
    return { id, name, state, updatedAt };
  });
}
export function scopedHistory(value: unknown) {
  const prior = new Set<string>();
  const last = new Map<string, string>();
  return rows(value).map(({ id, type, entityId, source, version, timestamp, dependencies }) => {
    if (
      !text(id) ||
      !text(type) ||
      !text(entityId) ||
      !text(source) ||
      !text(version) ||
      !time(timestamp) ||
      !Array.isArray(dependencies)
    )
      throw new Error("Incomplete provenance metadata.");
    if (new Set(dependencies).size !== dependencies.length || dependencies.some((key) => !prior.has(key)))
      throw new Error("Invalid dependency order or duplicate link. Ask the host owner for the complete ordered history.");
    const previous = last.get(entityId);
    if (previous !== undefined && !dependencies.includes(previous))
      throw new Error("Missing dependency on the previous event for this entity. Ask the host owner to check lineage.");
    prior.add(id);
    last.set(entityId, id);
    return { id, type, entityId, source };
  });
}

/** A stopped snapshot and a running host both answer GET. Neither proves a task ran. */
export function runtimeSummary(units: ReturnType<typeof runtimeList>) {
  const running = units.filter((unit) => unit.state === "RUNNING").length;
  const created = units.filter((unit) => unit.state === "CREATED").length;
  const failed = units.filter((unit) => unit.state === "FAILED").length;
  const stopped = units.filter((unit) => unit.state === "STOPPED").length;
  return `${running} of ${units.length} running. Execution readiness is unverified.` +
    (created ? ` ${created} created but not started.` : "") +
    (stopped + failed ? ` ${stopped + failed} stopped or failed (${stopped} stopped, ${failed} failed).` : "") +
    (stopped ? " Restored units also report STOPPED. Confirm identity and state with the host owner before resuming." : "") +
    (failed ? " Ask the host owner to investigate failures before retrying." : "");
}

export function provenanceSummary(events: ReturnType<typeof provenanceList>) {
  const entities = new Set(events.map(event => event.entityId)).size;
  const links = events.length - entities;
  return `History read succeeded. Events: ${events.length}. Entities: ${entities}. ` +
    (links ? `Same-entity predecessor links checked: ${links}. ` : "No same-entity predecessor links to check. ") +
    "Replay and durability are unverified.";
}

export function provenanceList(value: unknown) {
  return scopedHistory(value).map(({ id, type, entityId }) => ({ id, type, entityId }));
}

// A trusted composition may supply the current Governor's independently checked
// run evidence. Never deserialize this from list payloads, query strings or storage.
export type RunEvidence = {
  ownerId: string;
  projectId: string;
  icvId: string;
  eventIds: readonly string[];
  expiresAt: number;
  // Provided by the session-bound evidence owner, never a browser token.
  isCurrent: () => boolean;
  execution: "completed" | "unavailable";
  checkpoint: "unavailable" | "unverified" | "durable";
  receipt: string;
  replayReceipt?: string;
  witnessReceipt?: string;
};

export function hostFailure(status?: number, code?: string) {
  if (status === 401) return "Authentication rejected. Sign in again.";
  if (status === 403) return "Authorization rejected. Check project access with the Governor.";
  if (status === 404) return "Resource unavailable or outside your scope.";
  if (status === 503 && code === "UNCONFIGURED") return "unconfigured";
  if (status === 503) return "unavailable";
  return "Host read failed. Retry to refresh status.";
}

type Read<T> = { data?: T | "unavailable" | "unconfigured"; error?: string; loading: boolean; refreshing: boolean };

export function hostPreflight(runtime: Read<ReturnType<typeof runtimeList>>,
  history: Read<ReturnType<typeof scopedHistory>>, ownerId: string, run?: RunEvidence) {
  for (const status of [401, 403, 404]) {
    const message = hostFailure(status);
    if (runtime.error === message || history.error === message) return message;
  }
  if (run) {
    try {
      if (!ownerId || run.ownerId !== ownerId || !Number.isFinite(run.expiresAt) ||
          run.expiresAt <= Date.now() || run.isCurrent() !== true) run = undefined;
    } catch {
      // Failure to confirm the session must not expose exception text or retain a verdict.
      run = undefined;
    }
  }
  if (runtime.error) return "Runtime unavailable. Check the host connection and response.";
  if (runtime.data === "unconfigured") return "Host not configured.";
  if (runtime.data === "unavailable") return run
    ? "Configured host unavailable." : "Host unavailable. Configuration unknown.";
  if (history.error || typeof history.data === "string") return "Provenance unavailable. Execution cannot be verified.";
  if (runtime.loading || history.loading || runtime.refreshing || history.refreshing || !runtime.data || !history.data)
    return "Checking host evidence…";
  const units = runtime.data, events = history.data;
  if (!units.some(unit => unit.state === "RUNNING")) return "Runtime reachable. ICV execution unavailable.";
  if (!events.length) return "Provenance unavailable. No execution history returned.";
  if (!run || units.length !== 1 || units[0]?.id !== run.icvId)
    return "Runtime reachable. ICV execution unverified.";
  if (run.execution !== "completed") return "Runtime reachable. ICV execution unavailable.";
  if (!Array.isArray(run.eventIds) || events.length !== run.eventIds.length || events.some((event, index) =>
      event.source !== run.icvId || event.entityId !== run.projectId || event.id !== run.eventIds[index])) return "Execution reported. Provenance incomplete.";
  if (run.checkpoint === "unavailable") return "Checkpoint storage unavailable.";
  if (run.checkpoint !== "durable" || typeof run.receipt !== "string" || !/^[a-f0-9]{64}$/.test(run.receipt) || run.replayReceipt !== run.receipt)
    return "Recovery verification incomplete.";
  if (run.witnessReceipt === undefined) return "Runtime operational. Independent witness outstanding.";
  return run.witnessReceipt === run.receipt ? "Operational readiness fully verified for the witnessed run."
    : "Recovery verification incomplete. Witness receipt differs.";
}
