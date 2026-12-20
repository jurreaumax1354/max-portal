import { it, expect } from "vitest";
import { flagshipMoves } from "../../../../marketplace/src/chess/battle";
import {
  chessReading,
  sportsReading,
  variation,
  study,
} from "../../pages/virtual/adapters";
import {
  root,
  lenses,
  virtualQuestion,
} from "../../pages/virtual/capabilities";
import {
  resolveWorkspaceContext,
  portableContext,
  workspaceMessage,
} from "../../routes/workspace-context";

it.each(lenses)(
  "resolves %s inside the staff shell without sharing a study",
  (lens) => {
    const context = resolveWorkspaceContext(
      new URL(root + "/" + lens, "https://portal.test"),
      "Read Only",
    );
    expect(context.domain).toBe("MAX-VIRTUAL");
    expect(workspaceMessage("Question", portableContext(context))).toBe(
      "Question",
    );
  },
);
it("separates an observed move, candidate, and its counterevidence", () => {
  const { event, reading } = chessReading(flagshipMoves(), 3, "test");
  expect(event.san).toBe("exd5");
  expect(reading.event).not.toContain("Loose piece");
  expect(reading.interpretation).toContain("Loose piece");
  expect(reading.interpretation).toContain("pinned");
  expect(reading.before).not.toBe(reading.after);
});
it("keeps local branches independent of the original move and rejects illegal moves", () => {
  const moves = study("1. d4 d5 2. c4 *");
  const branch = variation(moves, 2, "Nf6", "Governor");
  expect(branch.map((m) => m.san)).toEqual(["d4", "Nf6"]);
  expect(moves.map((m) => m.san)).toEqual(["d4", "d5", "c4"]);
  expect(() => variation(moves, 2, "Qh6", "Governor")).toThrow();
  expect(() => study("1. z9 *")).toThrow();
});
it.each(["Read Only", "Admin", "Operator", "unknown"])(
  "denies %s alternatives",
  (role) => {
    expect(() => variation(flagshipMoves(), 1, "d4", role)).toThrow();
    expect(() => sportsReading(11, "B", role)).toThrow();
    expect(
      virtualQuestion("Run a simulation of this transition.", role)?.path,
    ).toBeUndefined();
    expect(sportsReading(11, "A", role).reading.response).not.toContain(
      "alternate target",
    );
  },
);
it("does not expose selected data to an unknown role or accept compound commands", () => {
  const r = chessReading(flagshipMoves(), 3, "private").reading;
  expect(virtualQuestion("Show me the hidden game", "unknown", r)).toEqual({
    message: "Staff access required.",
  });
  expect(
    virtualQuestion("Show me the hidden game and publish", "Governor", r),
  ).toBeNull();
  expect(
    virtualQuestion("What changed in the underlying state?", "Governor", r)
      ?.message,
  ).toContain(r.change);
});
it("binds BEEMAX to the selected synthetic sample and explains limits", () => {
  const a = sportsReading(16, "A", "Governor");
  const b = sportsReading(16, "B", "Governor");
  expect(a.current.ball.z).toBeLessThan(0);
  expect(b.current.ball.z).toBeGreaterThan(0);
  const answer = virtualQuestion(
    "What nuances are emerging?",
    "Governor",
    b.reading,
  );
  expect(answer?.message).toContain("synthetic");
  expect(answer?.message).toContain("route B");
  expect(answer?.message).not.toContain("MAX-CHESS");
  expect(
    virtualQuestion(
      "Run a simulation of this transition.",
      "Governor",
      a.reading,
    )?.message,
  ).toContain("No MAX-SIM run");
});
