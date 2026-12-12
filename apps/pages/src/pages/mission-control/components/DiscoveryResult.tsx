import { discoverySections } from "../../../../../../icvs/max-layer";

export function DiscoveryResult({ result, awaitingReview }: { result: Record<string, unknown>; awaitingReview: boolean }) {
  const handoff = result.handoff as {
    titles: string[]; bestFormat: string; recommendation: string; rationale: string;
    book: number; documentary: number; research: number; framework: number;
  };
  return <section aria-label="MAX-LAYER discovery package">
    <p>This is an assessment of the idea. Its hypotheses and recommendations are not verified research findings.</p>
    <dl>{discoverySections.map(([key, label]) => <div key={key}>
      <dt><strong>{label}</strong></dt><dd>{String(result[key] ?? "")}</dd>
    </div>)}</dl>
    <h4>ICV handoff package</h4>
    <p><strong>Recommendation:</strong> {handoff.recommendation} · {handoff.rationale}</p>
    <p><strong>Best format:</strong> {handoff.bestFormat}</p>
    <p>Book {handoff.book}/10 · Documentary {handoff.documentary}/10 · Research {handoff.research}/10 · Framework {handoff.framework}/10</p>
    <ul aria-label="Title options">{handoff.titles.map((title, index) => <li key={index}>{title}</li>)}</ul>
    {awaitingReview && <p>Approving this step sends the central question above to the configured research source. Reject the step if the idea needs revision or should stop here.</p>}
  </section>;
}
