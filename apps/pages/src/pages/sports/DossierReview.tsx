import type { matchGeometry } from "../../../../../services/sports-data/nfl-matched";
import type {
  PanelReview,
  scenarios,
} from "../../../../../services/sports-data/nfl-scenarios";
import GeometryReview, { type GeometryReviewData } from "./GeometryReview";

export type DossierData = {
  scope: "SYNTHETIC_RESEARCH";
  version: string;
  dossierId: string;
  geometry: GeometryReviewData & { policy: string; normalization: string };
  matchingPolicy: string;
  observed: {
    scheduleId: string;
    included: {
      id: string;
      fingerprint: string;
      reference: string;
      quality: string;
    }[];
    excluded: { id: string; reason: string }[];
    rejected: { id: string; reason: string }[];
  };
  teams: PanelReview[];
  comparisons: ReturnType<typeof matchGeometry>;
  interpretation: string;
  runs: (ReturnType<typeof scenarios>[number] & {
    algorithm: string;
    seed: number;
    trials: number;
    executedTrials: number;
    fingerprint: string;
    limitation: string;
  })[];
  prediction: { decision: "abstain" };
  accuracy: { reason: string };
};
const labels: Record<string, string> = {
  TI: "Team identity",
  PS: "Pressure stability",
  FR: "Fragmentation risk",
  MG: "Matchup geometry",
  CP: "Collapse risk proxy",
  CSP: "Coherence spike potential",
};
const rates = (v?: number[]) =>
  v ? v.map((x) => `${(100 * x).toFixed(2)}%`).join(" / ") : "Unavailable";
export default function DossierReview({ data: d }: { data: DossierData }) {
  if (d.scope !== "SYNTHETIC_RESEARCH" || d.geometry.scope !== d.scope)
    return null;
  const { game, cutoff, snapshotId, policy, normalization } = d.geometry;
  const [home, away] = d.teams;
  const excluded = [...d.observed.excluded, ...d.observed.rejected];
  return (
    <article
      style={{ overflowWrap: "anywhere" }}
      aria-label="Matchup intelligence"
    >
      <header className="page-heading">
        <div>
          <div className="eyebrow">MAX-SPORTS / Synthetic NFL research</div>
          <h1>
            {away.team} at {home.team} · {game}
          </h1>
          <p>
            As of {cutoff} · MAX-PREDICT: {d.prediction.decision} ·{" "}
            {d.accuracy.reason}
          </p>
        </div>
      </header>
      <section className="panel">
        <h2>Observed fixture evidence</h2>
        <p>
          {d.observed.included.length} selected records · {excluded.length}{" "}
          exclusion or rejection records. Historical coverage and sample
          sufficiency unverified.
        </p>
        <details>
          <summary>Sources, exclusions and versions</summary>
          <p>
            {d.version} · {d.dossierId}
            <br />
            Schedule {d.observed.scheduleId}
            <br />
            Snapshot {snapshotId} · {policy} · {normalization} ·{" "}
            {d.matchingPolicy}
          </p>
          {excluded.map((x) => (
            <p key={x.id}>
              {x.reason} · {x.id}
            </p>
          ))}
          {d.observed.included.map((x) => (
            <p key={x.id}>
              {x.reference} · {x.quality} · {x.id} · SHA-256 {x.fingerprint}
            </p>
          ))}
        </details>
      </section>
      <h2>Derived measurements · SICM-001</h2>
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit,minmax(min(100%,320px),1fr))",
          gap: "1rem",
        }}
      >
        {d.teams.map((t, i) => (
          <section className="panel" key={t.team}>
            <h3>
              {i ? "Away" : "Home"} · {t.team}
            </h3>
            <p>
              {t.status} · Coherence index: {t.ci ?? "Unavailable"}
            </p>
            {Object.entries(t.results).map(([key, r]) => (
              <details key={key}>
                <summary>
                  {labels[key]} ({key}) ·{" "}
                  {r.score ?? r.status.replaceAll("_", " ")}
                </summary>
                <p>
                  {r.explanation} {r.limitations}
                </p>
                {r.missing.length > 0 && <p>Missing: {r.missing.join(", ")}</p>}
                {r.rejected.map((x) => (
                  <p key={x.id}>
                    {x.reason} · {x.id}
                  </p>
                ))}
                <p>
                  Conflicts: {r.conflicts.join(", ") || "none"} · Evidence:{" "}
                  {r.evidence.join(", ") || "none"}
                </p>
              </details>
            ))}
            <details>
              <summary>{t.version} · Assessment references</summary>
              {t.id} · Specification {t.specHash}
            </details>
          </section>
        ))}
      </div>
      <section className="panel">
        <h2>Research interpretation · matched situations</h2>
        <p>
          {d.interpretation} Quarter panels and play rates are separate
          measures. No overall winner inferred.
        </p>
        <p>
          Rates in order: {home.team} defense / {away.team} offense /{" "}
          {away.team} defense / {home.team} offense. Only situations shared by
          all four contribute.
        </p>
        {d.comparisons.map((c) => (
          <details key={c.metric}>
            <summary>
              {c.metric} · {c.change} ·{" "}
              {c.beneficiary
                ? `Favors ${c.beneficiary}; vulnerability for ${c.beneficiary === home.team ? away.team : home.team}`
                : (c.reason ?? "No aligned advantage")}
            </summary>
            <p>
              Raw: {rates(c.raw?.values)}
              <br />
              Matched: {rates(c.matched?.values)} · Common weight {c.support}
            </p>
            {c.strata.map((s) => (
              <p key={s.label}>
                {s.label} · weight {s.weight} ·{" "}
                {s.events
                  .map((n, i) =>
                    s.exposures[i] ? `${n}/${s.exposures[i]}` : "Unavailable",
                  )
                  .join(" · ")}
              </p>
            ))}
          </details>
        ))}
      </section>
      <section className="panel">
        <h2>MAX-SIM · Scenario assumptions</h2>
        <p>
          Counts and changes from baseline are ordered defense / offense.{" "}
          {d.runs[0].limitation}
        </p>
        {d.runs.map((r) => (
          <details key={r.name}>
            <summary>
              {r.name} ·{" "}
              {r.reason
                ? `Withheld: ${r.reason}`
                : `${r.executedTrials} trials per measure`}
            </summary>
            <p>{r.assumption}</p>
            {r.outputs.map((o) => (
              <p key={o.metric}>
                {o.metric} ({o.dimension}) · {rates(o.rates)} · Events{" "}
                {o.events.join(" / ")} · Δ {o.delta.join(" / ")}
              </p>
            ))}
            <p>
              {r.algorithm} · Seed {r.seed} · Configured trials {r.trials} ·{" "}
              {r.fingerprint}
            </p>
          </details>
        ))}
      </section>
      <details>
        <summary>Raw geometry · before context matching</summary>
        <GeometryReview data={d.geometry} />
      </details>
    </article>
  );
}
