import { useState } from "react";
import { modes, previewMode } from "../../components/max-sim/modes";
import { useGovernor } from "../../layouts/GovernorLayout";
import { rolePolicy } from "../../security/RolePolicy";
import type { Reading } from "./capabilities";

export function World({ current }: { current: Reading }) {
  const { role } = useGovernor();
  const [pin, setPin] = useState<Reading>();
  return (
    <>
      <h3>BEEMAX World · local comparison</h3>
      <div className="vf-controls">
        <button onClick={() => setPin(current)}>Pin event</button>
        {pin && <button onClick={() => setPin(undefined)}>Clear pin</button>}
      </div>
      {pin && (
        <div aria-live="polite">
          <p>
            Pinned · {pin.source} · {pin.event}
          </p>
          <p>
            Now · {current.source} · {current.event}
          </p>
          <p>
            Derived state ·{" "}
            {pin.after === current.after ? "unchanged" : "different"}
          </p>
          <p>
            {pin.after} → {current.after}
          </p>
          <p>
            Relationships · {pin.relations} → {current.relations}
          </p>
        </div>
      )}
      {rolePolicy(role).canOperateSimulations ? (
        <Lab />
      ) : (
        <p>MAX-SIM previews require Governor access.</p>
      )}
    </>
  );
}

function Lab() {
  const { role } = useGovernor();
  const [runs, setRuns] = useState<
    Record<string, ReturnType<typeof previewMode>>
  >({});
  const [failed, setFailed] = useState(false);
  function run(id: string) {
    try {
      const result = previewMode(role, id);
      setRuns((previous) => ({ ...previous, [id]: result }));
      setFailed(false);
    } catch {
      setRuns({});
      setFailed(true);
    }
  }
  return (
    <details>
      <summary>MAX-SIM · compare synthetic scenarios</summary>
      <p>
        Independent of the selected event. Each trial uses one shared draw for A
        and B. These counts are simulations, not forecasts.
      </p>
      <div className="vf-controls">
        {modes.map(({ id, title }) => (
          <button key={id} onClick={() => run(id)}>
            {title}
          </button>
        ))}
        <button
          onClick={() => {
            setRuns({});
            setFailed(false);
          }}
        >
          Reset runs
        </button>
      </div>
      {failed && (
        <p role="alert">Simulation or replay failed. No result retained.</p>
      )}
      <div aria-live="polite">
        {Object.values(runs).map((r) => (
          <p key={r.id}>
            {r.title} · A ({r.chanceA}%) {r.successesA} vs B ({r.chanceB}%){" "}
            {r.successesB} successes in {r.trials} trials · seed {r.seed} ·
            replay matched
          </p>
        ))}
      </div>
    </details>
  );
}
