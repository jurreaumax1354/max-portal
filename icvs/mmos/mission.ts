import { commercialScenario } from "./commercial";
import { financeScenario } from "./finance";
import { departments, roles } from "./roster";

// Synthetic tabletop only. No sessions, credentials, storage or command transport.
export const roster = departments.map((name, i) => ({
  name,
  unit: name.slice(0, 3),
  owner: i === 0 ? "MAX (reserved authority)" : "Vacant",
  capability: roles[i],
  identity: "training/I" + name.slice(1, 3),
  supervisor: i < 2 ? "D01" : "D02",
}));
export function exercise(sale = commercialScenario()) {
  const finance = financeScenario(sale.order);
  const exceptions = [...sale.exceptions, ...finance.exceptions];
  return {
    departments: [...departments],
    summary: "Synthetic · " + sale.summary + " · " + finance.summary,
    exceptions,
    closed: false,
  };
}

export function dutyWindow(openedAt: number, now: number, resolved: boolean) {
  // Exercise handoff target only; no operational SLA or appointments implied.
  const attentionMs = 60 * 60 * 1000;
  const ageMs = Math.max(0, now - openedAt);
  return {
    ageMs,
    policy: "synthetic-handoff-v1",
    dueAt: openedAt + attentionMs,
    overdue: !resolved && ageMs >= attentionMs,
  };
}

export function rehearsal(now = Date.now) {
  const openedAt = now();
  const sale = commercialScenario();
  const brief = exercise(sale);
  const events: string[] = [];
  const record = (actor: string, operation: string, proof: string) => {
    if (!proof.trim()) throw Error("Evidence required");
    events.push([events.length + 1, actor, operation, proof].join(" · "));
  };
  const tickets = [
    ...brief.exceptions,
    "D10 Unresolved order",
    "D11 Finance discrepancy",
    "D13 Delivery incident",
    "D15 Delegation breach",
    "D02 Unassigned escalation",
  ].map((label, index) => ({
    label,
    openedAt,
    id: index + 1,
    unit:
      roster.find((r) => label.startsWith(r.unit))?.unit ??
      (label === "Failed delivery"
        ? "D10"
        : ["Partial refund exception", "Missing settlement evidence"].includes(
              label,
            )
          ? "D11"
          : "D02"),
    assigned: false,
    resolved: false,
  }));
  const get = (id: number) => {
    const item = tickets.find((t) => t.id === id);
    if (!item || item.resolved || closed) throw Error("Inactive task");
    return item;
  };
  let closed = false,
    decision = "",
    reviewed = false;
  let revision = 1;
  const grants = new Map<
    number,
    { rev: number; expires: number; identity: string }
  >();
  const changed = () => {
    reviewed = false;
  };
  return {
    snapshot: () => ({
      supportOverdue: sale.supportReport().overdue,
      summary: brief.summary,
      financialCloseHeld: brief.exceptions.includes(
        "Missing settlement evidence",
      ),
      tickets: tickets.map((t) => ({
        ...t,
        ...dutyWindow(t.openedAt, now(), t.resolved),
        owner: t.assigned ? t.unit + " lead" : "D02 duty",
      })),
      events: [...events],
      decision,
      closed,
      reviewed,
    }),
    assign(id: number) {
      const t = get(id);
      if (t.assigned) throw Error("Already assigned");
      record("D02 duty", "assign " + id, "trained fixture lead " + t.unit);
      t.assigned = true;
      changed();
    },
    delegate(id: number, expires: number) {
      const t = get(id);
      const unit = roster.find((r) => r.unit === t.unit)!;
      if (!t.assigned || !Number.isSafeInteger(expires) || expires <= 0)
        throw Error("Supervisor required");
      grants.set(id, { rev: revision, identity: unit.identity, expires });
      record(
        t.unit,
        "delegate " + id,
        unit.identity + " draft only until tick " + expires,
      );
      return unit.identity;
    },
    revoke() {
      if (closed) throw Error("Closed exercise");
      grants.clear();
      record("D14", "revoke all", "revision " + ++revision);
    },
    request(id: number, identity: string, action: string, tick: number) {
      const t = get(id);
      const g = grants.get(id);
      const allowed =
        !!g &&
        g.rev === revision &&
        g.identity === identity &&
        action === "draft" &&
        Number.isSafeInteger(tick) &&
        tick >= 0 &&
        tick < g.expires;
      record(identity, allowed ? "draft" : "denied", action + " task " + t.id);
      if (!allowed) {
        changed();
        tickets.push({
          id: tickets.length + 1,
          openedAt: now(),
          label: "D15 Denied request " + id,
          unit: "D15",
          assigned: false,
          resolved: false,
        });
      }
      return allowed;
    },
    resolve(id: number, actor: string, proof: string) {
      const t = get(id);
      if (!t.assigned || actor !== t.unit + " lead")
        throw Error("Assigned lead required");
      if (!proof.trim()) throw Error("Evidence required");
      if (sale.exceptions.includes(t.label)) {
        const receipt = sale.recoverCase();
        if (receipt.overdue.length) throw Error("Case unresolved");
        record(
          "D09",
          "support recovery",
          receipt.history[receipt.history.length - 1].evidence,
        );
      }
      if (t.unit === "D13") {
        record(
          actor,
          "contain delivery incident",
          "pause simulated distribution",
        );
        record(actor, "restore and check", proof);
      }
      record(actor, "resolve " + id, proof);
      t.resolved = true;
      grants.delete(id);
      changed();
    },
    decide(actor: string, result: "Approve" | "Reject", proof: string) {
      if (
        actor !== "MAX" ||
        decision ||
        !["Approve", "Reject"].includes(result)
      )
        throw Error("Reserved or recorded");
      record(actor, "pilot scope v1 " + result, proof);
      decision = result;
      changed();
    },
    close(actor: string, proof: string) {
      if (closed || !decision || tickets.some((t) => !t.resolved))
        throw Error("Close held");
      if (!reviewed && actor === "D11 preparer") {
        record(actor, "prepare close", proof);
        reviewed = true;
        return;
      }
      if (!reviewed || actor !== "D11 reviewer")
        throw Error("Independent review required");
      record(actor, "attest rehearsal", proof);
      closed = true;
    },
  };
}
