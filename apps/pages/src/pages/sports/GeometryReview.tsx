import type { geometry } from "../../../../../services/sports-data/nfl-geometry";
export type GeometryReviewData = {
  scope: "SYNTHETIC_RESEARCH";
  game: string;
  cutoff: string;
  snapshotId: string;
  geometryId: string;
  geometryPolicy: string;
  sides: ReturnType<typeof geometry>;
  limitation: string;
  excluded: number;
};
function rate(r: {
  numerator: number;
  denominator: number;
  observed: number | null;
  coverage: string;
}) {
  return r.observed === null
    ? "No exposure"
    : `${r.numerator}/${r.denominator} · ${(100 * r.observed).toFixed(1)}%${r.coverage === "INCOMPLETE" ? " (incomplete)" : ""}`;
}
export default function GeometryReview({ data }: { data: GeometryReviewData }) {
  if (data.scope !== "SYNTHETIC_RESEARCH") return null;
  return (
    <section className="panel table-wrap" aria-label="NFL matchup research">
      <div className="eyebrow">Synthetic NFL research · No forecast</div>
      <h2>Matchup geometry · {data.game}</h2>
      <p>
        As of <time>{data.cutoff}</time> · {data.excluded} excluded observations
      </p>
      <p>{data.limitation}</p>
      {data.sides.map(({ team, opponent, defense, protection, findings }) => (
        <section key={team}>
          <h3>
            {team} defense vs {opponent} offense
          </h3>
          <table>
            <thead>
              <tr>
                <th>Measure</th>
                <th>Defense</th>
                <th>Offense</th>
                <th>Observed alignment</th>
              </tr>
            </thead>
            <tbody>
              {findings.map((f) => (
                <tr key={f.metric}>
                  <th scope="row">{f.metric}</th>
                  <td>{rate(defense.rates[f.metric])}</td>
                  <td>{rate(protection.rates[f.metric])}</td>
                  <td>{f.explanation}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <details>
            <summary>Pass protection by situation</summary>
            {protection.contexts.map((c) => (
              <p key={c.label}>
                {c.label}: pressure {rate(c.rates.pressure)}, sacks{" "}
                {rate(c.rates.sack)}
              </p>
            ))}
          </details>
        </section>
      ))}
      <details>
        <summary>Evidence references</summary>
        <p style={{ overflowWrap: "anywhere" }}>
          {data.geometryPolicy} · Snapshot {data.snapshotId} · Analysis{" "}
          {data.geometryId}
        </p>
      </details>
    </section>
  );
}
