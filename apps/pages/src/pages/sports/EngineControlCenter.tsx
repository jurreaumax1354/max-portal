import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  blockers,
  controlCenterDemo,
} from "../../../../../services/sports-accuracy/control-center/demo";
import {
  comparable,
  measure,
  type Receipt,
} from "../../../../../services/sports-accuracy/control-center/operations";
import "./engine-control-center.css";

const key = (engine: { id: string; version: string }) =>
  `${engine.id}/${engine.version}`;
const result = (r: Receipt) =>
  r.output.kind === "PREDICTION"
    ? `Home ${r.output.home.toFixed(1)} · Away ${r.output.away.toFixed(1)}`
    : r.output.kind === "ABSTAIN"
      ? "Abstained"
      : "Scenario";

export default function EngineControlCenter() {
  const [data, setData] =
    useState<Awaited<ReturnType<typeof controlCenterDemo>>>();
  const [failed, setFailed] = useState(false);
  const [generation, setGeneration] = useState(0);
  const [selected, setSelected] = useState(
    "neutral-baseline/max-predict-baseline-v1",
  );
  const [peer, setPeer] = useState(
    "nfl-reconstruction/nfl-matchup-quarter-bootstrap-v1",
  );
  useEffect(() => {
    let active = true;
    controlCenterDemo().then(
      (d) => {
        if (active) setData(d);
      },
      () => {
        if (active) setFailed(true);
      },
    );
    return () => {
      active = false;
    };
  }, [generation]);

  const engine = data?.engines.find((e) => key(e) === selected);
  const history =
    data?.history.receipts.filter(
      (r) => r.engineId === engine?.id && r.version === engine?.version,
    ) ?? [];
  const other = data?.engines.find((e) => key(e) === peer);
  const left = history.at(-1),
    right = data?.history.receipts.find(
      (r) => r.engineId === other?.id && r.version === other?.version,
    );
  const commonCut =
    left &&
    right &&
    left.snapshotId === right.snapshotId &&
    left.cutoff === right.cutoff;
  const compatible =
    left && right && selected !== peer && comparable(left, right);
  const stats =
    data && engine
      ? measure(data.history, {
          engineId: engine.id,
          version: engine.version,
          origin: "SYNTHETIC",
          league: left?.league ?? engine.leagues[0] ?? "NFL",
          market: engine.market,
          from: "2099-01-01T00:00:00.000Z",
          until: "2100-01-01T00:00:00.000Z",
          asOf: "2100-01-01T00:00:00.000Z",
        })
      : null;

  return (
    <section className="engine-center" aria-labelledby="engine-title">
      <header className="engine-hero">
        <Link to="/portal/domains/max-sports">← MAX-SPORTS</Link>
        <div className="engine-kicker">PORTAL-OS1 / PREDICTIVE OPERATIONS</div>
        <h1 id="engine-title">Engine Control Center</h1>
        <p>
          Inspect engine releases, compare matching evidence and review
          readiness.
        </p>
        <div className="engine-badges">
          <span>Local fixture preview</span>
          <span>Production NO-GO</span>
          <span>Commercial activation unauthorized</span>
        </div>
      </header>
      {failed ? (
        <section className="engine-panel">
          <p role="alert">Fixture records could not be loaded.</p>
          <button
            type="button"
            onClick={() => {
              setFailed(false);
              setGeneration((n) => n + 1);
            }}
          >
            Retry fixture preview
          </button>
        </section>
      ) : !data ? (
        <p role="status">Preparing offline engine records…</p>
      ) : (
        <>
          <section className="engine-panel" aria-labelledby="engine-overview">
            <h2 id="engine-overview">Overview</h2>
            <div className="engine-stats">
              <div>
                <strong>{data.engines.length}</strong>
                <span>Inventory entries</span>
              </div>
              <div>
                <strong>
                  {
                    data.engines.filter((e) => e.classification === "QUALIFIED")
                      .length
                  }
                </strong>
                <span>Qualified engines</span>
              </div>
              <div>
                <strong>{data.history.receipts.length}</strong>
                <span>Fixture replay receipts</span>
              </div>
              <div>
                <strong>{blockers.length}</strong>
                <span>Open blockers</span>
              </div>
            </div>
            <p>
              Latest activity: fictional NFL replay. No pregame issues or live
              executions.
            </p>
          </section>
          <section className="engine-panel" aria-labelledby="engine-directory">
            <h2 id="engine-directory">Engine directory</h2>
            <div className="engine-directory">
              {data.engines.map((e) => (
                <button
                  type="button"
                  key={key(e)}
                  aria-pressed={key(e) === selected}
                  onClick={() => setSelected(key(e))}
                >
                  <span>{e.classification}</span>
                  <strong>{e.name}</strong>
                  <small>
                    {e.leagues.join(" / ") || "Coverage unverified"} ·{" "}
                    {e.mode === "REFERENCE_ONLY"
                      ? "Reference only"
                      : "Fixture replay"}
                  </small>
                </button>
              ))}
            </div>
          </section>
          {engine && (
            <section
              aria-labelledby="engine-workspace"
              className="engine-panel"
            >
              <h2 id="engine-workspace">Engine workspace</h2>
              <h3>{engine.name}</h3>
              <p>{engine.description}</p>
              <dl className="engine-details">
                <div>
                  <dt>Identity and release</dt>
                  <dd>
                    {engine.id} / {engine.version}
                  </dd>
                </div>
                <div>
                  <dt>Methodology</dt>
                  <dd>{engine.source}</dd>
                </div>
                <div>
                  <dt>Owner / inputs</dt>
                  <dd>
                    {engine.owner} / {engine.inputs}
                  </dd>
                </div>
                <div>
                  <dt>Market and scope</dt>
                  <dd>
                    {engine.market.replaceAll("_", " ")} · fixture evidence only
                  </dd>
                </div>
                <div>
                  <dt>Output</dt>
                  <dd>{engine.output}</dd>
                </div>
                <div>
                  <dt>Confidence</dt>
                  <dd>{engine.confidence}</dd>
                </div>
                <div>
                  <dt>Abstention</dt>
                  <dd>{engine.abstains}</dd>
                </div>
                <div>
                  <dt>Version history</dt>
                  <dd>
                    {data.engines
                      .filter((e) => e.id === engine.id)
                      .map((e) => e.version)
                      .join(", ")}
                  </dd>
                </div>
              </dl>
              <h3>Execution history</h3>
              {history.length === 0 ? (
                <p>No local receipts for this release.</p>
              ) : (
                history.map((r) => (
                  <article className="engine-receipt" key={r.id}>
                    <strong>{result(r)}</strong>
                    <p>{r.output.explanation}</p>
                    <p>
                      {r.intent} · {r.origin} · Event {r.event} · Cutoff{" "}
                      <time dateTime={r.cutoff}>{r.cutoff}</time>
                    </p>
                    <p>
                      Virtual execution time{" "}
                      <time dateTime={r.executedAt}>{r.executedAt}</time> ·{" "}
                      {r.references.join(", ")}
                    </p>
                    <details>
                      <summary>Evidence identifiers</summary>
                      <p>Receipt: {r.id}</p>
                      <p>Snapshot: {r.snapshotId}</p>
                    </details>
                  </article>
                ))
              )}
              <h3>Performance and calibration</h3>
              <p>
                {stats?.opportunities ?? 0} eligible pregame records ·{" "}
                {stats?.graded ?? 0} graded · {stats?.ungraded ?? 0} ungraded.
              </p>
              <p>
                Metrics withheld. The preview contains replay evidence only.
              </p>
            </section>
          )}
          <section className="engine-panel" aria-labelledby="engine-compare">
            <h2 id="engine-compare">Comparative intelligence</h2>
            <p>Current release: {engine?.name}</p>
            <label htmlFor="engine-peer">Compare with</label>
            <select
              id="engine-peer"
              value={peer}
              onChange={(e) => setPeer(e.target.value)}
            >
              {data.engines.map((e) => (
                <option key={key(e)} value={key(e)}>
                  {e.name} · {e.version}
                </option>
              ))}
            </select>
            <p>
              {commonCut
                ? "Same event, cutoff and input snapshot."
                : "No verified common snapshot and cutoff."}
            </p>
            <div className="engine-compare">
              <article>
                <h3>{engine?.name}</h3>
                <p>{left ? result(left) : "No receipt"}</p>
              </article>
              <article>
                <h3>{other?.name}</h3>
                <p>{right ? result(right) : "No receipt"}</p>
              </article>
            </div>
            <p>
              {compatible &&
              left.output.kind === "PREDICTION" &&
              right.output.kind === "PREDICTION"
                ? `Projected home margin difference: ${(left.output.home - left.output.away - (right.output.home - right.output.away)).toFixed(1)} points (current minus comparison). Synthetic only.`
                : "Comparison withheld: select two releases with compatible predictions and the same evidence."}
            </p>
          </section>
          <section className="engine-panel" aria-labelledby="engine-governance">
            <h2 id="engine-governance">Governance</h2>
            <p>
              {engine?.registeredBy} · {engine?.release} ·{" "}
              {engine?.mode === "REFERENCE_ONLY"
                ? "No fixture adapter permission."
                : "Local replay only."}
            </p>
            <p>
              No institutional execution approvals, suspension decisions or
              retirement records in this preview.
            </p>
            <h3>Outstanding blockers</h3>
            <ul className="engine-blockers">
              {blockers.map(([track, description]) => (
                <li key={description}>
                  <strong>{track}</strong>
                  <span>{description}</span>
                </li>
              ))}
            </ul>
          </section>
        </>
      )}
    </section>
  );
}
