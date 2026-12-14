import { useState, useEffect } from "react";
import type { Brief } from "../../../../../../services/sports-data/qualification/brief";

type Bookmark = {
  version: string;
  player: string;
  name: string;
  digest: string;
  game: string;
  seed: number;
  view?: {
    version: string;
    snapshot: string;
    simulation: string;
    investigation: string;
    periodOffset: number;
    windowIndex: number;
  };
};
const endpoint = "/api/sports/investigations";
export default function Notebook({
  b,
  index,
  choose,
  period,
  seek,
}: {
  b: Brief;
  index: number;
  choose: (i: number) => void;
  period: number;
  seek: (i: number) => void;
}) {
  const [name, label] = useState(""),
    [saved, list] = useState<Bookmark[]>([]),
    [message, status] = useState(""),
    [windowIndex, inspect] = useState(0);
  useEffect(() => {
    fetch(endpoint)
      .then((r) => {
        if (!r.ok) throw Error();
        return r.json();
      })
      .then(list)
      .catch(() => status("Library unavailable"));
  }, []);
  const player = b.players[index],
    view = b.investigation.windows[windowIndex],
    step = b.simulation.paired[period];
  return (
    <>
      <div className="strip21">
        <label>
          Research focus
          <select
            aria-label="Research focus"
            value={index}
            onChange={(e) => choose(+e.target.value)}
          >
            {b.players.map((p, i) => (
              <option key={p.id} value={i}>
                {p.team} · {p.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Saved investigations
          <select
            aria-label="Saved investigations"
            value=""
            onChange={(e) => {
              const item = saved[+e.target.value],
                i = b.players.findIndex((x) => x.id === item?.player);
              if (
                !item ||
                item.game !== b.game ||
                i < 0 ||
                item.digest !== b.source ||
                item.seed !== 42
              ) {
                status("Different snapshot or scenario. Inspect in Broadcast.");
                return;
              }
              if (item.version === "case-v2") {
                const v = item.view;
                const selectedPeriod = b.simulation.paired.findIndex(
                  (step) => step.offset === v?.periodOffset,
                );
                if (
                  !v ||
                  v.version !== "investigation-view-v1" ||
                  v.snapshot !== b.id ||
                  v.simulation !== b.simulation.digest ||
                  v.investigation !== b.investigation.id ||
                  selectedPeriod < 0 ||
                  !Number.isSafeInteger(v.windowIndex) ||
                  v.windowIndex < 0 ||
                  v.windowIndex >= b.investigation.windows.length
                ) {
                  status(
                    "Saved view is unavailable or incompatible with this evidence.",
                  );
                  return;
                }
                seek(selectedPeriod);
                inspect(v.windowIndex);
              } else if (item.version !== "case-v1") {
                status("Saved view version is unsupported.");
                return;
              }
              choose(i);
              label(item.name);
              status(
                "Reopened · " +
                  item.name +
                  (item.version === "case-v1"
                    ? " · player selection only"
                    : ""),
              );
            }}
          >
            <option value="" disabled>
              Open a selection
            </option>
            {saved.map(
              (v, i) =>
                v.game === b.game && (
                  <option key={i} value={i}>
                    {v.name}
                  </option>
                ),
            )}
          </select>
        </label>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            try {
              const r = await fetch(endpoint, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  name,
                  game: b.game,
                  player: player.id,
                  seed: 42,
                  digest: b.source,
                  view: {
                    version: "investigation-view-v1",
                    snapshot: b.id,
                    simulation: b.simulation.digest,
                    investigation: b.investigation.id,
                    periodOffset: step?.offset,
                    windowIndex,
                  },
                }),
              });
              if (!r.ok) throw Error();
              const v = await r.json();
              list((old) => [...old, v]);
              status("Saved · " + v.name);
            } catch {
              status("Unable to save. Check name, access or limit.");
            }
          }}
        >
          <input
            aria-label="Name investigation"
            placeholder="Name this view"
            maxLength={70}
            required
            value={name}
            onChange={(e) => label(e.target.value)}
          />
          <button disabled={!name.trim() || !step || !view}>Save view</button>
        </form>
      </div>
      {message && <p role="status">{message}</p>}
      <details className="lab21">
        <summary>Scenario lab · Compare periods and evidence windows</summary>
        <div className="split21">
          <div>
            <small>HOME : AWAY　/　SYNTHETIC SCORE EXPERIMENT</small>
            <div className="prompts">
              {b.simulation.paired.map((s, i) => (
                <button
                  key={s.offset}
                  aria-pressed={period === i}
                  onClick={() => seek(i)}
                >
                  Period {i + 1}
                </button>
              ))}
            </div>
            {step ? (
              <>
                <h3>
                  {step.base.join(" : ")} → {step.reply.join(" : ")}
                </h3>
                Paired → trailing-side response · {step.offset / 1000}s ·{" "}
                {step.cluster} · {step.unit}
                <details><summary>Scenario evidence</summary>
                  <p>Paired packet: {step.refs[0]}<br/>Response packet: {step.refs[1]}</p>
                  <p>Seed {b.simulation.config.seed} · {b.simulation.config.version} · {b.simulation.digest}</p>
                </details>
                <p>
                  {b.simulation.config.assumption}. No calibrated probabilities.
                </p>
              </>
            ) : (
              "Insufficient support"
            )}
          </div>
          <div>
            <small>RESTRICTION　/　COMMON SUPPORT</small>
            <select
              aria-label="Evidence window"
              onChange={(e) => inspect(+e.target.value)}
              value={windowIndex}
            >
              {b.investigation.windows.map((w, i) => (
                <option key={w.label} value={i}>
                  {w.label}
                </option>
              ))}
            </select>
            {view ? (
              <>
                <p>
                  {view.excluded.length} packets excluded · from{" "}
                  {view.from.slice(0, 10)}
                </p>
                {view.metrics.map((m) => (
                  <p key={m.name}>
                    {m.name} · {m.support} matched · {m.baseline} → {m.result}
                  </p>
                ))}
              </>
            ) : (
              "Unavailable"
            )}
          </div>
        </div>
        <details>
          <summary>Player evidence ledger · {player.name}</summary>
          {b.investigation.packets.map((x) => {
            const u = x.units.find((y) => y.player === player.id);
            return (
              u && (
                <p key={x.ref}>
                  {x.game} · rev {x.revision} · availability at game end:{" "}
                  {u.status ?? "unknown"} · {u.events.length} unit observations
                  · {x.complete ? "complete probes" : "partial probes"} ·{" "}
                  {x.source} · ingested {x.ingested}
                </p>
              )
            );
          })}
        </details>
      </details>
    </>
  );
}
