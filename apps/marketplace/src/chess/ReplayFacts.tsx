import type { AnalysisEvent } from "./events";
import { replayFacts } from "./recordedMoveTotals";

export { replayFacts };

export default function ReplayFacts({ events, ply }: { events: readonly AnalysisEvent[]; ply: number }) {
  const counts = replayFacts(events, ply);
  return <details>
    <summary>Replay totals by side</summary>
    <p>Counts include only the recorded moves through the selected position. A move can count as both a capture and a check.</p>
    <table>
      <caption>Board facts through ply {ply}</caption>
      <thead><tr>{["Side", "Moves", "Captures", "Checks", "Promotions"].map(label =>
        <th key={label} scope="col">{label}</th>)}</tr></thead>
      <tbody>{(["w", "b"] as const).map(side => {
        const { moves, captures, checks, promotions } = counts[side];
        return <tr key={side}><th scope="row">{side === "w" ? "White" : "Black"}</th>
          <td>{moves}</td><td>{captures}</td><td>{checks}</td><td>{promotions}</td></tr>;
      })}</tbody>
    </table>
  </details>;
}
