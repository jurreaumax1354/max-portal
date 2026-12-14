import type { ProvenanceRecorder } from "../../../../max-core/provenance/ProvenanceRecorder.js";

/** The host is responsible for ownership, authorization and durability. */
export function provenanceEventServices(recorder: ProvenanceRecorder) {
  return {
    provenanceEvents: {
      async list() { return recorder.list(); },
      async get(id: string) { return recorder.get(id) ?? null; },
    },
  };
}

/** This binding accepts project events sourced by the selected ICV only. */
export function scopedProvenanceReads(
  recorder: ProvenanceRecorder, projectId: string, icvId: string, authorize: () => Promise<void>,
) {
  const list = async () => {
    await authorize();
    const visible = new Set<string>();
    return recorder.list(projectId).filter((event) => {
      // Never expose references to another scope, including through a dependent event.
      if (event.entityId !== projectId || event.source !== icvId ||
          !event.dependencies.every((id) => visible.has(id))) return false;
      visible.add(event.id);
      return true;
    });
  };
  return {
    provenanceEvents: {
      list,
      async get(id: string) { return (await list()).find((event) => event.id === id) ?? null; },
    },
  };
}
