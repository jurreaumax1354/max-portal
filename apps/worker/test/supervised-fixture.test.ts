import { it, expect } from "vitest";
import { inspectCandidates } from "../../../icvs/foundation/qualification";
import {
  advance,
  sample,
  permit,
  source,
  trace,
  reviewer,
} from "./supervised-sample";
import { stableJson } from "../../../max-core/state/value";
const assign = { kind: "assign", step: "research", unit: source } as const;
const start = { kind: "start", step: "research" } as const;
function candidates(s: ReturnType<typeof sample>) {
  return inspectCandidates(s.cat, s.head.plan, "research", s.scope, s.review);
}
it("sorts overlaps independently of storage order and reserves execution for separate decisions", () => {
  const s = sample();
  s.cat.units.reverse();
  expect(
    candidates(s)
      .filter((x) => x.eligible)
      .map((x) => x.unit.id),
  ).toEqual([source, "fixture-library"]);
  expect(() =>
    advance(s, assign, { ...permit(s, assign), supervisor: source }),
  ).toThrow(/decision/);
  expect(() =>
    advance(s, assign, { ...permit(s, assign), command: stableJson(start) }),
  ).toThrow(/decision/);
  expect(s.head.events).toHaveLength(0);
});
const denials: Record<string, (s: ReturnType<typeof sample>) => void> = {
  suspension: (s) => (s.cat.units[0].lifecycle = "suspended"),
  revocation: (s) => (s.review.identities[0].revoked = true),
  owner: (s) => (s.cat.units[0].owner = "other"),
  mandate: (s) => (s.cat.mandates[0].purpose = "other"),
  permission: (s) => (s.cat.mandates[0].permissions = []),
  issuer: (s) => {
    s.cat.issuers.push(source);
    s.cat.mandates[0].issuer = source;
    s.review.grants.push(stableJson(s.cat.mandates[0]));
  },
  expired: (s) => (s.review.leases[0].until = s.scope.now),
  revokedBinding: (s) => (s.review.leases[0].revoked = true),
  swappedProvider: (s) => (s.cat.bindings[0].provider = "other"),
  unavailable: (s) => (s.cat.readiness[0].slots = 0),
  stale: (s) => {
    s.cat.readiness[0].expires = 100;
    s.review.observations[0] = stableJson(s.cat.readiness[0]);
  },
  fabricatedCapacity: (s) => (s.cat.readiness[0].slots = 500),
};
it.each(Object.keys(denials))(
  "isolates %s and refuses an executable assignment",
  (key) => {
    const s = sample();
    denials[key](s);
    expect(candidates(s).map((x) => x.eligible)).toEqual([false, true]);
    expect(() => advance(s, assign)).toThrow(/Ineligible/);
  },
);
it("denies role changes, revocation after selection and expired decisions", () => {
  const s = sample();
  const old = permit(s, assign);
  s.scope.role = "Operator";
  expect(candidates(s)).toEqual([]);
  expect(() => advance(s, assign)).toThrow();
  s.scope.role = "Governor";
  s.scope.now += 4;
  expect(() => advance(s, assign, old)).toThrow();
  advance(s, assign);
  s.review.leases[0].revoked = true;
  expect(() => advance(s, start)).toThrow(/Ineligible/);
});
it("binds a cold checkpoint to its external head; rejects changed evidence even under a new request", () => {
  const s = sample();
  s.head = trace().checkpoint;
  s.head.events.length = 3;
  const verify = { kind: "verify", step: "research" } as const;
  const approval = permit(s, verify);
  const e = s.head.events[2];
  if (e.kind !== "complete") throw Error();
  e.receipt.total++;
  expect(() => advance(s, verify, approval)).toThrow(/decision/);
  expect(() => advance(s, verify)).toThrow(/verification/);
});
it("requires an authorized sender and separate current receive binding", () => {
  const s = sample();
  s.head = trace().checkpoint;
  s.head.events.length = 5;
  const handoff: Parameters<typeof advance>[1] = {
    kind: "handoff",
    step: "verify",
    parents: ["river/research/1"],
  };
  expect(() =>
    advance(s, handoff, { ...permit(s, handoff), senders: [reviewer] }),
  ).toThrow(/handoff/);
  expect(() =>
    advance(s, { ...handoff, parents: ["river/research/2"] }),
  ).toThrow(/references/);
  s.review.leases.find((l) => l.id === reviewer + ":handoff.accept")!.revoked =
    true;
  expect(() => advance(s, handoff)).toThrow(/Ineligible/);
});
it("requires explicit interruption recovery, bounded retry and fresh attempt", () => {
  const s = sample();
  advance(s, assign);
  advance(s, start);
  s.scope.now += 20;
  const completion = trace().checkpoint.events[2];
  if (completion.kind !== "complete") throw Error();
  expect(() => advance(s, completion)).toThrow(/Timed out/);
  const interrupt = {
    kind: "fail",
    step: "research",
    reason: "interrupted",
  } as const;
  advance(s, interrupt);
  expect(() => advance(s, assign)).toThrow(/fence/);
  advance(s, assign, permit(s, assign, 2));
  advance(s, start, permit(s, start, 2));
  advance(s, interrupt, permit(s, interrupt, 2));
  expect(() => advance(s, assign, permit(s, assign, 3))).toThrow(/retry/);
});
it("repeats a two-party review and preserves accepted evidence lineage", () => {
  const first = trace();
  expect(first).toEqual(trace());
  expect(first.receipts.map((r) => r.state)).toEqual([
    "ASSIGNED",
    "RUNNING",
    "COMPLETED",
    "VERIFIED",
    "ASSIGNED",
    "ASSIGNED",
    "RUNNING",
    "COMPLETED",
    "VERIFIED",
  ]);
  expect(first.receipts.at(-1)?.parents).toEqual(["river/research/1"]);
});

it("fails closed across all units if the trust root is a candidate or all leases end", () => {
  const s = sample();
  s.review.authority = source;
  expect(candidates(s).some((c) => c.eligible)).toBe(false);
  s.review.authority = "fixture-supervisor";
  s.scope.now = 180;
  expect(candidates(s).some((c) => c.eligible)).toBe(false);
});
it("allows a separately supervised alternate only after a recorded failure", () => {
  const s = sample();
  advance(s, assign);
  advance(s, start);
  advance(s, { kind: "fail", reason: "failed-fixture", step: "research" });
  const alternate = { ...assign, unit: "fixture-library" };
  const decision = { ...permit(s, alternate, 2), unit: alternate.unit };
  expect(advance(s, alternate, decision)).toMatchObject({
    unit: alternate.unit,
    attempt: 2,
    state: "ASSIGNED",
  });
});

it("fences a changed review snapshot and revoked parent at handoff", () => {
  const s = sample();
  s.head = trace().checkpoint;
  s.head.events.length = 5;
  const command = {
    kind: "handoff" as const,
    step: "verify",
    parents: ["river/research/1"],
  };
  const previous = permit(s, command);
  s.review.identities[0].revoked = true;
  expect(() => advance(s, command, previous)).toThrow(/decision/);
  expect(() => advance(s, command)).toThrow(/sender/);
});
