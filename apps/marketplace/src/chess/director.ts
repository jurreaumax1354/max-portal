import type { AnalysisEvent, Observation } from "./events";
import { evaluateDoctrineTelemetry } from "./maxChessDoctrine";

type Phase =
  "Development" | "Middlegame" | "Simplification" | "Endgame" | "Unclear";

// Ignore clocks and move numbers. A tactical check is an overlay, never a phase.
function structure(fen: string): Phase {
  const ranks = fen.split(" ")[0].split("/");
  const pieces = ranks.join("").toLowerCase();
  const officers = pieces.match(/[nbrq]/g)?.length ?? 0;
  const pawns = pieces.match(/p/g)?.length ?? 0;
  const home =
    (ranks[0].match(/[nb]/g)?.length ?? 0) +
    (ranks[7].match(/[NB]/g)?.length ?? 0);
  if (officers <= 2 || (!pieces.includes("q") && officers <= 4))
    return "Endgame";
  if (officers >= 12 && home >= 5 && pawns >= 12) return "Development";
  if (home < 5 || officers < 12) return "Middlegame";
  return "Unclear";
}

function response(events: AnalysisEvent[], i: number): Observation | undefined {
  const opportunity = events[i];
  if (!opportunity.attacks.length) return;
  const reply = events[i + 1],
    follow = events[i + 2];
  const targets = new Set(opportunity.attacks);
  if (!reply)
    return {
      kind: "calculation",
      text: "No recorded reply. Conversion is unknown.",
    };
  if (reply.captured === opportunity.lineage)
    return {
      kind: "fact",
      text: `Interruption: ${reply.san} removed the attacking piece at ply ${reply.ply}.`,
    };
  if (
    follow?.captured &&
    follow.lineage === opportunity.lineage &&
    targets.has(follow.to) &&
    reply.to !== follow.to &&
    follow.captured !== reply.rook
  )
    return {
      kind: "candidate",
      text: `Possible conversion: ${follow.san} took a target on ${follow.to} at ply ${follow.ply}.`,
      counterevidence: "A recapture or stronger reply may offset the gain.",
    };
  if (targets.has(reply.from) || (reply.rook && reply.changes.some(c => c.origin === reply.rook && targets.has(c.prior.square))))
    return {
      kind: "fact",
      text: `A target moved away with ${reply.san} at ply ${reply.ply}.`,
    };
  return {
    kind: "calculation",
    text: follow
      ? "No matching capture on the next turn. The long-term outcome is unknown."
      : "The next turn is missing. Conversion is unknown.",
  };
}

export function direct(events: AnalysisEvent[]) {
  if (!events.length) return [];
  let prior = evaluateDoctrineTelemetry(events[0].before);
  let phase = structure(events[0].before);
  let previousProposal: Phase = phase;
  return events.map((event, i) => {
    const telemetry = evaluateDoctrineTelemetry(event.after);
    const delta = Number(
      (telemetry.pressureScore - prior.pressureScore).toFixed(2),
    );
    const mover = event.color === "w" ? "white" : "black";
    const relief =
      prior.kingRingDanger[mover] - telemetry.kingRingDanger[mover];
    prior = telemetry;
    const exchange =
      events
        .slice(Math.max(0, i - 3), i + 1)
        .filter((e) => e.capturedPiece && e.capturedPiece !== "p").length >= 2;
    const shape = structure(event.after);
    const proposal = exchange && shape !== "Endgame" ? "Simplification" : shape;
    const previous = phase;
    if (proposal === previousProposal) phase = proposal;
    previousProposal = proposal;
    const changed = event.changes.filter(
      (c) => c.next && c.prior.roles.join() !== c.next.roles.join(),
    );

    const pivot = Boolean(
      event.san.endsWith("#") ||
      (Math.abs(event.materialDelta) >= 3 &&
        (event.check || Math.abs(delta) >= 5) &&
        changed.length >= 2),
    );
    const observations: Observation[] = [...event.observations];
    observations.push({
      kind: "calculation",
      text: `Weighted pressure shift ${delta} (White minus Black). Moving side’s king-ring danger change: ${-relief}.`,
    });
    if (pivot)
      observations.push({
        kind: "candidate",
        text: "Review this junction: mate or a major material change with tactical and role evidence.",
        counterevidence:
          "Material can return in an exchange. This marker does not establish a decisive mistake.",
      });
    const reply = response(events, i);
    if (reply) observations.push(reply);
    const caption = `${event.color === "w" ? "White" : "Black"} ${event.captured ? "takes on" : "moves to"} ${event.to}${event.check ? " with check" : ""}. ${changed.length} pieces changed observed role.`;
    observations.push({ kind: "narrative", text: caption });
    return {
      ...event,
      observations,
      phase,
      transition: i === 0 || previous !== phase,
      delta,
      relief,
      pivot,
      caption,
      reply,
      transformations: changed.length,
    };
  });
}
