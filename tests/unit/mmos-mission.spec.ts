import { expect, it } from "vitest";
import { rehearsal } from "../../icvs/mmos/mission";
it("restricts training delegations by identity, expiry, scope and revision", () => {
  const m = rehearsal();
  expect(() => m.delegate(1, 10)).toThrow();
  m.assign(1);
  const actor = m.delegate(1, 10);
  expect(m.request(1, actor, "draft", 1)).toBe(true);
  expect(m.request(1, "other", "draft", 1)).toBe(false);
  expect(m.request(1, actor, "refund", 2)).toBe(false);
  expect(m.request(1, actor, "draft", 10)).toBe(false);
  m.revoke();
  expect(m.request(1, actor, "draft", 3)).toBe(false);
  expect(m.snapshot().events.filter((e) => e.includes("denied"))).toHaveLength(
    4,
  );
});
it("holds close, records a reserved decision and independent review after recovery", () => {
  const m = rehearsal();
  expect(() => m.decide("D02", "Approve", "x")).toThrow();
  m.decide("MAX", "Reject", "no pilot");
  expect(() => m.decide("MAX", "Approve", "override")).toThrow();
  expect(() => m.close("D11 preparer", "x")).toThrow();
  for (const t of m.snapshot().tickets) {
    m.assign(t.id);
    expect(() => m.resolve(t.id, "unassigned", "x")).toThrow();
    expect(() => m.resolve(t.id, t.unit + " lead", " ")).toThrow();
    m.resolve(t.id, t.unit + " lead", "synthetic follow-up " + t.id);
  }
  m.close("D11 preparer", "fixture close");
  expect(() => m.close("D11 preparer", "self")).toThrow();
  m.close("D11 reviewer", "fixture review");
  expect(m.snapshot().closed).toBe(true);
  expect(m.snapshot().financialCloseHeld).toBe(true);
});

it("requires a support receipt for a recovered overdue case", () => {
  const m = rehearsal();
  const [label] = m.snapshot().supportOverdue;
  const t = m.snapshot().tickets.find((x) => x.label === label)!;
  m.assign(t.id);
  expect(() => m.resolve(t.id, "D11 lead", "")).toThrow();
  expect(m.snapshot().supportOverdue).toEqual([label]);
  m.resolve(t.id, "D11 lead", "fixture");
  expect(m.snapshot().supportOverdue).toEqual([]);
  expect(m.snapshot().events.join()).toContain("support recovery");
});

it("retains the training handoff deadline across reassignment and dates new escalations separately", () => {
  let now = 10;
  const m = rehearsal(() => now);
  const ticket = m.snapshot().tickets[0];
  expect(ticket).toMatchObject({ owner: "D02 duty", ageMs: 0, overdue: false });
  now = ticket.dueAt;
  m.assign(ticket.id);
  m.request(ticket.id, "unknown", "refund", 1);
  const queue = m.snapshot().tickets;
  expect(queue[0]).toMatchObject({
    owner: ticket.unit + " lead",
    policy: "synthetic-handoff-v1",
    overdue: true,
    dueAt: ticket.dueAt,
  });
  expect(queue.at(-1)).toMatchObject({ unit: "D15", ageMs: 0, overdue: false });
});
