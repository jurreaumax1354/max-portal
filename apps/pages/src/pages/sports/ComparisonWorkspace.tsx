import { useState, useEffect, type ReactNode } from "react";
import {
  compare,
  reconstruct,
  type Entry,
  type Frozen,
  type Comparison,
} from "../../../../../services/sports-data/nfl-comparison";
import { dimensions } from "../../../../../services/sports-data/sicm-research";
import GameCenter from "./GameCenter";
import "./comparison.css";

const names = {
  TI: "Team identity",
  PS: "Pressure stability",
  FR: "Fragmentation risk",
  MG: "Matchup geometry",
  CP: "Collapse risk proxy",
  CSP: "Coherence spike potential",
};
const labels = {
  games: "Games",
  complete: "Complete",
  partial: "Partial",
  abstained: "Abstained",
  incompatible: "Incompatible",
  unsupported: "Low support",
  replayed: "Replayed",
  accuracyEligible: "Grade eligible",
};
const pct = (v?: number[]) =>
  v ? v.map((x) => `${(100 * x).toFixed(1)}%`).join(" / ") : "Unavailable";
const title = (d: Frozen) =>
  `${d.geometry.game} · ${d.teams[1].team} at ${d.teams[0].team}`;
const stamp = (d: Frozen) =>
  `${d.geometry.cutoff.slice(0, 16).replace("T", " ")} UTC`;
function download(data: Comparison) {
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(data)], { type: "application/json" }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = `comparison-${data.fingerprint.slice(0, 12)}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function Matrix({ data, tab }: { data: Comparison; tab: string }) {
  const ds = data.entries.map((e) => e.dossier);
  function row(label: string, render: (d: Frozen, i: number) => ReactNode) {
    return (
      <tr key={label}>
        <th scope="row">{label}</th>
        {ds.map((d, i) => (
          <td key={d.dossierId}>{render(d, i)}</td>
        ))}
      </tr>
    );
  }
  return (
    <div className="cmp-scroll">
      <table>
        <thead>
          <tr>
            <th>As of · UTC</th>
            {ds.map((d, i) => (
              <th key={d.dossierId}>
                <small>
                  {String.fromCharCode(65 + i)} / {d.geometry.game}
                  {d.observed.schedule.neutral ? " · neutral" : ""}
                </small>
                {d.teams[1].team} at {d.teams[0].team}
                <small>
                  {stamp(d)} · {d.teams[0].version}
                </small>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {tab === "Matchups" && (
            <>
              {row("Evidence", (d) => (
                <>
                  {d.observed.included.length} included · {d.geometry.excluded}{" "}
                  excluded
                  <br />
                  {d.teams.some((t) => t.ci === null) ||
                  d.comparisons.some((c) => !c.matched)
                    ? "Partial · unavailable measures"
                    : "All core measures present"}
                </>
              ))}
              {row("Home / away", (d) => (
                <strong>{d.teams.map((t) => t.team).join(" / ")}</strong>
              ))}
              {dimensions.map((k) =>
                row(names[k], (d) => (
                  <details>
                    <summary>
                      {d.teams
                        .map((t) => t.results[k].score ?? "Unavailable")
                        .join(" / ")}
                    </summary>
                    {d.teams.map((t) => (
                      <p key={t.id}>
                        {t.team}: {t.results[k].explanation}{" "}
                        {t.results[k].missing.join(", ")}
                      </p>
                    ))}
                  </details>
                )),
              )}
              {row("Coherence index", (d) =>
                d.teams.map((t) => t.ci ?? "Unavailable").join(" / "),
              )}
              {row("Research interpretation", (d) => d.interpretation)}
              {row(
                "Prediction / grading",
                (d) => `${d.prediction.decision} · ${d.accuracy.reason}`,
              )}
            </>
          )}
          {tab === "Geometry" && (
            <>
              {row(
                "Rate order",
                (d) =>
                  `${d.teams[0].team} defense / ${d.teams[1].team} offense / ${d.teams[1].team} defense / ${d.teams[0].team} offense`,
              )}
              {ds[0].comparisons.map((c, j) =>
                row(c.metric, (d) => {
                  const x = d.comparisons[j];
                  return (
                    <>
                      <strong>
                        {x.reason
                          ? "Unavailable"
                          : x.beneficiary
                            ? `Favors ${x.beneficiary}`
                            : "No alignment"}
                      </strong>
                      <br />
                      {x.reason ?? x.change}
                      <p>{pct(x.matched?.values)}</p>Common weight {x.support}
                    </>
                  );
                }),
              )}
              {row("Missingness probe", (_, i) => {
                const x = data.entries[i].sensitivity;
                return x ? (
                  <details>
                    <summary>Pressure · {x.effect}</summary>Omit the first
                    positive in each unit with events. {x.assumption}
                    <p>
                      Before {pct(x.before.matched?.values)}
                      <br />
                      After {pct(x.after.matched?.values)}
                    </p>
                    {x.mask.join(" · ")}
                  </details>
                ) : (
                  "Unavailable"
                );
              })}
            </>
          )}
          {tab === "Scenarios" && (
            <>
              {row(
                "MAX-SIM",
                (d) =>
                  `${d.runs[0].algorithm} · seed ${d.runs[0].seed} · ${d.runs[0].trials} configured trials`,
              )}
              {ds[0].runs.map((r, j) =>
                row(r.name, (d, i) => {
                  const run = d.runs[j],
                    check = data.checks[i][j];
                  return (
                    <>
                      <strong>{check.status}</strong> · {run.assumption}
                      {run.reason && <p>Unavailable: {run.reason}</p>}
                      {run.outputs.map((o) => (
                        <p key={o.metric}>
                          {o.metric} · {o.events.join(" / ")}
                          <br />Δ baseline {o.delta.join(" / ")}
                        </p>
                      ))}
                      <details>
                        <summary>Replay references</summary>Input {check.input}
                        <br />
                        Output {check.output}
                        <br />
                        Snapshot {d.geometry.snapshotId}
                        <br />
                        Assessments {d.teams.map((t) => t.id).join(" · ")}
                      </details>
                    </>
                  );
                }),
              )}
            </>
          )}
          {tab === "Sources" && (
            <>
              {row("Dossier", (d) => `${d.version} · ${d.dossierId}`)}
              {row(
                "Snapshot",
                (d) =>
                  `${d.geometry.policy} · ${d.geometry.normalization} · ${d.geometry.snapshotId}`,
              )}
              {row(
                "Geometry",
                (d) =>
                  `${d.geometry.geometryPolicy} · ${d.matchingPolicy} · ${d.geometry.geometryId}`,
              )}
              {row("Assessments", (d) =>
                d.teams.map((t) => (
                  <p key={t.id}>
                    {t.team} · {t.version} · {t.implementation} · {t.id}
                  </p>
                )),
              )}
              {row("Evidence", (d) => (
                <details>
                  <summary>
                    Inspect {d.observed.included.length} selected records
                  </summary>
                  {d.observed.included.map((x) => (
                    <p key={x.id}>
                      {x.reference} · {x.quality} · {x.fingerprint}
                    </p>
                  ))}
                </details>
              ))}
              {row("Prior games", (_, i) =>
                data.entries[i].priorGames.map((g) => (
                  <details key={g.game}>
                    <summary>
                      {g.game} · {g.awayTeamId} at {g.homeTeamId}
                      {g.neutral ? " · neutral" : ""}
                    </summary>
                    {g.gameDate} · Receipt {g.receipt} · Observation{" "}
                    {g.observation}
                  </details>
                )),
              )}
              {row("Exclusions", (d) =>
                d.geometry.excluded
                  ? [...d.observed.excluded, ...d.observed.rejected].map(
                      (x) => (
                        <p key={x.id}>
                          {x.reason} · {x.id}
                        </p>
                      ),
                    )
                  : "None",
              )}
            </>
          )}
        </tbody>
      </table>
    </div>
  );
}
function History({ data }: { data: Comparison }) {
  const { reason, findings } = data.history;
  return (
    <section className="cmp-card">
      <h2>Cross-game robustness</h2>
      {reason ? (
        <p>Unavailable · {reason}</p>
      ) : (
        <>
          <p>
            Focal team: <b>{findings[0].focal}</b> · {data.historyPolicy}.
            Research associations only. Order: focal defense / opposing offense
            / opposing defense / focal offense.
          </p>
          {findings.map((f) => (
            <details key={f.metric}>
              <summary>
                {f.metric} · {f.classification.replaceAll("_", " ")}
              </summary>
              <p>
                {f.aggregate.games.length} games ·{" "}
                {f.aggregate.opponents.length} opponents ·{" "}
                {f.aggregate.labels.length} shared situations · common weight{" "}
                {f.aggregate.support}
              </p>
              <p>
                Pooled: {pct(f.aggregate.pooled?.values)}
                <br />
                Equal game (raw): {pct(f.equalRaw?.values)}
                <br />
                Equal game (matched): {pct(f.equalGame?.values)}
                <br />
                Shared situations: {pct(f.aggregate.matched?.values)}
              </p>
              <p>
                Eligible: {f.aggregate.exposures.join(" / ")} · Outside matched
                weight: {f.aggregate.unmatched.join(" / ")}
              </p>
              {f.byOpponent.map((o) => (
                <p key={o.opponent}>
                  {o.opponent} ({o.games.join(", ")}): {pct(o.matched?.values)}
                </p>
              ))}
              {f.contexts.map((c) => (
                <p key={c.label}>
                  {c.label} · weight {c.support}: {pct(c.matched?.values)}
                </p>
              ))}
              {f.metric === "pressure" && (
                <p>
                  Missingness probe: remove the first pressure event per unit
                  and game where recorded.{" "}
                  {data.maskedPressure
                    ? `${data.maskedPressure.classification} · ${pct(data.maskedPressure.aggregate.matched?.values)}`
                    : "Unavailable"}
                </p>
              )}
              <strong>Remove one game</strong>
              {f.leaveOneOut.map((x) => (
                <p key={x.removed}>
                  Without {x.removed}: {x.status} ·{" "}
                  {x.delta ? pct(x.remaining.matched?.values) : "Unavailable"}
                </p>
              ))}
            </details>
          ))}
        </>
      )}
    </section>
  );
}
export default function ComparisonWorkspace({ entries }: { entries: Entry[] }) {
  const [selected, setSelected] = useState([0, 1, 2].slice(0, entries.length));
  const [tab, setTab] = useState("Matchups");
  const [data, setData] = useState<Comparison>();
  const [message, setMessage] = useState("");
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    let active = true;
    setData(undefined);
    setMessage("Checking evidence and replaying scenarios…");
    compare(selected.map((i) => entries[i]))
      .then((c) => {
        if (active) {
          setData(c);
          setMessage(
            c.coverage.replayed
              ? "Replay checked · see scenario status"
              : "Replay unavailable · no supported results",
          );
        }
      })
      .catch((e) => {
        if (active) setMessage(String(e));
      });
    return () => {
      active = false;
    };
  }, [selected, entries, revision]);
  return (
    <main className="cmp">
      <header>
        <small>
          MAX-SPORTS &nbsp; / &nbsp; GAME CENTER &nbsp; / &nbsp; NFL
        </small>
        <h1>Matchup comparison</h1>
        <p>Synthetic research · Frozen evidence · No forecast</p>
      </header>
      <section className="cmp-card">
        <div className="cmp-flex">
          <h2>Compare dossiers</h2>
          <button
            disabled={selected.length >= Math.min(6, entries.length)}
            onClick={() =>
              setSelected([
                ...selected,
                entries.findIndex((_, i) => !selected.includes(i)),
              ])
            }
          >
            + Add dossier
          </button>
        </div>
        <div className="cmp-picks">
          {selected.map((id, j) => (
            <div key={j}>
              <label>
                {String.fromCharCode(65 + j)} · {j ? "Comparison" : "Reference"}
                <select
                  value={id}
                  onChange={(e) =>
                    setSelected(
                      selected.map((v, i) =>
                        i === j ? Number(e.target.value) : v,
                      ),
                    )
                  }
                >
                  {entries.map(({ dossier: d }, i) => (
                    <option
                      key={d.dossierId}
                      disabled={i !== id && selected.includes(i)}
                      value={i}
                    >
                      {title(d)} · {stamp(d)} · {d.teams[0].version}
                    </option>
                  ))}
                </select>
              </label>
              {selected.length > 2 && (
                <button
                  aria-label={`Remove dossier ${j + 1}`}
                  onClick={() =>
                    setSelected(selected.filter((_, i) => i !== j))
                  }
                >
                  ×
                </button>
              )}
            </div>
          ))}
        </div>
        <div className="cmp-flex">
          <span role="status">{message}</span>
          <button onClick={() => setRevision(revision + 1)}>
            Replay scenarios
          </button>
          <button
            className="cmp-primary"
            disabled={!data}
            onClick={() => data && download(data)}
          >
            Export JSON
          </button>
          <label className="cmp-upload">
            Verify export
            <input
              type="file"
              accept="application/json"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (!file) return;
                try {
                  if (file.size > 8000000) throw Error();
                  const saved = await reconstruct(
                    JSON.parse(await file.text()),
                  );
                  setMessage(
                    `Export reconstructed · ${saved.coverage.games} games · ${saved.fingerprint.slice(0, 12)}`,
                  );
                } catch {
                  setMessage("Export unavailable or integrity check failed");
                }
              }}
            />
          </label>
        </div>
      </section>
      {data && (
        <>
          <section className="cmp-card">
            <h2>Evidence coverage</h2>
            <div className="cmp-counts">
              {Object.entries(data.coverage).map(([key, n]) => (
                <div key={key}>
                  <strong>{n}</strong>
                  {labels[key as keyof typeof labels]}
                </div>
              ))}
            </div>
            <p>
              Per distinct game. Complete and replayed require all selected
              versions; other flags may overlap. Abstentions never enter
              grading.
            </p>
          </section>
          {data.coverage.incompatible > 0 && (
            <p className="cmp-warning">
              Incompatible versions · inspect separately. Cross-game pooling
              withheld.
            </p>
          )}
          <section className="cmp-card">
            <nav aria-label="Comparison sections">
              {["Matchups", "Geometry", "Scenarios", "Sources"].map((t) => (
                <button
                  key={t}
                  aria-pressed={tab === t}
                  onClick={() => setTab(t)}
                >
                  {t}
                </button>
              ))}
            </nav>
            {tab === "Scenarios" && (
              <p>
                Synthetic counts per unit: defense / offense. Changes are
                relative to each dossier’s baseline. No causal or win
                probability interpretation.
              </p>
            )}
            <Matrix data={data} tab={tab} />
          </section>
          <section className="cmp-card">
            <h2>What differs</h2>
            <p>
              Compared by home and away role, not necessarily the same team.
              Expand a difference for both source IDs.
            </p>
            {data.differences.map((rows, i) => (
              <section key={i}>
                <h3>A → {String.fromCharCode(66 + i)}</h3>
                {rows.map((r, j) => (
                  <details key={j}>
                    <summary>
                      {r.kind} · {r.description}
                    </summary>
                    {r.references.join(" → ")}
                  </details>
                ))}
              </section>
            ))}
          </section>
          <History data={data} />
          <section className="cmp-card">
            <h2>Original Game Center dossiers</h2>
            {data.entries.map(({ dossier: d }) => (
              <details key={d.dossierId}>
                <summary>
                  {title(d)} · {stamp(d)}
                </summary>
                <GameCenter dossier={d} />
              </details>
            ))}
          </section>
          <footer>
            {data.scope} · {data.version} · SHA-256 {data.fingerprint}
          </footer>
        </>
      )}
    </main>
  );
}
