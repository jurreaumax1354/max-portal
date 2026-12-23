// Generate a private review copy from the same positions used by the Academy.
import { Chess } from "chess.js";
import { lessons } from "../apps/marketplace/src/chess/academyLessons.ts";

export function studySheet() {
  const sections = ["MAX-CHESS Academy | Endgame study\nPrivate review draft | Not for distribution",
    "White moves first. Uppercase pieces are White. K = king, Q = queen.\n" +
    "Write your move and mark each escape square before checking the answers."];
  const answers = [];
  for (const [index, lesson] of lessons.entries()) {
    const board = new Chess(lesson.fen);
    const solutions = board.moves({ verbose: true }).filter(move => {
      const after = new Chess(move.after);
      return lesson.id === "mate" ? after.isCheckmate() : after.isStalemate();
    });
    if (!solutions.length) throw Error("Unsolved lesson: " + lesson.id);
    const number = index + 1;
    sections.push(`${number}. ${lesson.title}\n${lesson.prompt}\n${board.ascii()}\nFEN: ${lesson.fen}\nMy move: ______`);
    answers.push(`${number}. ${solutions.map(move => move.san).join(", ")}\n` +
      (lesson.id === "mate" ? "Black is in check and has no legal reply. White wins."
        : "Black has no legal move but is not in check. The game is drawn."));
  }
  return [...sections, "Answer key | # means checkmate", ...answers].join("\n\n") + "\n";
}
