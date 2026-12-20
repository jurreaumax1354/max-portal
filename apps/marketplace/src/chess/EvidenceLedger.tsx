import { useState } from "react";
import type { Observation } from "./events";

const layers = {
  fact: "Board facts",
  calculation: "Board calculations",
  candidate: "Research hypotheses",
  experimental: "Behaviour indicators",
  narrative: "Narrative",
} satisfies Record<Observation["kind"], string>;

// Display the same evidence that Render Desk exports. This panel never writes
// to the game or infers a player's identity from a match record.
export default function EvidenceLedger({ observations, ply }: {
  observations: readonly Observation[];
  ply: number;
}) {
  const [layer, setLayer] = useState<Observation["kind"]>("fact");
  const selected = observations.filter(observation => observation.kind === layer);
  return <details className="flow-evidence">
    <summary>MAX-FLOW · Evidence by layer</summary>
    <p>Inspect ply {ply}. Weighted attacks describe board geometry. No engine evaluation is available in this view.</p>
    <label>Evidence layer
      <select value={layer} onChange={event => {
        const kind = event.currentTarget.value;
        if (Object.hasOwn(layers, kind)) setLayer(kind as Observation["kind"]);
      }}>
        {Object.entries(layers).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
      </select>
    </label>
    <div role="status">
      {selected.length ? <ul>{selected.map((observation, i) =>
        <li key={i}>{observation.text}{observation.counterevidence && <p>Limit: {observation.counterevidence}</p>}</li>
      )}</ul> : <p>No {layers[layer].toLowerCase()} recorded at this ply.</p>}
    </div>
  </details>;
}
