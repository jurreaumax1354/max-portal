import type { Move } from "chess.js";
import { OPENING_CHAOS_SCAFFOLDS, evaluateDoctrineTelemetry } from "./maxChessDoctrine";
import { researchBoard, type ResearchRecord, type ReviewContext } from "./research";

export type Level = "Beginner" | "Intermediate" | "Expert";
const pieces = { p: "pawn", n: "knight", b: "bishop", r: "rook", q: "queen", k: "king" };

function explain(move: Move, level: Level) {
  const action = move.isKingsideCastle() || move.isQueensideCastle() ? "castles" :
    `moves the ${pieces[move.piece]} from ${move.from} to ${move.to}` +
    (move.captured ? `, capturing a ${pieces[move.captured]}` : "") +
    (move.promotion ? `, promoting to ${pieces[move.promotion]}` : "");
  return `${move.san}: ${move.color === "w" ? "White" : "Black"} ${action}` +
    (move.san.endsWith("#") ? " for checkmate" : move.san.endsWith("+") ? " with check" : "") +
    (level === "Expert" ? ` (${move.lan})` : "") + ".";
}

// Closed, read-only intent set. Never forward text to staff chat, account APIs or UCI.
export function guidance(question: string, level: Level, fen: string, context: ReviewContext) {
  const text = question.trim().toLowerCase();
  let board;
  try { board = researchBoard(fen); } catch { return "Invalid position. Import a legal FEN or PGN in Play."; }
  const history = context.moves.slice(0, context.ply);
  const last = history.at(-1);
  if (!text || text.length > 250 || /\b(staff|admin|account|execute|delete|purchase|approve|dispatch|payment)\b/.test(text))
    return "Only local chess questions are supported.";
  if (/\bfen\b/.test(text)) return board.fen();
  if (/\b(review|history|last move|played|previous)\b/.test(text)) {
    if (!last) return "No moves yet at this frame.";
    const events = history.filter(move => move.captured || /[+#]/.test(move.san));
    return `${context.source}: ${history.length} half-moves. ${explain(last, level)} Review captures and checks: ${events.slice(-8).map(m => m.san).join(", ") || "none yet"}. Select a move in Play to analyse that frame.`;
  }
  if (/\b(openings?|develop)\b/.test(text)) {
    const example = OPENING_CHAOS_SCAFFOLDS.find(line => line.targetMove === "1. " + history[0]?.san);
    return "Develop minor pieces, contest the centre and check king safety. " +
      (example ? `Illustrative line for this first move: ${example.pgn}. ${example.trapSummary}` : "See the opening examples in the review lab.");
  }
  if (/\bend ?games?\b/.test(text)) return "In an endgame, check king activity and passed pawns. Count the moves to promotion and compare the defender’s route before pushing.";
  if (/\b(strategy|strategic|pressure|plan|tactics?|tactical|checks|captures)\b/.test(text)) {
    const forcing = board.moves({ verbose: true }).filter(m => m.captured || /[+#]/.test(m.san));
    const stats = evaluateDoctrineTelemetry(fen);
    return `Legal captures or checks: ${forcing.map(m => m.san).join(", ") || "none"}. Check the opponent’s reply before committing. ` +
      (level === "Beginner" ? "Look for an unprotected piece." :
        `MAX heuristic · attacks around kings: White ${stats.kingRingDanger.white}, Black ${stats.kingRingDanger.black}. Inspect contested squares: ${stats.fractureSquares.join(", ") || "none flagged"}.`);
  }
  if (/\b(legal moves|what can i play|possible moves)\b/.test(text))
    return board.moves().join(", ") || context.status;
  if (/\b(turn|who|status|check|checkmate|draw|legal|whose)\b/.test(text))
    return `${context.status} · ${board.moves().length} legal moves on the board.`;
  if (/\b(analy[sz]e|analysis|best|candidates?|compare|variations?|suggest|recommend|engine|evaluate|play next)\b/.test(text))
    return null; // Only this intent requests a bounded engine search.
  const token = question.match(/\b(?:[KQRBN]?[a-h]?[1-8]?x?[a-h][1-8](?:=?[QRBN])?|O-O(?:-O)?)\b/)?.[0];
  if (token) {
    if (last?.san.replace(/[+#]$/, "") === token) return explain(last, level);
    try { return explain(board.move(token), level); } catch { return "That move is not legal here. Check the displayed position and notation."; }
  }
  return "Ask about the last move, legal moves, tactics, strategy, openings, endgames or compare candidates.";
}

export function interpret(record: ResearchRecord, level: Level) {
  const [best, next] = record.evidence.lines;
  const gap = next && best.score.type === "cp" && next.score.type === "cp" &&
    best.score.bound === "exact" && next.score.bound === "exact"
    ? `The first line scores ${best.score.value - next.score.value} centipawns above the second at this depth. `
    : "Following the provider’s ranking. ";
  return gap + record.candidates.map(({ san, rank, kingRingDanger }) => {
    const first = researchBoard(record.fen).move(san[0]);
    const reply = san[1] ? ` One continuation is ${san[1]}.` : "";
    return `Line ${rank} · ${explain(first, level)}` + (level === "Beginner" ? "" : reply) +
      (level === "Expert" ? ` After move one, king-ring attacks W/B: ${kingRingDanger.white}/${kingRingDanger.black}.` : "");
  }).join(" ");
}
