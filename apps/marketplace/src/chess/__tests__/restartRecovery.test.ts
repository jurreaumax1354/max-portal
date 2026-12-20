import { expect, it, vi } from "vitest";
import { createHash } from "node:crypto";
import { openReviewCase, restoreReviewCase } from "../../../../../icvs/unofficialChessReview";
import { commandReceipt } from "../commandReceipt";
import type { MatchSnapshot } from "../localMatchAuthority";
import first from "../../../../pages/src/pages/unofficialMatch.json?raw";
import second from "../../../../pages/src/pages/unofficialMatchB.json?raw";

const fixtures = [["A", first], ["B", second]] as const;
const sha = (text: string) => createHash("sha256").update(text).digest("hex");

async function checkpoint(key: "A" | "B", source: string) {
  const desk = await openReviewCase(key, source);
  desk.submit(desk.read(), "start", "Inspect " + key);
  desk.submit(desk.read(), "review", "Decision " + key);
  desk.submit(desk.read(), "reopen", "Reopened " + key);
  return { desk, saved: await desk.checkpoint() };
}

it("rebuilds both terminal games and their receipts through a fresh authority and fresh review closures", async () => {
  const saved = await Promise.all(fixtures.map(([key, source]) => checkpoint(key, source)));
  const snapshots = saved.map(({ desk }) => desk.read().source.snapshot);
  const originalModule = await import("../localMatchAuthority");
  const playerIds = snapshots.flatMap(s => [s.seats.w, s.seats.b!]);
  const old = originalModule.createLocalMatchAuthority(playerIds);
  vi.resetModules();
  const freshModule = await import("../localMatchAuthority");
  const freshReview = await import("../../../../../icvs/unofficialChessReview");
  const { authority, players } = freshModule.createLocalMatchAuthority(playerIds);
  function unwrap(response: ReturnType<typeof authority.create>) {
    if (!response.ok) throw Error(response.code);
    return response.value;
  }

  for (const [i, [key, source]] of fixtures.entries()) {
    const expected = snapshots[i];
    const [white, black] = [players.get(expected.seats.w)!, players.get(expected.seats.b!)!];
    const matchId = unwrap(authority.create(white)).matchId;
    expect(matchId).toBe(expected.matchId);
    unwrap(authority.join(matchId, black));
    for (const move of expected.history) {
      const command = { matchId, playerId: move.playerId, expectedVersion: move.version - 1, san: move.san, commandId: move.commandId };
      unwrap(authority.move(players.get(move.playerId)!, command));
    }
    const rebuilt = unwrap(authority.reconnect(matchId, white));
    expect(rebuilt).toEqual(expected);
    const first = expected.history[0];
    const retry = { matchId, playerId: first.playerId, expectedVersion: 1, san: first.san, commandId: first.commandId };
    expect(commandReceipt(rebuilt, retry)).toBe("accepted");
    expect(commandReceipt(rebuilt, { ...retry, commandId: "never recorded" })).toBe("unconfirmed");
    expect(authority.move(old.players.get(white.playerId)!, retry)).toEqual({ ok: false, code: "unknown-player" });
    expect(authority.move(white, retry)).toEqual({ ok: false, code: "duplicate-command" });
    expect(authority.move(white, { ...retry, commandId: "new" })).toEqual({ ok: false, code: "match-completed" });
    expect(unwrap(authority.reconnect(matchId, white))).toEqual(expected);

    const prior = saved[i].desk.read();
    const record = saved[i].saved;
    expect(sha(record.text)).toBe(record.digest);
    const recovered = await freshReview.restoreReviewCase(key, source, record.text, record.digest);
    expect(await recovered.checkpoint()).toEqual(record);
    const view = recovered.read();
    expect(view.analysis).toEqual(prior.analysis);
    expect(view.source.snapshot).toEqual(rebuilt satisfies MatchSnapshot);
    expect(() => recovered.submit(prior, "review", "Previous runtime")).toThrow("Stale");
    expect(() => recovered.submit(saved[1 - i].desk.read(), "review", "Wrong case")).toThrow("Stale");
    const continued = recovered.submit(view, "block", "New finding " + key);
    expect(continued.history.slice(0, -1)).toEqual(prior.history);
    expect(continued.history.at(-1)).toMatchObject({ reviewId: prior.reviewId, recordId: prior.source.recordId, reviewer: null });
    expect(() => recovered.submit(view, "block", "Duplicate decision")).toThrow("Stale");
    expect(() => recovered.submit(recovered.read(), "review", "Already closed")).toThrow();
    expect(await saved[i].desk.checkpoint()).toEqual(record);
  }
});

it.each([
  ["missing interior", (a: Audit) => a.history.splice(1, 1)],
  ["altered content", (a: Audit) => { a.history[0].reason = "Different finding"; }],
  ["duplicated", (a: Audit) => a.history.push(a.history[0])],
  ["reordered", (a: Audit) => a.history.reverse()],
  ["incorrect match reference", (a: Audit) => { a.history[0].matchId = "other"; }],
  ["missing predecessor", (a: Audit) => a.history.shift()],
  ["broken relationship", (a: Audit) => { a.history[1].previous = "REVIEW_BLOCKED"; }],
  ["truncated tail", (a: Audit) => a.history.pop()],
  ["unauthorized decision insertion", (a: Audit) => {
    a.history.push({ ...a.history[1], reviewer: "unverified" });
  }],
] as const)("rejects %s audit with the independent checkpoint", async (name, alter) => {
  const { saved } = await checkpoint("A", first);
  const audit: Audit = JSON.parse(saved.text);
  alter(audit);
  const proposed = JSON.stringify(audit);
  await expect(restoreReviewCase("A", first, proposed, saved.digest)).rejects.toThrow("checksum");
  // Independently test structural validation with a valid digest for inconsistent data.
  if (!["altered content", "truncated tail"].includes(name))
    await expect(restoreReviewCase("A", first, proposed, sha(proposed))).rejects.toThrow();
});

type Audit = { history: Record<string, unknown>[] };

it("rejects invalid checksums, substituted sources and altered match history", async () => {
  const { saved } = await checkpoint("A", first);
  await expect(restoreReviewCase("A", first, saved.text, "0".repeat(64))).rejects.toThrow("checksum");
  await expect(restoreReviewCase("B", second, saved.text, saved.digest)).rejects.toThrow("analysis");
  await expect(restoreReviewCase("A", first.replace("Qh4#", "Qh4"), saved.text, saved.digest)).rejects.toThrow();
});
