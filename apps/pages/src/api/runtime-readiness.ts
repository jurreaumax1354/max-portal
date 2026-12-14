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
export function provenanceList(value: unknown) {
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
    return { id, type, entityId };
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
