import type { ProvenanceRepository } from "./ProvenanceRepository.js";
import { copyJson } from "../state/value.js";
import type { ProvenanceEvent } from "./ProvenanceEvent.js";
import type { ProvenanceReplay, ProvenanceVerification } from "./ProvenanceTypes.js";

/** In-memory append-only event log. Verification does not assert cryptographic integrity. */
export class ProvenanceRecorder implements ProvenanceRepository {
  private readonly events: ProvenanceEvent[] = [];
  private readonly positions = new Map<string, number>();

  record(event: ProvenanceEvent): void {
    if (!event || [event.id, event.source, event.type, event.entityId, event.version]
      .some((value) => typeof value !== "string" || !value.trim()) ||
      !Number.isFinite(event.timestamp) || event.timestamp < 0 || !Array.isArray(event.dependencies) ||
      event.dependencies.some((id) => typeof id !== "string" || !id.trim()) ||
      new Set(event.dependencies).size !== event.dependencies.length)
      throw new TypeError("Invalid provenance event");
    if (this.positions.has(event.id)) throw new Error(`Duplicate provenance event: ${event.id}`);
    const snapshot = copyJson(event);
    this.positions.set(snapshot.id, this.events.length);
    this.events.push(snapshot);
  }
  get(id: string): ProvenanceEvent | undefined {
    const index = this.positions.get(id);
    return index === undefined ? undefined : copyJson(this.events[index]!);
  }
  list(entityId?: string): ProvenanceEvent[] {
    return this.events.filter((event) => entityId === undefined || event.entityId === entityId).map((event) => copyJson(event));
  }
  verify<T>(entityId: string, replay: ProvenanceReplay<T>): ProvenanceVerification {
    const relevant = this.events.filter((event) => event.entityId === entityId);
    if (!relevant.length) return { valid: false, divergence: 1, reason: "No provenance events" };

    let state: T | undefined;
    try {
      if (typeof replay !== "function") throw new Error("Replay function required");
      // Validate only reachable history, before delivering any payload to replay.
      // A dependency may be another entity whose own inputs are incomplete.
      const needed = new Set(relevant.map(event => event.id));
      for (let i = this.events.length - 1; i >= 0; i--) {
        const event = this.events[i]!;
        if (!needed.has(event.id)) continue;
        for (const id of event.dependencies) {
          const position = this.positions.get(id);
          if (position === undefined || position >= i) throw new Error(`Invalid dependency in ${event.id}`);
          needed.add(id);
        }
      }
      const last = new Map<string, string>();
      for (const event of this.events) {
        const previous = last.get(event.entityId);
        if (needed.has(event.id) && previous !== undefined && !event.dependencies.includes(previous))
          throw new Error(`Missing previous event dependency in ${event.id}`);
        last.set(event.entityId, event.id);
      }
      for (const event of relevant) {
        state = replay(state, copyJson(event));
        if (typeof (state as { then?: unknown } | null)?.then === "function") {
          // A rejected callback must not become an unhandled rejection after this sync call returns.
          void Promise.resolve(state).catch(() => undefined);
          throw new Error("Asynchronous replay requires an awaited verifier");
        }
      }
      return { valid: true, divergence: 0 };
    } catch (error) {
      return { valid: false, divergence: 1, reason: error instanceof Error ? error.message : "Replay failed" };
    }
  }
}
