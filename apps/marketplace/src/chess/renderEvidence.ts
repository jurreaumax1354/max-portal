import { replayPgn } from "./replayArchive";
import type { direct } from "./director";

/** Fingerprint the recorded move sequence, not commentary or a viewer's replay cursor. */
export async function renderEvidence(events: ReturnType<typeof direct>, selectedPly: number) {
  if (!events.length) throw Error("No recorded moves");
  if (!Number.isInteger(selectedPly) || selectedPly < 0 || selectedPly > events.length)
    throw Error("Replay cursor outside the recorded game");
  // Snapshot before the asynchronous digest so later UI changes cannot
  // separate the exported evidence from the sequence that was verified.
  events = structuredClone(events);
  replayPgn(events);
  const initial = events[0].before;
  const sequence = JSON.stringify([initial, events.map(({ san, after }) => [san, after])]);
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(sequence));
  const fingerprint = Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, "0")).join("");
  return {
    format: "max-chess/render/1",
    scope: { from: initial, throughPly: events.length, to: events.at(-1)!.after },
    evidence: "Derived from recorded moves. Weighted pressure and candidate pivots are heuristics.",
    provenance: {
      classification: "unofficial-analysis",
      scope: "full-record",
      selectedPly,
      method: "max-chess/render/1",
      fingerprintMethod: "SHA-256 of UTF-8 JSON [starting FEN, [[SAN, resulting FEN], ...]]",
      moveRecordSha256: fingerprint,
    },
    events,
  };
}
