import { expect, it } from "vitest";
import {
  applyPaper,
  initialPaper,
  paperCommand,
  type PaperCommand,
} from "../../../icvs/sports-paper";

function replay(...commands: PaperCommand[]) {
  return commands.reduce((s, c) => applyPaper(s, c, 100), initialPaper());
}
const market = { type: "market", event: "SYN-001" } as const;
const home = {
  type: "offer",
  market: 1,
  actor: "A",
  side: "home",
  price: 60,
  units: 4,
  ttl: 60,
} as const;
const away = {
  ...home,
  actor: "B",
  side: "away",
  price: 45,
  units: 2,
} as const;
const close = { type: "close", market: 1 } as const;
const verify = {
  type: "verify",
  market: 1,
  side: "home",
  source: "SYN-001-PLAYS",
} as const;
const confirm = { ...verify, source: "SYN-001-BOX" };
const settle = { type: "settle", market: 1 } as const;

it("fills best price then oldest at identical time, reserving only executed price and unfilled limits", () => {
  const run = () =>
    replay(
      market,
      { ...away, price: 40 },
      away,
      { ...away, actor: "C" },
      { ...home, units: 3 },
    );
  const s = run();
  expect(run()).toEqual(s);
  expect(s.positions.map((p) => [p.maker, p.price, p.units])).toEqual([
    [2, 55, 2],
    [3, 55, 1],
  ]);
  expect(s.accounts.A.exposure).toBe(165);
  expect(s.accounts.C.exposure).toBe(90);
  expect(() =>
    applyPaper(s, { type: "cancel", actor: "B", order: 3 }, 101),
  ).toThrow();
  const cancelled = applyPaper(
    s,
    { type: "cancel", actor: "C", order: 3 },
    101,
  );
  expect(cancelled.accounts.C.exposure).toBe(45);
  expect(cancelled.orders[2].history).toContain("released:1");
  expect(s.orders[2].remaining).toBe(1);
});

it("prevents self-cross, excess commitments, expired matches and participation after exclusion", () => {
  expect(() => replay(market, home, { ...away, actor: "A" })).toThrow();
  expect(() => replay(market, { ...home, units: 100 })).toThrow();
  expect(() => paperCommand.parse({ ...home, units: 2.5 })).toThrow();
  expect(() => paperCommand.parse({ ...home, currency: "USD" })).toThrow();
  const s = applyPaper(replay(market, home), away, 60100);
  expect(s.orders[0].status).toBe("expired");
  expect(s.positions).toHaveLength(0);
  const restricted = applyPaper(s, { type: "exclude", actor: "B" }, 60101);
  expect(restricted.accounts.B.exposure).toBe(0);
  expect(() => applyPaper(restricted, away, 60102)).toThrow();
});

it("requires two distinct matching fixture sources before a single settlement", () => {
  const suspend = { type: "suspend", market: 1 } as const;
  expect(() => replay(market, home, suspend, away)).toThrow();
  expect(() => replay(market, close, verify, verify)).toThrow();
  expect(() =>
    replay(market, close, verify, { ...confirm, side: "away" }),
  ).toThrow();
  expect(() => replay(market, close, verify, settle)).toThrow();
  const s = replay(market, home, away, suspend, close, verify, confirm, settle);
  expect(s.orders[0].history).toEqual([
    "created",
    "offered",
    "reserved:4",
    "committed:1:2",
    "active:1",
    "suspended",
    "suspended:1",
    "cancelled",
    "released:2",
    "pending:1",
    "settled:1",
  ]);
  expect(s.accounts.A.balance).toBe(10078);
  expect(s.accounts.B.balance).toBe(9920);
  expect(s.fees).toBe(2);
  expect(() => applyPaper(s, settle, 101)).toThrow();
  const final = applyPaper(s, { type: "finalize", market: 1 }, 101);
  expect(final.accounts.A.exposure).toBe(0);
});

it("preserves original journal evidence and reverses only contested entries", () => {
  const s = replay(market, home, away, close, verify, confirm, settle, {
    type: "subscribe",
    actor: "B",
  });
  const dispute = {
    type: "dispute",
    actor: "B",
    market: 1,
    reason: "score correction",
  } as const;
  expect(() => applyPaper(s, { ...dispute, actor: "C" }, 101)).toThrow();
  const review = applyPaper(s, dispute, 101);
  const resolved = applyPaper(
    review,
    {
      type: "resolve",
      market: 1,
      decision: "void",
      reason: "withdrawn source",
    },
    102,
  );
  expect(resolved.journal.slice(0, 3)).toEqual(s.journal);
  expect(resolved.journal).toHaveLength(5);
  expect(resolved.accounts.A.balance).toBe(10000);
  expect(resolved.accounts.B.balance).toBe(9500);
  expect(resolved.subscriptions).toBe(500);
  expect(resolved.fees).toBe(0);
  expect(resolved.reconciled).toBe(true);
  resolved.accounts.A.balance++;
  expect(() => applyPaper(resolved, { type: "tick" }, 103)).toThrow(
    "Balance mismatch",
  );
});

import { paperEconomics } from "../../../portal-os/sports-economics";
it("keeps failed paper instructions out of revenue and charges processing costs for matched fills", () => {
  const failed = replay({
    type: "subscribe",
    actor: "A",
    simulateDecline: true,
  });
  expect(failed.receipts[0].status).toBe("declined");
  expect(failed.journal).toHaveLength(0);
  expect(failed.accounts.A.premium).toBe(false);
  expect(paperEconomics(failed).contribution).toBeNull();
  const paid = replay(
    market,
    home,
    away,
    close,
    verify,
    confirm,
    settle,
    { type: "subscribe", actor: "A" },
    { type: "costs", perFill: 2, overhead: 70 },
  );
  expect(paperEconomics(paid)).toMatchObject({
    matched: 2,
    revenue: 502,
    gross: 500,
    contribution: 430,
    fillRate: 2 / 3,
  });
});
