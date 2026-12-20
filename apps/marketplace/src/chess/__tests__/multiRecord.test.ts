import { expect, it, vi } from "vitest";
import { detachMatch, verifyMatch } from "../detachedMatch";
import { commandReceipt } from "../commandReceipt";
import { openReviewCase, openUnofficialReview } from "../../../../../icvs/unofficialChessReview";
import first from "../../../../pages/src/pages/unofficialMatch.json?raw";
import second from "../../../../pages/src/pages/unofficialMatchB.json?raw";
import type { MatchSnapshot } from "../localMatchAuthority";

function value(result: { ok: true; value: MatchSnapshot } | { ok: false; code: string }) {
  if (!result.ok) throw Error(result.code);
  return result.value;
}

it("reconciles two interleaved games through lost replies, reanalysis and independent decisions", async () => {
  vi.resetModules();
  const { createLocalMatchAuthority } = await import("../localMatchAuthority");
  const { authority, players } = createLocalMatchAuthority(["Amber", "Indigo", "Jade", "Copper"]);
  const games = [first, second].map(text => {
    const { snapshot, recordedAt } = JSON.parse(text);
    const sides = [players.get(snapshot.seats.w)!, players.get(snapshot.seats.b)!];
    const { matchId } = value(authority.create(sides[0]));
    value(authority.join(matchId, sides[1]));
    return { matchId, sides, recordedAt, text, read: () => value(authority.reconnect(matchId, sides[0])) };
  });
  const [a, b] = games;
  const both = () => games.map(game => game.read());
  function queue(game: typeof a, index: number, san: string, target = game.matchId) {
    const player = game.sides[index % 2];
    const command = { matchId: target, commandId: (game === a ? "ply-" : "second-") + (index + 1),
      playerId: player.playerId, expectedVersion: index + 1, san };
    return { command, deliver: () => authority.move(player, command) };
  }
  function reject(msg: ReturnType<typeof queue>, code: string) {
    const before = both();
    expect(msg.deliver()).toEqual({ ok: false, code });
    expect(both()).toEqual(before);
  }
  const lost = queue(a, 0, "f3");
  const early = queue(b, 1, "e5");
  reject(early, "stale-version");
  reject(queue(a, 0, "f3", b.matchId), "invalid-assignment");
  lost.deliver();
  value(authority.disconnect(a.matchId, a.sides[0]));
  const delayed = value(queue(b, 0, "e4").deliver());
  value(early.deliver());
  expect(commandReceipt(a.read(), lost.command)).toBe("accepted");
  expect(commandReceipt(b.read(), lost.command)).toBe("wrong-match");
  reject(lost, "duplicate-command");
  reject(lost, "duplicate-command");
  const stale = queue(b, 0, "d4");
  stale.command.commandId = "alternative";
  reject(stale, "stale-version");
  expect(delayed.version).toBeLessThan(b.read().version);
  for (const [i, san] of ["e5", "g4", "Qh4#"].entries()) {
    value(queue(a, i + 1, san).deliver());
    value(queue(b, i + 2, ["Bc4", "Nc6", "Qh5"][i]).deliver());
  }
  value(queue(b, 5, "Nf6").deliver());
  value(queue(b, 6, "Qxf7#").deliver());
  const final = both();
  const desks = [];
  for (const [i, game] of games.entries()) {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(game.recordedAt));
    const record = await detachMatch(final[i]).finally(() => vi.useRealTimers());
    expect(Object.isFrozen(record)).toBe(true);
    expect(record.text).toBe(game.text);
    const desk = await openReviewCase(i ? "B" : "A", record.text);
    const { source, analysis } = desk.read();
    expect(source.recordId).toBe(record.digest);
    expect(source.snapshot).toEqual(final[i]);
    const again = source.analyse();
    expect(again.id).not.toBe(analysis.id);
    expect(again.totals).toEqual(analysis.totals);
    expect(() => source.analyse(-1)).toThrow();
    expect(source.accepts(again) && source.accepts(analysis)).toBe(true);
    desk.submit(desk.read(), "start", "Inspect " + game.matchId);
    desks.push(desk);
  }
  const [left, right] = desks;
  const prior = left.read();
  const other = right.read();
  expect(prior.source.accepts(other.analysis)).toBe(false);
  expect(prior.source.recordId).not.toBe(other.source.recordId);
  left.submit(prior, "review", "Black mate");
  const rejected = right.submit(other, "reject", "White case only");
  left.submit(left.read(), "reopen", "Second opinion");
  expect(() => left.submit(prior, "reject", "stale")).toThrow();
  expect(right.read()).toEqual(rejected);
  expect(left.read().history.map(entry => entry.reason)).toEqual(["Inspect local-match-1", "Black mate", "Second opinion"]);
  for (const desk of desks) {
    const { history, reviewId, source, analysis } = desk.read();
    for (const receipt of history) expect(receipt).toMatchObject({ reviewId, recordId: source.recordId,
      matchId: source.snapshot.matchId, analysisId: analysis.id, reviewer: null, classification: "synthetic-unofficial" });
  }
  expect(both()).toEqual(final);
});

it("rejects digest substitution even with a colliding local identifier", async () => {
  const { source } = (await openReviewCase("A", first)).read();
  await expect(verifyMatch(second.replace("local-match-2", "local-match-1"), source.recordId)).rejects.toThrow();
  await expect(openReviewCase("B", first)).rejects.toThrow();
  await expect(openReviewCase("A", second)).rejects.toThrow();
  await expect(openUnofficialReview(first, "untrusted")).rejects.toThrow();
});

it("scopes actions to a particular case even for two reviews of the same record", async () => {
  const [a, b, c] = await Promise.all([openReviewCase("A", first), openReviewCase("A", first), openReviewCase("B", second)]);
  const initial = a.read();
  expect(initial.reviewer).toBeNull();
  expect(initial.reviewId).not.toBe(b.read().reviewId);
  expect(() => a.submit(b.read(), "start", "wrong case")).toThrow();
  expect(() => a.submit(c.read(), "start", "wrong record")).toThrow();
  expect(() => a.submit({ ...initial }, "start", "copied")).toThrow();
  const active = a.submit(initial, "start", "first");
  expect(() => a.submit(initial, "start", "first")).toThrow();
  a.submit(active, "block", "issue");
  expect(() => a.submit(active, "block", "issue")).toThrow();
  expect(a.read().history).toHaveLength(2);
  expect(b.read().history).toEqual([]);
  expect(c.read().history).toEqual([]);
});
