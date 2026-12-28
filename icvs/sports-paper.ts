import { z } from "zod";
import { verifiedFixture } from "../portal-os/sports-lab.js";

// Actors are operator-controlled synthetic seats. No external accounts, tokens or payments.
const actor = z.enum(["A", "B", "C"]);
const side = z.enum(["home", "away"]);
const market = z.int().positive();
const reason = z.string().trim().min(1).max(160);
export const paperCommand = z.discriminatedUnion("type", [
  z.strictObject({ type: z.literal("market"), event: z.string().max(96) }),
  z.strictObject({
    type: z.literal("offer"),
    market,
    actor,
    side,
    price: z.int().min(1).max(99),
    units: z.int().min(1).max(100),
    ttl: z.int().min(60).max(86400),
  }),
  z.strictObject({
    type: z.literal("cancel"),
    order: z.int().positive(),
    actor,
  }),
  z.strictObject({ type: z.literal("exclude"), actor }),
  z.strictObject({
    type: z.literal("subscribe"),
    actor,
    simulateDecline: z.boolean().optional(),
  }),
  z.strictObject({
    type: z.literal("costs"),
    perFill: z.int().min(0).max(10000),
    overhead: z.int().min(0).max(1000000),
  }),
  z.strictObject({
    type: z.enum(["suspend", "resume", "close", "settle", "finalize"]),
    market,
  }),
  z.strictObject({
    type: z.literal("verify"),
    market,
    side,
    source: z.string().max(128),
  }),
  z.strictObject({ type: z.literal("dispute"), market, actor, reason }),
  z.strictObject({
    type: z.literal("resolve"),
    market,
    decision: z.enum(["uphold", "void"]),
    reason,
  }),
  z.strictObject({ type: z.literal("tick") }),
]);
export type PaperCommand = z.infer<typeof paperCommand>;
type Actor = z.infer<typeof actor>;
type Side = z.infer<typeof side>;
type Market = {
  id: number;
  event: string;
  status:
    | "open"
    | "suspended"
    | "pending"
    | "verified"
    | "settled"
    | "disputed"
    | "void"
    | "final";
  side?: Side;
  source?: string;
  confirmation?: string;
  reason?: string;
  claimant?: Actor;
  decision?: "uphold" | "void";
  decisionReason?: string;
};

// The vector identifies an owner's conditional commitment. Its offer remainder can
// be released independently of accepted slices, each bound to a unique position.
export type StakesVector = {
  id: number;
  actor: Actor;
  market: number;
  side: Side;
  price: number;
  units: number;
  remaining: number;
  expires: number;
  denomination: "PAPER";
  history: string[];
  status: "open" | "partial" | "filled" | "cancelled" | "expired";
};
type Position = {
  id: number;
  market: number;
  home: Actor;
  away: Actor;
  maker: number;
  taker: number;
  price: number;
  units: number;
  status:
    | "active"
    | "suspended"
    | "pending"
    | "settled"
    | "disputed"
    | "void"
    | "final";
};
type Account = {
  balance: number;
  exposure: number;
  excluded: boolean;
  premium: boolean;
};
type AccountId = Actor | "MAX";
type Entry = {
  from: AccountId;
  to: AccountId;
  amount: number;
  memo: string;
  version: number;
  position?: number;
};
type Receipt = {
  provider: "MAX-PAPER";
  instruction: number;
  actor: Actor;
  amount: number;
  status: "confirmed" | "declined";
};
function paperProvider(
  instruction: number,
  actor: Actor,
  decline = false,
): Receipt {
  return {
    provider: "MAX-PAPER",
    instruction,
    actor,
    amount: 500,
    status: decline ? "declined" : "confirmed",
  };
}

export type PaperState = {
  receipts: Receipt[];
  costs: { perFill: number; overhead: number } | null;
  version: number;
  now: number;
  accounts: Record<Actor, Account>;
  markets: Market[];
  orders: StakesVector[];
  positions: Position[];
  journal: Entry[];
  fees: number;
  subscriptions: number;
  reconciled: boolean;
};

export function initialPaper(): PaperState {
  const seat = () => ({
    balance: 10000,
    exposure: 0,
    excluded: false,
    premium: false,
  });
  return {
    receipts: [],
    costs: null,
    version: 0,
    now: 0,
    accounts: { A: seat(), B: seat(), C: seat() },
    markets: [],
    orders: [],
    positions: [],
    journal: [],
    fees: 0,
    subscriptions: 0,
    reconciled: true,
  };
}

function requirePaper(
  condition: unknown,
  message = "Invalid paper transition",
): asserts condition {
  if (!condition) throw new Error(message);
}

function transfer(
  s: PaperState,
  from: AccountId,
  to: AccountId,
  amount: number,
  memo: string,
  position?: number,
) {
  if (from !== "MAX") s.accounts[from].balance -= amount;
  else s.fees -= amount;
  if (to !== "MAX") s.accounts[to].balance += amount;
  else if (position) s.fees += amount;
  else s.subscriptions += amount;
  s.journal.push({
    version: s.version,
    from,
    to,
    amount,
    memo,
    ...(position ? { position } : {}),
  });
}

// Replay the journal independently and derive open liabilities from accepted
// prices and unfilled limits. Hold net winnings during the challenge window.
function reconcile(s: PaperState) {
  const balances = { A: 10000, B: 10000, C: 10000, MAX: 0 };
  for (const e of s.journal) {
    requirePaper(
      Number.isSafeInteger(e.amount) &&
        e.amount > 0 &&
        balances[e.from] >= e.amount,
      "Unfunded journal",
    );
    balances[e.from] -= e.amount;
    balances[e.to] += e.amount;
  }
  const confirmed = s.receipts.filter((r) => r.status === "confirmed");
  requirePaper(
    confirmed.reduce((sum, r) => sum + r.amount, 0) === s.subscriptions &&
      confirmed.every((r) =>
        s.journal.some(
          (e) =>
            e.version === r.instruction &&
            e.from === r.actor &&
            e.to === "MAX" &&
            e.amount === r.amount &&
            e.memo === "premium",
        ),
      ),
    "Provider mismatch",
  );
  requirePaper(balances.MAX === s.fees + s.subscriptions, "Revenue mismatch");
  for (const a of actor.options) {
    const seat = s.accounts[a];
    requirePaper(balances[a] === seat.balance, "Balance mismatch");
    seat.exposure = 0;
  }
  for (const o of s.orders)
    s.accounts[o.actor].exposure += o.remaining * o.price;
  for (const p of s.positions) {
    if (p.status === "settled" || p.status === "disputed") {
      const winner = s.markets[p.market - 1].side!;
      s.accounts[p[winner]].exposure +=
        ((winner === "home" ? 100 - p.price : p.price) - 1) * p.units;
    } else if (p.status !== "void" && p.status !== "final") {
      s.accounts[p.home].exposure += p.price * p.units;
      s.accounts[p.away].exposure += (100 - p.price) * p.units;
    }
  }
  for (const seat of Object.values(s.accounts))
    requirePaper(
      seat.balance >= seat.exposure,
      "Insufficient available points",
    );
  s.reconciled = true;
}

function release(o: StakesVector, status: "expired" | "cancelled") {
  o.history.push(status, "released:" + o.remaining);
  o.remaining = 0;
  o.status = status;
}

function offer(s: PaperState, c: Extract<PaperCommand, { type: "offer" }>) {
  const seat = s.accounts[c.actor];
  const exposure = seat.exposure + c.price * c.units;
  requirePaper(
    !seat.excluded && exposure <= Math.min(5000, seat.balance),
    "Restricted or over exposure limit",
  );
  requirePaper(
    s.orders.filter((o) => o.actor === c.actor && o.remaining).length < 20,
    "Open order limit",
  );
  const { actor, market, side, price, units } = c;
  const incoming: StakesVector = {
    id: s.orders.length + 1,
    actor,
    market,
    side,
    price,
    units,
    remaining: units,
    denomination: "PAPER",
    expires: s.now + c.ttl * 1000,
    status: "open",
    history: ["created", "offered", "reserved:" + units],
  };
  const book = s.orders
    .filter(
      (o) =>
        o.market === market &&
        o.remaining &&
        o.side !== side &&
        o.price + price >= 100,
    )
    .sort((a, b) => b.price - a.price || a.id - b.id);
  s.orders.push(incoming);
  for (const maker of book) {
    if (!incoming.remaining) break;
    requirePaper(maker.actor !== actor, "Self-cross rejected");
    const fill = Math.min(maker.remaining, incoming.remaining);
    const id = s.positions.length + 1;
    s.positions.push({
      id,
      market,
      maker: maker.id,
      taker: incoming.id,
      home: side === "home" ? actor : maker.actor,
      away: side === "away" ? actor : maker.actor,
      price: maker.side === "home" ? maker.price : 100 - maker.price,
      units: fill,
      status: "active",
    });
    for (const o of [maker, incoming]) {
      o.remaining -= fill;
      o.status = o.remaining ? "partial" : "filled";
      o.history.push("committed:" + id + ":" + fill, "active:" + id);
    }
  }
}

function marketAction(
  s: PaperState,
  c: Extract<PaperCommand, { market: number }>,
) {
  const m = s.markets[c.market - 1];
  requirePaper(m);
  const orders = s.orders.filter((o) => o.market === m.id);
  const positions = s.positions.filter((p) => p.market === m.id);
  function transition(status: Position["status"]) {
    for (const p of positions) {
      p.status = status;
      for (const id of [p.maker, p.taker])
        s.orders[id - 1].history.push(status + ":" + p.id);
    }
  }
  switch (c.type) {
    case "offer":
      requirePaper(m.status === "open");
      offer(s, c);
      return;
    case "suspend":
    case "resume":
      requirePaper(m.status === (c.type === "suspend" ? "open" : "suspended"));
      m.status = c.type === "suspend" ? "suspended" : "open";
      for (const o of orders) if (o.remaining) o.history.push(m.status);
      transition(m.status === "open" ? "active" : "suspended");
      return;
    case "close":
      requirePaper(m.status === "open" || m.status === "suspended");
      for (const o of orders) if (o.remaining) release(o, "cancelled");
      m.status = "pending";
      transition("pending");
      return;
    case "verify": {
      const fixture = verifiedFixture();
      requirePaper(
        m.status === "pending" &&
          fixture.id === m.event &&
          fixture.sources.some((x) => x === c.source) &&
          c.source !== m.source &&
          c.side === fixture.winner.toLowerCase(),
        "Invalid outcome evidence",
      );
      if (!m.source) {
        m.source = c.source;
        m.side = c.side;
      } else {
        requirePaper(m.side === c.side);
        m.confirmation = c.source;
        m.status = "verified";
      }
      return;
    }
    case "settle":
      requirePaper(m.status === "verified" && m.side);
      for (const p of positions) {
        const home = m.side === "home";
        const winner = p[m.side];
        transfer(
          s,
          home ? p.away : p.home,
          winner,
          (home ? 100 - p.price : p.price) * p.units,
          "settlement",
          p.id,
        );
        transfer(s, winner, "MAX", p.units, "fee", p.id);
      }
      transition("settled");
      m.status = "settled";
      return;
    case "dispute":
      requirePaper(
        m.status === "settled" &&
          positions.some((p) => p.home === c.actor || p.away === c.actor),
      );
      m.reason = c.reason;
      m.claimant = c.actor;
      m.status = "disputed";
      transition("disputed");
      return;
    case "resolve":
      requirePaper(m.status === "disputed");
      m.decision = c.decision;
      m.decisionReason = c.reason;
      if (c.decision === "void") {
        const original = s.journal.filter(
          (e) => e.position && s.positions[e.position - 1].market === m.id,
        );
        for (const e of original.reverse())
          transfer(s, e.to, e.from, e.amount, "reverse " + e.memo, e.position);
        transition("void");
        m.status = "void";
        return;
      }
      m.status = "final";
      transition("final");
      return;
    case "finalize":
      requirePaper(m.status === "settled");
      m.status = "final";
      transition("final");
  }
}

export function applyPaper(
  state: PaperState,
  command: PaperCommand,
  now: number,
): PaperState {
  const c = paperCommand.parse(command);
  requirePaper(
    Number.isSafeInteger(now) &&
      now >= state.now &&
      now <= Number.MAX_SAFE_INTEGER - 86400000,
  );
  const s = structuredClone(state);
  s.version++;
  s.now = now;
  for (const o of s.orders)
    if (o.remaining && o.expires <= now) release(o, "expired");
  reconcile(s);
  if ("market" in c) marketAction(s, c);
  else
    switch (c.type) {
      case "market":
        requirePaper(
          c.event === verifiedFixture().id &&
            s.markets.every((m) => m.status === "final" || m.status === "void"),
        );
        s.markets.push({
          id: s.markets.length + 1,
          event: c.event,
          status: "open",
        });
        break;
      case "cancel": {
        const o = s.orders[c.order - 1];
        requirePaper(o && o.actor === c.actor && o.remaining);
        release(o, "cancelled");
        break;
      }
      case "exclude":
        s.accounts[c.actor].excluded = true;
        for (const o of s.orders)
          if (o.actor === c.actor && o.remaining) release(o, "cancelled");
        break;
      case "costs":
        s.costs = { perFill: c.perFill, overhead: c.overhead };
        break;
      case "subscribe":
        requirePaper(
          !s.accounts[c.actor].excluded && !s.accounts[c.actor].premium,
        );
        const receipt = paperProvider(s.version, c.actor, c.simulateDecline);
        s.receipts.push(receipt);
        if (receipt.status === "declined") break;
        transfer(s, c.actor, "MAX", receipt.amount, "premium");
        s.accounts[c.actor].premium = true;
        break;
    }
  reconcile(s);
  return s;
}
