import { useState, useEffect, type ReactNode } from "react";
import {
  catalog,
  dossier,
  timeline,
  reopen,
  panel,
  structure,
  type Snapshot,
  type Timeline,
  type Selection,
} from "../../../../../services/sports-data/nfl-timeline";
import {
  incompatible,
  replay,
  type Frozen,
} from "../../../../../services/sports-data/nfl-comparison";
import { dimensions } from "../../../../../services/sports-data/sicm-research";
import GameCenter from "./GameCenter";
import "./comparison.css";
import "./timeline.css";
const names = {
  TI: "Team identity",
  PS: "Pressure stability",
  FR: "Fragmentation risk",
  MG: "Matchup geometry",
  CP: "Collapse probability · proxy only",
  CSP: "Coherence spike potential",
};
const labels = {
  games: "Games",
  complete: "Complete",
  partial: "Partial",
  unsupported: "Low support",
  incompatible: "Incompatible",
  dependencyWarnings: "Dependency flags",
  replayed: "Replayed",
  abstained: "Abstained",
  accuracyEligible: "Grade eligible",
};
const stamp = (d: Frozen) =>
  `${d.geometry.cutoff.slice(0, 16).replace("T", " ")} UTC · ${d.teams[0].version}`;
const pct = (x?: number | null) =>
  x == null ? "Unavailable" : `${(100 * x).toFixed(1)}%`;
const list = (v: number[] | null) => v?.map(pct).join(" / ") ?? "Unavailable";
const key = "max.sports.synthetic.timeline.v1";
function recordOf(title: string, value: unknown) {
  return (
    <details>
      <summary>{title}</summary>
      <pre>{JSON.stringify(value, null, 2)}</pre>
    </details>
  );
}
function Research({ r }: { r: Timeline }) {
  const { full, recent, windowChange } = r,
    q = full.q;
  return (
    <section className="cmp-card" id="research">
      <h2>Pressure · window investigation</h2>
      <p>
        Research only · equal cluster weights do not establish independence.
        Gaps below are focal defense minus opposing defense, then opposing
        offense minus focal offense.
      </p>
      <div className="periods">
        {[full, recent].map(({ q, pressure: p, history }, i) => (
          <article key={i}>
            <b>{i ? "Recent · last two selected" : "Full selection"}</b>
            <p>
              {q.from.slice(0, 10)} → {q.asOf.slice(0, 16)} UTC
            </p>
            <strong>{q.status}</strong>
            <p>
              {q.frames
                .slice()
                .sort((a, b) => a.cutoff.localeCompare(b.cutoff))
                .map((f) => f.target)
                .join(" · ")}{" "}
              · {q.counts.games.length} prior games ·{" "}
              {q.counts.opponents.length} prior opponents
            </p>
            <p>
              {q.counts.raw} eligible → {q.counts.plays} unique plays ·{" "}
              {q.counts.duplicates} duplicates · {q.counts.possessions} known
              possessions · {q.counts.unknownDrive} plays without drive ID
            </p>
            <b>
              WP015 · {p?.classification ?? history.reason ?? "Unavailable"}
            </b>
            <p>
              Matched support {p?.aggregate.support ?? "unavailable"} · defense
              gap {pct(p?.aggregate.matched?.defense)} · masked support{" "}
              {i ? "not run" : (r.masked?.aggregate.support ?? "unavailable")}
            </p>
            {p?.byOpponent.map((o) => (
              <div key={o.opponent}>
                {o.opponent} · {pct(o.matched?.defense)} · support {o.support}
              </div>
            ))}
            {recordOf("Evidence, exclusions & qualification hash", q)}
          </article>
        ))}
      </div>
      <p>
        Overlapping windows · {windowChange.shared.length} shared prior games ·{" "}
        {windowChange.leaving.length} plays leave /{" "}
        {windowChange.entering.length} enter when narrowed. No independent
        replication.
      </p>
      {recordOf("Window membership changes", windowChange)}
      <p>
        Original pooled gaps: {pct(q.raw?.defense)} / {pct(q.raw?.protection)}.
        Adjustments compare with this pool.
      </p>
      {r.effects.map((e) => {
        const x = e.method === "recent" ? recent.q.adjusted : q[e.method];
        return (
          <div className="effect" key={e.method}>
            <b>{e.method}</b>
            <span>
              {pct(x?.defense)} · {e.defense}
            </span>
            <span>
              {pct(x?.protection)} · {e.protection}
            </span>
          </div>
        );
      })}
      {recordOf("Original WP015 findings by metric", full.history)}
    </section>
  );
}
function History({ r }: { r: Timeline }) {
  const { team, scenario } = r.saved.selection,
    ds = r.rows.map(dossier);
  function row(title: string, cell: (d: Frozen, i: number) => ReactNode) {
    return (
      <tr key={title}>
        <th>{title}</th>
        {ds.map((d, i) => (
          <td key={d.dossierId}>{cell(d, i)}</td>
        ))}
      </tr>
    );
  }
  return (
    <section className="cmp-card">
      <h2>Game sequence · {team}</h2>
      <p>
        SICM-001 research scores · 1–5. Changes describe assessments, not
        performance. Open a score for source references.
      </p>
      <div className="cmp-scroll">
        <table>
          <thead>
            <tr>
              <th>Historical record</th>
              {ds.map((d, i) => {
                const p = panel(d, team);
                return (
                  <th key={d.dossierId}>
                    {d.geometry.game} · {p.opponent}
                    <small>
                      {p.role}
                      {d.observed.schedule.neutral
                        ? " · Neutral site"
                        : ""} · {d.observed.schedule.gameDate.slice(0, 10)}
                    </small>
                    <small>{stamp(d)}</small>
                    <small>Receipt {r.rows[i].receipts[p.side]} UTC</small>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {row("Evidence", (d, i) => (
              <>
                {d.observed.included.length} included ·{" "}
                {d.observed.excluded.length} excluded ·{" "}
                {d.observed.rejected.length} rejected
                <br />
                {d.comparisons.some((c) => !c.matched) ||
                d.observed.rejected.length > 0 ||
                d.observed.excluded.some((x) => x.reason === "conflicting") ||
                d.teams.some((t) => t.ci === null)
                  ? "Partial"
                  : "Complete"}{" "}
                · Abstained{recordOf("Source observations", d.observed)}
                {i > 0 && incompatible(ds[i - 1], d).length > 0 && (
                  <mark>Incompatible versions · trend broken</mark>
                )}
              </>
            ))}
            {dimensions.map((k) =>
              row(names[k], (d, i) => {
                const a = panel(d, team).assessment,
                  x = a.results[k],
                  prev = i
                    ? panel(ds[i - 1], team).assessment.results[k].score
                    : null;
                const delta =
                  prev !== null &&
                  x.score !== null &&
                  !incompatible(ds[i - 1], d).length
                    ? x.score - prev
                    : null;
                return (
                  <details>
                    <summary>
                      {x.score ?? "Unavailable"}{" "}
                      {delta !== null && ` · Δ ${delta > 0 ? "+" : ""}${delta}`}
                    </summary>
                    {x.explanation}
                    <p>{x.limitations}</p>
                    <pre>
                      {JSON.stringify(
                        {
                          assessment: a.id,
                          implementation: a.implementation,
                          spec: a.specHash,
                          missing: x.missing,
                          evidence: x.evidence,
                          conflicts: x.conflicts,
                        },
                        null,
                        2,
                      )}
                    </pre>
                  </details>
                );
              }),
            )}
            {row("Geometry", (d) => (
              <>
                <small>
                  Focal defense / opposing offense / opposing defense / focal
                  offense
                </small>
                {structure(d, team).map((c) => (
                  <details key={c.metric}>
                    <summary>
                      {c.metric} ·{" "}
                      {c.matched
                        ? (c.beneficiary ?? "Mixed / tied")
                        : "Unavailable"}
                    </summary>
                    Raw {list(c.raw)}
                    <br />
                    Matched {list(c.matched)}
                    <p>
                      {c.change} · support {c.support} · denominators{" "}
                      {c.denominators?.join("/")}
                    </p>
                    {c.reason}
                  </details>
                ))}
              </>
            ))}
            {row("Dependency flags", (d, i) => (
              <>
                <small>{r.warnings[i].join(" · ") || "None identified"}</small>
                {recordOf("Single-game qualification", r.perGame[i])}
              </>
            ))}
            {row("Scenarios", (d, i) =>
              d.runs.map((run, j) => {
                const check = r.checks[i][j];
                return (
                  <details
                    key={run.name}
                    open={run.name === "baseline" || run.name === scenario}
                  >
                    <summary>
                      {run.name} · {check.status}
                    </summary>
                    {run.assumption}
                    <p>{run.reason}</p>
                    {run.outputs.map((o) => (
                      <p key={o.metric}>
                        {o.metric} · {o.events.join(" / ")} (Δ{" "}
                        {o.delta.join(" / ")})
                      </p>
                    ))}
                    <small>
                      {run.algorithm} · seed {run.seed} · {run.executedTrials}/
                      {run.trials} trials
                    </small>
                    {recordOf("Replay references", {
                      check,
                      sources: run.sources,
                      rates: run.outputs.map((o) => o.rates),
                    })}
                  </details>
                );
              }),
            )}
            {row("Conflict check", (d) => (
              <>
                Identity{" "}
                {panel(d, team).assessment.results.TI.score ?? "unavailable"} ·{" "}
                {d.interpretation}
                <p>
                  Opposing advantages:{" "}
                  {structure(d, team)
                    .filter((x) => x.beneficiary && x.beneficiary !== team)
                    .map((x) => x.metric)
                    .join(", ") || "None established"}
                </p>
                {structure(d, team).map((x) => (
                  <div key={x.metric}>
                    {x.metric} · {x.change}
                  </div>
                ))}
              </>
            ))}
          </tbody>
        </table>
      </div>
      {ds.map((d) => (
        <details key={d.dossierId}>
          <summary>
            Open dossier · {d.geometry.game} · {stamp(d)}
          </summary>
          <GameCenter dossier={d} />
        </details>
      ))}
    </section>
  );
}
export default function TeamTimeline({ entries }: { entries: Snapshot[] }) {
  const teams = [
    ...new Set(entries.flatMap((s) => dossier(s).teams.map((t) => t.team))),
  ];
  function initial(team: string) {
    const groups = catalog(entries, team),
      ids = groups.map((g) => dossier(g[0]).dossierId);
    return {
      team,
      ids,
      scenario: "pressure",
      anchorId: ids[0],
      compareId: dossier(groups[0][1] ?? groups.at(-1)![0]).dossierId,
    };
  }
  const [s, set] = useState<Selection>(() => initial(teams[0])),
    [result, show] = useState<Timeline>(),
    [message, say] = useState("");
  const groups = catalog(entries, s.team),
    r = result?.saved.selection === s ? result : null;
  useEffect(() => {
    let active = true;
    timeline(entries, s)
      .then((x) => {
        if (active) show(x);
      })
      .catch((e) => {
        if (active) say(String(e));
      });
    return () => {
      active = false;
    };
  }, [entries, s]);
  function change(p: Partial<Selection>) {
    set({ ...s, ...p });
    say("");
  }
  async function restore() {
    try {
      const value = localStorage.getItem(key);
      if (!value) throw Error("No saved selection on this browser");
      const x = await reopen(entries, JSON.parse(value));
      set(x.saved.selection);
      show(x);
      say("Reopened · references and coverage verified");
    } catch (e) {
      say("Cannot reopen: " + String(e));
    }
  }
  const options = (items: Snapshot[]) =>
    items.map(dossier).map((d) => (
      <option key={d.dossierId} value={d.dossierId}>
        {d.geometry.game} · {stamp(d)}
      </option>
    ));
  return (
    <main className="cmp teamline">
      <header>
        <small>MAX-SPORTS　 /　 GAME CENTER　 /　 SYNTHETIC RESEARCH</small>
        <h1>Team intelligence timeline</h1>
        <p>
          Frozen NFL dossiers · No forecasts or grades. Scenario counts are
          separate profiles, not win probabilities.
        </p>
      </header>
      <section className="cmp-card">
        <div className="cmp-flex">
          <label>
            Follow team
            <select
              id="team"
              value={s.team}
              onChange={(e) => change(initial(e.target.value))}
            >
              {teams.map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
          </label>
          <button
            id="save"
            disabled={!r}
            onClick={() => {
              try {
                localStorage.setItem(key, JSON.stringify(r!.saved));
                say("Saved on this browser");
              } catch {
                say("Browser storage unavailable");
              }
            }}
          >
            Save selection
          </button>
          <button id="restore" onClick={restore}>
            Reopen saved
          </button>
          <button
            className="cmp-primary"
            id="replay"
            disabled={!r}
            onClick={async () => {
              try {
                const checks = (
                  await Promise.all(r!.rows.map((x) => replay(dossier(x))))
                ).flat();
                say(
                  ["VERIFIED", "WITHHELD", "UNAVAILABLE"]
                    .map(
                      (k) =>
                        `${checks.filter((c) => c.status === k).length} ${k}`,
                    )
                    .join(" · "),
                );
              } catch (e) {
                say(String(e));
              }
            }}
          >
            Replay scenarios
          </button>
        </div>
        <div className="cmp-picks">
          {groups.map((g, i) => {
            const d = dossier(g[0]),
              id = g
                .map(dossier)
                .find((x) => s.ids.includes(x.dossierId))?.dossierId;
            return (
              <label key={d.geometry.game}>
                {d.geometry.game} · {panel(d, s.team).opponent}
                <select
                  id={"week" + i}
                  value={id ?? ""}
                  onChange={(e) => {
                    const ids = s.ids.filter((x) => x !== id);
                    if (e.target.value) ids.push(e.target.value);
                    change({
                      ids,
                      anchorId:
                        s.anchorId === id
                          ? e.target.value || ids[0]
                          : s.anchorId,
                    });
                  }}
                >
                  <option value="" disabled={!!id && s.ids.length === 1}>
                    Exclude game
                  </option>
                  {options(g)}
                </select>
              </label>
            );
          })}
        </div>
        <div role="status">{message}</div>
        {r && (
          <>
            <div className="cmp-counts">
              {Object.entries(r.coverage).map(([k, n]) => (
                <div key={k}>
                  <strong>{n}</strong>
                  {labels[k as keyof typeof labels]}
                </div>
              ))}
            </div>
            <p>
              Counts per {r.coverage.games} distinct selected game(s). Flags
              overlap. Replay requires a verified run and no unavailable runs.
              No abstentions are graded.
            </p>
          </>
        )}
      </section>
      {r && (
        <>
          <section className="cmp-card">
            <h2>Investigate changes</h2>
            <div className="cmp-picks">
              <label>
                From · selected
                <select
                  id="anchor"
                  value={r.anchor.dossierId}
                  onChange={(e) => change({ anchorId: e.target.value })}
                >
                  {options(r.rows)}
                </select>
              </label>
              <label>
                To · comparison only
                <select
                  id="other"
                  value={s.compareId}
                  onChange={(e) => change({ compareId: e.target.value })}
                >
                  {options(groups.flat())}
                </select>
              </label>
              <label>
                Scenario vs baseline
                <select
                  id="scenario"
                  value={s.scenario}
                  onChange={(e) => change({ scenario: e.target.value })}
                >
                  {r.anchor.runs.slice(1).map((x) => (
                    <option key={x.name}>{x.name}</option>
                  ))}
                </select>
              </label>
            </div>
            <b>{r.change.attribution}</b> · {r.change.entered.length}{" "}
            observations enter / {r.change.left.length} leave. Coverage changes
            are not team performance changes.
            {recordOf("Observations entering and leaving", {
              entered: r.change.entered,
              left: r.change.left,
            })}
            <p>{r.change.delta.map((x) => x.label).join(" · ")}</p>
            <details id="attribution">
              <summary>Inspect differences and sources</summary>
              <pre>{r.change.sources.join("\n")}</pre>
              {r.change.delta.map((x) => (
                <details key={x.label}>
                  <summary>{x.label}</summary>
                  <pre>
                    From: {x.before}
                    {"\n"}To: {x.after}
                  </pre>
                </details>
              ))}
            </details>
          </section>
          <History r={r} />
          <Research r={r} />
          <footer>
            Frozen synthetic evidence · Receipt times describe the local
            assessment build. Snapshot cutoffs govern eligibility. No causal or
            predictive validation.
          </footer>
        </>
      )}
    </main>
  );
}
