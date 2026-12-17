import { sha256 } from "./access";
import { allocate, type Share } from "../../../icvs/mmos/payout-assurance";
import { evidenceGovernor, journalView } from "./financial-evidence";
import { readAssurance, storeAssurance } from "./financial-assurance-records";
import type { Env } from "./types";

// Internal synthetic workflow; intentionally no mutation endpoint. A session
// resolves through a fixed lab roster, never through a person ID in a request.
const roster = new Map([
  ["governor", { role: "prepare", person: "fixture-1" }],
  ["finance-review", { role: "review", person: "fixture-2" }],
  ["second-governor", { role: "review", person: "fixture-2" }],
  ["lab-payout-approver", { role: "approve", person: "fixture-3" }],
  ["lab-payout-conflict", { role: "approve", person: "fixture-2" }],
]);
type Command =
  | {
      action: "prepare";
      order: string;
      expected: number;
      mode: "fixed" | "basis-points";
      shares: readonly Share[];
    }
  | {
      action: "review" | "approve" | "reject";
      order: string;
      expected: number;
    };
type State = {
  kind: "allocation";
  order: string;
  revision: number;
  workflow: number;
  outcome: "pending" | "reviewed" | "approved" | "rejected";
  people: string[];
  checkpoint: { seq: number; digest: string };
  net: number;
  currency: string;
  rows: ReturnType<typeof allocate>;
  supersedes?: string;
};

export async function recordAllocation(
  env: Env,
  request: Request,
  command: Command,
) {
  const user = await evidenceGovernor(env, request);
  const member = user && roster.get(user.id);
  if (!user || !member) throw Error("Assigned staff session required");
  if (!/^[A-Za-z0-9_.:-]{1,120}$/.test(command.order))
    throw Error("Invalid order reference");
  try {
    const history = (await readAssurance(env.DB)).filter(
      (row) =>
        row.event.kind === "allocation" && row.event.order === command.order,
    );
    const previous = history.at(-1);
    const prior = previous?.event as State | undefined;
    if (command.expected !== (prior?.revision ?? 0))
      throw Error("Conflicting allocation revision");
    const { orders, checkpoint } = await journalView(env.DB);
    const position = orders.find((row) => row.orderId === command.order);
    if (
      !position?.totals ||
      position.basis !== "synthetic" ||
      position.totals.reserved ||
      position.issues.some((issue) =>
        [
          "Unverified evidence held",
          "Provider refund discrepancy",
          "Refund pending",
        ].includes(issue),
      )
    )
      throw Error("Synthetic financial position unavailable");
    const net = position.totals.net;
    const revision = (prior?.revision ?? 0) + 1;
    let next: State;
    if (command.action === "prepare") {
      if (member.role !== "prepare") throw Error("Preparer required");
      // Once approved, repeat preparation requires a changed journal position for this order.
      if (prior && prior.outcome !== "rejected" && prior.net === net)
        throw Error("Allocation already recorded for this position");
      next = {
        kind: "allocation",
        order: command.order,
        revision,
        workflow: revision,
        outcome: "pending",
        people: [member.person],
        checkpoint,
        net,
        currency: position.currency,
        rows: allocate(net, command.mode, command.shares),
        supersedes: previous?.id,
      };
    } else {
      if (!prior || prior.people.includes(member.person))
        throw Error("Distinct person required");
      const review = member.role === "review" && prior.outcome === "pending";
      const approve = member.role === "approve" && prior.outcome === "reviewed";
      if (!(
        (command.action === "review" && review) ||
        (command.action === "approve" && approve) ||
        (command.action === "reject" && (review || approve))
      ))
        throw Error("Approval sequence or role invalid");
      if (
        command.action !== "reject" &&
        (prior.net !== net || prior.checkpoint.digest !== checkpoint.digest)
      )
        throw Error("Financial position changed; reject and prepare again");
      next = {
        ...prior,
        revision,
        outcome:
          command.action === "review"
            ? "reviewed"
            : command.action === "approve"
              ? "approved"
              : "rejected",
        people: [...prior.people, member.person],
      };
    }
    const id = "allocation:" + command.order + ":" + revision;
    const receipt = await storeAssurance(
      env.DB,
      id,
      user.id,
      {
        ...next,
        at: Date.now(),
        role: member.role,
        sessionDigest: await sha256(user.sessionId!),
        previous: previous?.id,
      },
      200,
      checkpoint,
    );
    return { ...next, receipt };
  } catch (error) {
    const reason =
      error instanceof Error ? error.message : "Allocation rejected";
    await storeAssurance(
      env.DB,
      crypto.randomUUID(),
      user.id,
      {
        kind: "allocation-denial",
        order: command.order,
        action: command.action,
        at: Date.now(),
        outcome: "denied",
        reason,
      },
      409,
    );
    throw Error(reason);
  }
}
