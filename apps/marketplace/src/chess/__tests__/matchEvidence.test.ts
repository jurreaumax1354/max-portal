import { expect, it, vi } from "vitest";
import { createLocalMatchAuthority, type MatchSnapshot } from "../localMatchAuthority";
import { commandReceipt } from "../commandReceipt";
import { detachMatch, verifyMatch } from "../detachedMatch";
import { openUnofficialReview } from "../../../../../icvs/unofficialChessReview";
import fixture from "../../../../pages/src/pages/unofficialMatch.json?raw";

function unwrap(result: ReturnType<ReturnType<typeof createLocalMatchAuthority>["authority"]["create"]>) {
  if (!result.ok) throw Error(result.code);
  return result.value;
}

function session(create = createLocalMatchAuthority) {
  const { authority, players } = create(["Amber", "Indigo"]);
  const white = players.get("Amber")!;
  const black = players.get("Indigo")!;
  const { matchId } = unwrap(authority.create(white));
  unwrap(authority.join(matchId, black));
  const read = () => unwrap(authority.reconnect(matchId, white));
  function queue(actor: typeof white, san: string, commandId: string, expectedVersion: number, playerId = actor.playerId) {
    const command = { matchId, commandId, san, expectedVersion, playerId };
    return {
      status: () => commandReceipt(read(), command),
      deliver: () => authority.move(actor, command),
    };
  }
  function reject(message: ReturnType<typeof queue>, code: string) {
    const before = read();
    expect(message.deliver()).toEqual({ ok: false, code });
    expect(read()).toEqual(before);
  }
  return { white, black, authority, matchId, queue, reject, read };
}

it("evaluates delayed deliveries at receipt and reconciles lost acknowledgements", () => {
  const { white, black, authority, matchId, queue, reject, read } = session();
  const first = queue(white, "e4", "first", 1);
  const alternative = queue(white, "d4", "alternate", 1);
  const reply = queue(black, "c5", "reply", 2);
  reject(reply, "stale-version");
  reject(queue(black, "c5", "early", 1), "out-of-turn");
  authority.disconnect(matchId, white);
  expect(read()).toMatchObject({ version: 1, turn: "w", history: [] });
  expect(first.status()).toBe("unconfirmed");
  const saved = unwrap(first.deliver());
  authority.disconnect(matchId, white);
  expect(read()).toEqual(saved);
  expect(first.status()).toBe("accepted");
  expect(queue(white, "d4", "first", 1).status()).toBe("conflict");
  expect(queue(black, "e4", "first", 1).status()).toBe("conflict");
  expect(commandReceipt(saved, { matchId: "elsewhere", playerId: white.playerId, expectedVersion: 1,
    san: "e4", commandId: "first" })).toBe("wrong-match");
  reject(first, "duplicate-command");
  expect(first.status()).toBe("accepted");
  expect(unwrap(reply.deliver()).turn).toBe("w");
  reject(alternative, "stale-version");
  expect(alternative.status()).toBe("unconfirmed");
  expect(read().history.map(m => m.commandId)).toEqual(["first", "reply"]);
});

it("rejects side substitution and another player's command after reconnect", () => {
  const { white, black, authority, matchId, queue, reject, read } = session();
  const saved = unwrap(queue(white, "e4", "first", 1).deliver());
  authority.disconnect(matchId, black);
  expect(authority.reconnect(matchId, { ...white })).toEqual({ ok: false, code: "unknown-player" });
  expect(unwrap(authority.reconnect(matchId, black))).toEqual(saved);
  reject(queue(black, "e4", "first", 1, white.playerId), "invalid-assignment");
  reject(queue(black, "c5", "first", 2), "duplicate-command");
  expect(read()).toEqual(saved);
});

async function evidence(state: MatchSnapshot) {
  const record = await detachMatch(state);
  return verifyMatch(record.text, record.digest);
}

it("links reordered authority play through terminal reconstruction to the pinned staff receipt", async () => {
  // Recreate the fixture producer's fresh JS realm and recorded capture instant.
  vi.resetModules();
  const { createLocalMatchAuthority: fresh } = await import("../localMatchAuthority");
  const { white, black, authority, matchId, queue, reject, read } = session(fresh);
  const late = queue(white, "e4", "late", 1);
  const reply = queue(black, "e5", "ply-2", 2);
  reject(reply, "stale-version");
  unwrap(queue(white, "f3", "ply-1", 1).deliver());
  unwrap(reply.deliver());
  authority.disconnect(matchId, white);
  const prefix = await evidence(read());
  const earlier = prefix.analyse();
  expect(prefix.snapshot.turn).toBe("w");
  unwrap(queue(white, "g4", "ply-3", 3).deliver());
  const final = unwrap(queue(black, "Qh4#", "ply-4", 4).deliver());
  reject(late, "match-completed");
  reject(reply, "duplicate-command");
  const verified = await evidence(final);
  expect(verified.snapshot).toEqual(final);
  expect(verified.analyse().totals.b.checks).toBe(1);
  expect(earlier.through).toBe(2);
  expect(verified.accepts(earlier)).toBe(false);
  vi.useFakeTimers();
  vi.setSystemTime(new Date(JSON.parse(fixture).recordedAt));
  const captured = await detachMatch(final).finally(() => vi.useRealTimers());
  expect(captured.text).toBe(fixture);
  const review = await openUnofficialReview(captured.text, null);
  const { source, analysis } = review.read();
  expect(source.snapshot).toEqual(final);
  expect(source.recordId).toBe(captured.digest);
  expect(source.accepts(analysis)).toBe(true);
  expect(analysis.totals).toEqual(verified.analyse().totals);
  const original = JSON.stringify([source.snapshot, analysis]);
  review.act("start", "Inspect history");
  const closed = review.act("review", "Mate confirmed in synthetic replay");
  expect(closed.history[1]).toMatchObject({ recordId: source.recordId, analysisId: analysis.id,
    matchId: source.snapshot.matchId, reviewer: null, provenance: "VERIFIED_SOURCE", next: "REVIEWED_UNOFFICIAL" });
  expect(JSON.stringify([source.snapshot, analysis])).toBe(original);
  expect(read()).toEqual(final);
});

it("isolates immutable analyses, new runs, partial boundaries and unrelated matches", async () => {
  const a = session();
  const source = await evidence(unwrap(a.queue(a.white, "e4", "a", 1).deliver()));
  const first = source.analyse();
  const second = source.analyse();
  expect(first.id).not.toBe(second.id);
  expect(first.totals).toEqual(second.totals);
  expect(source.analyse(0).totals.w.moves).toBe(0);
  expect(() => source.analyse(2)).toThrow();
  expect(() => Object.assign(first.totals.w, { moves: 7 })).toThrow();
  expect(() => Object.assign(source.snapshot.history[0], { san: "d4" })).toThrow();
  expect(source.accepts(first)).toBe(true);
  expect(source.accepts({ ...first, method: "unsupported" })).toBe(false);
  expect((await evidence(session().read())).accepts(first)).toBe(false);
  expect(source).not.toHaveProperty("move");
  expect(first).not.toHaveProperty("winner");
});

it.each(["missing ID", "history changed", "truncated", "wrong turn", "invalid version", "bad outcome", "duplicate ID"])(
  "rejects even rehashed inconsistent records: %s", async fault => {
    const { snapshot } = JSON.parse(fixture);
    switch (fault) {
      case "missing ID": delete snapshot.matchId; break;
      case "history changed": snapshot.history[0].san = "e4"; break;
      case "truncated": snapshot.history.pop(); break;
      case "wrong turn": snapshot.turn = "w"; break;
      case "invalid version": snapshot.history[1].version++; break;
      case "bad outcome": snapshot.outcome.result = "1-0"; break;
      case "duplicate ID": snapshot.history[1].commandId = "ply-1"; break;
    }
    await expect(evidence(snapshot)).rejects.toThrow("REJECTED");
  });

it("blocks missing integrity, tampering and official relabelling", async () => {
  await expect(verifyMatch(fixture, "")).rejects.toThrow("UNVERIFIED");
  await expect(openUnofficialReview(fixture.replace("Amber", "Altered"), null)).rejects.toThrow("REJECTED");
  await expect(openUnofficialReview(fixture.replace("synthetic-unofficial", "official"), null)).rejects.toThrow("REJECTED");
});

it("requires reasons and valid actions; retains blocked and rejected findings on reopening", async () => {
  const desk = await openUnofficialReview(fixture, null);
  expect(() => desk.act("review", "early")).toThrow();
  desk.act("start", "Check source");
  expect(() => desk.act("review", "  ")).toThrow();
  expect(() => desk.act("publish" as never, "invalid")).toThrow();
  desk.act("block", "Issue");
  desk.act("reopen", "Investigate");
  desk.act("reject", "Unresolved");
  const view = desk.act("reopen", "Second look");
  expect(view.history.map(entry => entry.next)).toEqual([
    "IN_REVIEW", "REVIEW_BLOCKED", "IN_REVIEW", "REVIEW_REJECTED", "IN_REVIEW",
  ]);
  view.history.pop();
  expect(desk.read().history).toHaveLength(5);
});
