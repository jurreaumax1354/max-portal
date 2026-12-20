import type { Move } from "chess.js";
import { buildEvents } from "../../../../marketplace/src/chess/events";
import {
  pressureShift,
  pieceCareer,
} from "../../../../marketplace/src/chess/battle";
import { replayAt, readStudy } from "../../../../marketplace/src/chess/study";
import {
  demoState,
  type PassOption,
  type Point,
} from "../../components/sports-replay/demo-play";
import { rolePolicy } from "../../security/RolePolicy";
import type { Reading } from "./capabilities";

export function study(text: string) {
  if (text.length > 4000) throw Error("Study too long");
  const moves = readStudy(text, "PGN").history({ verbose: true });
  if (moves.length > 80) throw Error("Too many moves");
  return moves;
}

// A one-ply local variation replaces the observed move, never the saved line.
export function variation(
  moves: Move[],
  ply: number,
  san: string,
  role: string,
) {
  if (!rolePolicy(role).canOperateSimulations) throw Error("Governor required");
  const board = replayAt(moves, ply - 1);
  if (
    !moves[ply - 1] ||
    san === moves[ply - 1].san ||
    !board.moves().includes(san)
  )
    throw Error("Choose another legal move");
  return [...moves.slice(0, ply - 1), board.move(san, { strict: true })];
}
export function chessReading(moves: Move[], ply: number, source: string) {
  const prefix = moves.slice(0, ply);
  const event = buildEvents(prefix, source)[ply - 1];
  const board = replayAt(moves, ply);
  const shift = pressureShift(event.before, event.after);
  const hypotheses = event.observations.filter(
    (o) => o.kind === "candidate" || o.kind === "experimental",
  );
  const movement = shift.largest
    .map(
      (square) =>
        square.square + " " + (square.delta > 0 ? "+" : "") + square.delta,
    )
    .join(", ");
  const reading: Reading = {
    source: source + " · " + event.schema + " · ply " + ply,
    event: event.observations[0].text,
    change:
      "Largest net pressure shifts: " +
      (movement || "none") +
      ". Positive values favour White in this heuristic.",
    relations:
      "Defenders of " +
      event.to +
      ": " +
      (event.defenders.join(", ") || "none") +
      " · challengers: " +
      (event.challengers.join(", ") || "none") +
      " · targets: " +
      (event.attacks.join(", ") || "none") +
      ".",
    interpretation:
      hypotheses
        .map((o) => o.text + " " + (o.counterevidence ?? ""))
        .join(" ") ||
      "No candidate or repeat-deployment signal reported at this ply.",
    possibility:
      "Legal replies (" +
      board.moves().length +
      "): " +
      (board.moves().slice(0, 8).join(", ") || "none") +
      ". No ranking.",
    response:
      "Piece path: " +
      pieceCareer(prefix, ply).join(" → ") +
      ". Compare an alternative without changing the study.",
    before: event.before,
    after: event.after,
  };
  return { reading, board, event, shift };
}
const position = (point: Point) =>
  "(" + point.x.toFixed(2) + ", " + point.z.toFixed(2) + ")";
export function sportsReading(step: number, option: PassOption, role: string) {
  if (option !== "A" && !rolePolicy(role).canOperateSimulations)
    throw Error("Governor required");
  const previous = demoState((step - 1) / 16, option);
  const current = demoState(step / 16, option);
  const other = rolePolicy(role).canOperateSimulations
    ? demoState(step / 16, option === "A" ? "B" : "A")
    : undefined;
  const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z);
  const nearest = current.players
    .filter((p) => p.team === "defense")
    .sort(
      (a, b) =>
        distance(a.position, current.target) -
        distance(b.position, current.target),
    )[0];
  const reading: Reading = {
    source:
      "MAX-SPORTS · synthetic demo-play.ts · route " +
      option +
      " · " +
      step / 2 +
      "s",
    event:
      "Ball " +
      position(previous.ball) +
      " → " +
      position(current.ball) +
      " m on the horizontal plane.",
    change:
      "Ball height " +
      previous.ballHeight.toFixed(2) +
      " → " +
      current.ballHeight.toFixed(2) +
      " m. Target " +
      position(current.target) +
      ".",
    relations:
      "Handler → teammate " +
      option +
      " · nearest defender to target: " +
      nearest.label +
      " at " +
      distance(nearest.position, current.target).toFixed(2) +
      " m.",
    interpretation:
      "Spacing is geometric. Defensive pressure, intent and actual field of view are unknown.",
    possibility:
      "Two scripted pass routes; no win or completion probabilities.",
    response: !other
      ? "Governor access required to compare routes."
      : "The alternate target at this time is " +
        position(other.target) +
        ". Neither branch models a defensive response.",
    before: position(previous.ball),
    after: position(current.ball),
  };
  return { reading, current };
}
