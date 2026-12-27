import { createHash } from "node:crypto";
import { Chess } from "chess.js";
import { expect, it } from "vitest";
import { openReviewCase, openUnofficialReview } from "../../../../../icvs/unofficialChessReview";
import match from "../../../../pages/src/pages/unofficialMatch.json?raw";
import { direct } from "../director";
import { buildEvents } from "../events";
import { renderEvidence } from "../renderEvidence";

it("ties a full analysis export to move evidence, independent of replay cursor and source label", async () => {
  const game = new Chess();
  game.move("e4");
  game.move("e5");
  const history = game.history({ verbose: true });
  const start = await renderEvidence(direct(buildEvents(history, "first view")), 0);
  const end = await renderEvidence(direct(buildEvents(history, "second view")), 2);
  const expected = createHash("sha256").update(JSON.stringify([
    history[0].before, history.map(move => [move.san, move.after]),
  ])).digest("hex");
  expect(start.provenance).toMatchObject({ selectedPly: 0, scope: "full-record", moveRecordSha256: expected });
  expect(end.provenance).toMatchObject({ selectedPly: 2, classification: "unofficial-analysis", moveRecordSha256: expected });
  expect(end.scope).toEqual({ from: history[0].before, throughPly: 2, to: game.fen() });
  game.undo();
  game.move("c5");
  const different = await renderEvidence(direct(buildEvents(game.history({ verbose: true }), "second view")), 2);
  expect(different.provenance.moveRecordSha256).not.toBe(expected);
});

it("keeps a completed synthetic review and exported receipts unofficial and unattributed", async () => {
  const desk = await openReviewCase("A", match);
  await expect(openUnofficialReview(match, "synthetic-reviewer")).rejects.toThrow();
  const started = desk.submit(desk.read(), "start", "Inspect fixture");
  const reviewed = desk.submit(started, "review", "Consistent synthetic evidence");
  expect(reviewed.state).toBe("REVIEWED_UNOFFICIAL");
  expect(reviewed.reviewer).toBeNull();
  expect(reviewed.actions).toEqual(["reopen"]);
  const saved = await desk.checkpoint();
  for (const action of ["assign", "reassign", "publish", "record-official"] as const) {
    expect(() => desk.submit(reviewed, action as never, "Not allowed")).toThrow();
  }
  expect(await desk.checkpoint()).toEqual(saved);
  expect(JSON.parse(saved.text).history).toEqual(reviewed.history);
  expect(reviewed.history.every(receipt => receipt.reviewer === null &&
    receipt.classification === "synthetic-unofficial")).toBe(true);
});

it("rejects inconsistent evidence and keeps the verified sequence stable while hashing", async () => {
  const game = new Chess();
  game.move("e4");
  game.move("e5");
  const film = direct(buildEvents(game.history({ verbose: true }), "fixture"));
  await expect(renderEvidence(film, 3)).rejects.toThrow(/cursor/);
  const pending = renderEvidence(film, 1);
  film[1] = { ...film[1], before: film[0].before };
  const evidence = await pending;
  expect(evidence.events[1].before).toBe(film[0].after);
  await expect(renderEvidence(film, 1)).rejects.toThrow(/discontinuous/);
});
