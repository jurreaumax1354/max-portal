import type { DossierView } from "../../../../../services/sports-data/nfl-dossier";
export type { DossierView };
const rates = (v: number[] | undefined) =>
  v ? v.map((n) => (100 * n).toFixed(1) + "%").join(" · ") : "Unavailable";
export default function DossierReview({ data: d }: { data: DossierView }) {
  const [home, away] = d.panels;
  const leaders = new Set(
    d.comparisons.flatMap((c) => (c.beneficiary ? [c.beneficiary] : [])),
  );
  return (
    <article style={{ overflowWrap: "anywhere" }}>
      <header className="panel">
        <div className="eyebrow">
          MAX-SPORTS / GAME CENTER · SYNTHETIC NFL RESEARCH
        </div>
        <h1>
          Home {home.team} vs Away {away.team}
        </h1>
        <p>
          {d.game} · As of {d.cutoff} ·{" "}
          {d.partial ? "Partial evidence" : "Research panels complete"}
        </p>
        <strong>Abstain · No forecast or grade</strong> — sample sufficiency and
        predictive confidence are unknown.
      </header>
      <section className="panel">
        <h2>01 / Recorded evidence</h2>
        <p>
          {d.plays} synthetic plays · {d.observations} supporting observations ·{" "}
          {d.excluded.length} exclusions
        </p>
        <details>
          <summary>Source packets and snapshot exclusions</summary>
          {d.sources.map((s) => (
            <p key={s.id}>
              {s.id} · SHA-256 {s.fingerprint}
            </p>
          ))}
          {d.excluded.map((x) => (
            <p key={x.id}>
              {x.reason} · {x.id}
            </p>
          ))}
        </details>
      </section>
      <h2>02 / SICM-001 measurements</h2>
      <p>
        Quarter panels measure research proxies. CP is not a probability. The
        play comparison below does not change MG.
      </p>
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit,minmax(min(100%,340px),1fr))",
          gap: 16,
        }}
      >
        {d.panels.map((p) => (
          <section key={p.id} className="panel">
            <h3>
              {p.team === home.team ? "Home" : "Away"} {p.team} · CI{" "}
              {p.ci ?? "Unavailable"}
            </h3>
            {Object.values(p.results).map((r) => (
              <details key={r.dimension}>
                <summary>
                  {r.dimension} · {r.score ?? r.status.replaceAll("_", " ")}
                </summary>
                <p>
                  {r.explanation} {r.limitations}
                </p>
                <small>
                  {[...r.missing, ...r.conflicts, ...r.evidence].join(" · ")}
                </small>
              </details>
            ))}
            <small>
              {p.version} / {p.implementation} · {p.id}
            </small>
          </section>
        ))}
      </div>
      <section className="panel">
        <h2>03 / Where the matchup changes</h2>
        <p>
          Research interpretation:{" "}
          {leaders.size > 1
            ? "Different measures favor opposing sides."
            : leaders.size
              ? "Only some event patterns align."
              : "No directional advantage established."}{" "}
          Higher explosive rates favor the offense; other events favor the
          defense. No overall winner is inferred.
        </p>
        <p>
          Reading order: home defense · away offense · away defense · home
          offense. Matching gives equal weight to situations observed in all
          four units.
        </p>
        {d.comparisons.map((c) => (
          <details key={c.metric} open={c.metric === "pressure"}>
            <summary>
              {c.metric} · {c.change.replaceAll("_", " ")} ·{" "}
              {c.beneficiary
                ? `Favors ${c.beneficiary}`
                : "No directional finding"}
            </summary>
            <p>
              Raw: {rates(c.aggregate?.rates)} (
              {c.raw
                .map(([n, t]) => (t ? `${n}/${t}` : "unavailable"))
                .join(" · ")}
              )<br />
              Matched: {rates(c.matched?.rates)} · {c.support} shared situations
            </p>
            {c.strata.map((s) => (
              <div key={s.label}>
                {s.label}:{" "}
                {s.counts.map((n) => n?.join("/") ?? "—").join(" · ")}{" "}
                {s.reason}
              </div>
            ))}
          </details>
        ))}
      </section>
      <section className="panel">
        <h2>04 / MAX-SIM · Opportunity mix</h2>
        <p>
          {d.scenarios[0].assumption} {d.scenarios[0].limitation} Counts follow
          the same four-unit order.
        </p>
        {d.scenarios.map((s) => (
          <details key={s.metric} open={s.metric === "pressure"}>
            <summary>
              {s.metric} / {s.dimension} ·{" "}
              {s.output
                ? `Change: ${s.output.delta.join(" · ")}`
                : "Unavailable"}
            </summary>
            {s.output ? (
              <p>
                Baseline: {s.output.baseline.join(" · ")}
                <br />
                Matched: {s.output.alternative.join(" · ")}
              </p>
            ) : (
              <p>{s.reason} · No trials run</p>
            )}
            <small>
              {s.algorithm} · seed {s.seed} · configured trials {s.trials} ·{" "}
              {s.fingerprint}
            </small>
          </details>
        ))}
      </section>
      <footer className="panel">
        <h3>Provenance</h3>
        {d.policy} / {d.normalization} / {d.geometryPolicy} / {d.matchingPolicy}
        <p>
          Snapshot · {d.snapshotId}
          <br />
          Geometry · {d.geometryId}
          <br />
          Dossier · {d.digest}
        </p>
      </footer>
    </article>
  );
}
