import { Link } from "react-router-dom";

const departments = [
  ["Headquarters", "Programme decisions, evidence and approval boundaries", "Record decisions in existing governance workflows."],
  ["Arena", "Local match entry and lifecycle", "Send players to the Arena; report faults with a reproducible move sequence."],
  ["Intelligence Laboratory", "Position evidence and research review", "Load an authorised PGN in Battle Studio and compare evidence layers."],
  ["Academy", "Training exercises and feedback", "Use the local Academy drill; formal curricula need review."],
  ["Simulation Laboratory", "Analysis of alternative moves", "Use the development workspace for legal counterfactuals. No MAX-SIM job is connected."],
  ["Broadcast Centre", "Recorded match presentation", "Replay an approved record in Battle Studio."],
  ["Archive & Museum", "Provenance, licensing and historical records", "Export anonymous replay evidence and record source and rights separately."],
  ["Competition Directorate", "Formats, eligibility and result scrutiny", "Inspect local brackets as unofficial evidence. Official ratings are unavailable."],
  ["Player Development Centre", "Practice and comparative review", "Use the customer development workspace for private local study."],
  ["Commercial Directorate", "Offer intake, rights and release handoff", "Use existing Marketplace Operations under its own permissions. No chess offer is approved here."],
] as const;

/** Describes handoffs only. Roles and actions remain with the linked Portal routes. */
export default function MaxChessOperations({ arena }: { arena: string }) {
  return <details className="chess-board-area" aria-label="MAX-CHESS department handoffs">
    <summary>Department handoffs · operating scope</summary>
    <p>These are responsibility boundaries. They grant no staff permissions and create no commercial or competition records.</p>
    <dl>
      {departments.map(([name, remit, handoff]) => <div key={name}>
        <dt><strong>{name}</strong> · {remit}</dt>
        <dd>{handoff}</dd>
      </div>)}
    </dl>
    <nav className="chess-actions" aria-label="Existing governed workspaces">
      <a href={arena + "#academy"} target="_blank" rel="noopener noreferrer">Academy drill ↗</a>
      <Link to="/portal/departments">Portal Departments</Link>
      <Link to="/portal/marketplace">Marketplace Operations</Link>
    </nav>
  </details>;
}
