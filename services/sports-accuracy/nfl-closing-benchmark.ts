import {
  isUtc,
  verifyReconstruction,
  type NflReconstruction,
} from "../sports-data/nfl-pregame-reconstruction.js";

type GameIdentity = Pick<
  NflReconstruction,
  "game" | "home" | "away" | "kickoff" | "scope"
>;

export interface ClosingLine extends GameIdentity {
  kind: "PREGAME_CLOSE";
  book: string;
  reference: string;
  quotedAt: string;
  receivedAt: string;
  /** Home handicap: negative for the home favorite. */
  homeSpread: number;
}

export interface FinalResult extends GameIdentity {
  status: "FINAL";
  reference: string;
  finalizedAt: string;
  homeScore: number;
  awayScore: number;
}

const sameGame = (a: GameIdentity, b: GameIdentity) =>
  a.game === b.game &&
  a.home === b.home &&
  a.away === b.away &&
  a.kickoff === b.kickoff &&
  a.scope === b.scope;
const score = (points: number) => Number.isSafeInteger(points) && points >= 0;

/** Read-only retrospective comparison. Does not modify the prediction receipt. */
export async function compareClosingLine(
  entry: NflReconstruction,
  line: ClosingLine,
  final?: FinalResult,
) {
  if (!(await verifyReconstruction(entry)))
    throw Error("Reconstruction digest mismatch");
  if (
    !sameGame(entry, line) ||
    line.kind !== "PREGAME_CLOSE" ||
    !line.book?.trim() ||
    !line.reference?.trim() ||
    ![entry.kickoff, line.quotedAt, line.receivedAt].every(isUtc) ||
    line.quotedAt >= entry.kickoff ||
    line.quotedAt > line.receivedAt ||
    !Number.isSafeInteger(2 * line.homeSpread)
  )
    throw Error("Ineligible or mismatched closing line");
  if (
    final &&
    (!sameGame(entry, final) ||
      final.status !== "FINAL" ||
      !final.reference?.trim() ||
      !isUtc(final.finalizedAt) ||
      final.finalizedAt <= entry.kickoff ||
      !score(final.homeScore) ||
      !score(final.awayScore))
  )
    throw Error("Ineligible or mismatched final result");

  const actualEdge = final
    ? final.homeScore - final.awayScore + line.homeSpread
    : null;
  const modelEdge = entry.projection
    ? Number((entry.projection.homeMargin + line.homeSpread).toFixed(4))
    : null;
  const selection = !modelEdge ? null : modelEdge > 0 ? "HOME" : "AWAY";
  const cover =
    actualEdge === null
      ? null
      : actualEdge === 0
        ? "PUSH"
        : actualEdge > 0
          ? "HOME"
          : "AWAY";
  const grade =
    !selection || !cover
      ? null
      : cover === "PUSH"
        ? "PUSH"
        : selection === cover
          ? "WIN"
          : "LOSS";
  return {
    kind: "RETROSPECTIVE_CLOSE_COMPARISON" as const,
    reconstructionId: entry.id,
    book: line.book,
    lineRef: line.reference,
    finalRef: final?.reference ?? null,
    homeSpread: line.homeSpread,
    modelEdge,
    actualEdge,
    selection,
    cover,
    grade,
  };
}
