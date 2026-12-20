import { sha256 } from "./access";
import {
  receiptActor,
  receiptStream,
  issueStream,
  type Receipt,
} from "../../../icvs/mmos/financial-receipts";
import type { PaymentEvidence } from "../../../icvs/mmos/payment-evidence";

type Row = {
  id: string;
  resource: string;
  created_at: string;
  seq: number;
  held: number;
  conflict: number;
};
type Journal = {
  order_id: string;
  outcome: string;
  evidence: string;
  at: string;
  sequence: number;
};
export const receiptSource =
  "SELECT NULL AS order_id FROM access_audit WHERE action='" +
  receiptStream +
  "' AND actor='" +
  receiptActor +
  "' AND id=?";
type Entry = {
  seq: number;
  id: string;
  actor: string;
  action: string;
  resource: string;
  created_at: string;
  status: number;
};
type Issue = { at: string; reason: string };
const reviewPrefix = "commerce.exception.review:";
const casePrefix = "commerce.exception:";
const limit = 10000;
// One SQLite statement keeps source, decisions and journal on one read snapshot.
async function snapshot(db: D1Database) {
  const { results } = await db
    .prepare(
      `SELECT rowid seq,id,actor,action,resource,created_at,status FROM access_audit
 WHERE action IN (?, 'commerce.test.replay') OR action GLOB 'commerce.test.issue:*'
 OR (action GLOB 'commerce.exception.review:*' AND resource GLOB 'commerce.exception:receipt:*')
 UNION ALL SELECT rowid,order_id,'journal',outcome,evidence,recorded_at,0 FROM marketplace_attempt_events
 WHERE outcome GLOB 'stripe-test:*' ORDER BY seq LIMIT ?`,
    )
    .bind(receiptStream, limit + 1)
    .all<Entry>();
  if (results.length > limit) throw Error("Local evidence scan incomplete");
  return results;
}

// Keep this witness separately from the store being checked. Appends are allowed.
export async function evidenceWitness(db: D1Database) {
  const rows = await snapshot(db);
  return Promise.all(
    rows.map(async (r) => ({
      key:
        (r.action.startsWith("stripe-test:") ? "journal:" : "audit:") + r.seq,
      hash: await sha256(JSON.stringify(r)),
    })),
  );
}
export async function verifyWitness(
  db: D1Database,
  previous: Awaited<ReturnType<typeof evidenceWitness>>,
) {
  const now = new Map((await evidenceWitness(db)).map((r) => [r.key, r.hash]));
  const changed = previous
    .filter((r) => now.get(r.key) !== r.hash)
    .map((r) => r.key);
  return { state: changed.length ? "RECOVERY_REQUIRED" : "PRESERVED", changed };
}
function append<T>(map: Map<string, T[]>, key: string, value: T) {
  const entries = map.get(key) ?? [];
  entries.push(value);
  map.set(key, entries);
}

function inspect(
  row: Row,
  r: Receipt,
  issues: Issue[],
  links: Journal[],
  events: Journal[],
) {
  const category = r.type.startsWith("charge.dispute.")
    ? "Dispute evidence"
    : r.type === "charge.refunded"
      ? "Refund evidence"
      : "Payment evidence";
  const candidate = links[0];
  const item = {
    id: row.id,
    category,
    kind: r.type,
    orderId: r.order ?? r.metadataOrder ?? candidate?.order_id ?? null,
    received: row.created_at,
  };
  const result = (state: string, reason: string, history: Journal[] = []) => ({
    ...item,
    state: row.held ? "held" : state,
    relation: state,
    reason,
    receipt: r,
    issues,
    evidence: history.map((j) => ({
      sequence: j.sequence,
      outcome: j.outcome,
      at: j.at,
      category: "Journal",
      capture: (JSON.parse(j.evidence) as PaymentEvidence).captureId,
      attempt: j.order_id,
    })),
  });
  if (row.conflict || links.length > 1)
    return result("CONFLICT", "Ambiguous event identity");
  if (!candidate)
    return result(
      issues.some((i) => /mismatch|conflict|ambiguous/.test(i.reason))
        ? "CONFLICT"
        : "UNLINKED",
      issues.at(-1)?.reason ?? "No verified journal relationship",
    );
  const event: PaymentEvidence & { digest: string } = JSON.parse(
    candidate.evidence,
  );
  if (
    event.digest !== r.digest ||
    event.eventId !== r.eventId ||
    event.orderId !== candidate.order_id ||
    event.at !== r.at ||
    event.currency.toLowerCase() !== r.currency ||
    (r.session !== undefined && event.sessionId !== r.session) ||
    [r.order, r.metadataOrder].some(
      (id) => id !== undefined && id !== event.orderId,
    ) ||
    (r.charge !== undefined && r.charge !== event.captureId) ||
    (category === "Dispute evidence"
      ? event.disputeId !== r.dispute || event.disputeMinor !== r.amount
      : event.amount !== r.amount) ||
    (category === "Refund evidence" && event.refunded !== r.refunded)
  )
    return result("CONFLICT", "Receipt differs from journal");
  if (events.length > 100)
    return result("UNRESOLVED", "Incomplete journal window");
  const data = events.map((j) => JSON.parse(j.evidence) as PaymentEvidence);
  if (
    data.some(
      (e) =>
        e.sessionId !== event.sessionId ||
        e.orderId !== event.orderId ||
        e.currency !== event.currency ||
        e.amount !== event.amount ||
        (e.captureId && event.captureId && e.captureId !== event.captureId),
    )
  )
    return result("CONFLICT", "Conflicting transaction references", [
      candidate,
    ]);
  const captures = data.filter((e) => e.state === "captured");
  if (captures.length > 1)
    return result("CONFLICT", "Multiple capture observations", [candidate]);
  const history = [candidate];
  if (category !== "Payment evidence") {
    if (!event.captureId || captures[0]?.captureId !== event.captureId)
      return result(
        "LINKED_INCOMPLETE",
        "Missing verified capture observation",
        history,
      );
    history.push(events[data.indexOf(captures[0])]);
    if (category === "Dispute evidence") {
      const first = data.filter(
        (e) => e.state === "disputed" && e.disputeId === event.disputeId,
      );
      if (!first.length)
        return result("LINKED_INCOMPLETE", "Missing dispute creation", history);
      if (first.length !== 1 || first[0].disputeMinor !== event.disputeMinor)
        return result("CONFLICT", "Dispute creation conflict", history);
      if (event.state !== "disputed")
        history.push(events[data.indexOf(first[0])]);
    }
  }
  return result(
    "LINKED",
    "Exact signed digest and receiver journal agree. Financial reconciliation remains separate.",
    history,
  );
}

const classes = [
  "NEW",
  "UNCLASSIFIED",
  "UNLINKED",
  "INVESTIGATING",
  "CANDIDATE",
  "CONFLICT",
  "REPLAY",
  "UNDER_REVIEW",
  "EVIDENCE_REQUIRED",
  "RECONCILED",
  "PERMANENT_HOLD",
  "REJECTED",
  "RECOVERY_REQUIRED",
  "AWAITING_REVIEW",
] as const;
type Label = (typeof classes)[number];
async function backlog(db: D1Database) {
  const rows = await snapshot(db);
  const source = new Map<string, Entry>(),
    reviews = new Map<string, Entry[]>(),
    issues = new Map<string, Issue[]>(),
    replay = new Set<string>(),
    events = new Map<string, Journal[]>(),
    orders = new Map<string, Journal[]>(),
    variants = new Map<string, Entry[]>();
  for (const r of rows) {
    if (r.action === receiptStream) {
      source.set(r.id, r);
      append(variants, r.id.split(":")[1], r);
    } else if (r.action.startsWith(reviewPrefix))
      append(reviews, r.resource.slice(casePrefix.length), r);
    else if (r.action.startsWith(issueStream + ":"))
      append(issues, r.resource, {
        at: r.created_at,
        reason: r.action.slice(issueStream.length + 1),
      });
    else if (r.action === "commerce.test.replay") replay.add(r.resource);
    else {
      const j = {
        order_id: r.id,
        outcome: r.action,
        evidence: r.resource,
        at: r.created_at,
        sequence: r.seq,
      };
      append(events, r.action.slice("stripe-test:".length), j);
      append(orders, r.id, j);
    }
  }
  const orphanReviews = [...reviews.keys()].filter(
    (id) => !source.has(id),
  ).length;
  const items = await Promise.all(
    [...source.values()].reverse().map(async (row) => {
      const history = reviews.get(row.id) ?? [],
        latest = history.at(-1)?.action.slice(reviewPrefix.length);
      const held = history.some(
        (h) => h.action === reviewPrefix + "PERMANENT_HOLD",
      );
      const problems = issues.get(row.id) ?? [];
      const eventId = row.id.split(":")[1];
      const links = events.get(eventId) ?? [];
      const version = links.at(-1)?.sequence ?? 0;
      const project = async () => {
        try {
          const { seal, ...r } = JSON.parse(row.resource);
          if (
            row.actor !== receiptActor ||
            row.id !== "receipt:" + r.eventId + ":" + r.digest ||
            !/^[a-f0-9]{64}$/.test(r.digest) ||
            !Number.isFinite(new Date(r.at).getTime()) ||
            !Number.isFinite(Date.parse(row.created_at)) ||
            (seal !== undefined &&
              seal !== (await sha256(JSON.stringify(r)))) ||
            history.some(
              (h, i) =>
                !h.actor ||
                h.seq <= row.seq ||
                h.status !== 200 ||
                (i > 0 &&
                  history[i - 1].action === reviewPrefix + "PERMANENT_HOLD"),
            )
          )
            throw Error();
          return inspect(
            {
              ...row,
              held: Number(held),
              conflict: Number(variants.get(eventId)!.length > 1),
            },
            r as Receipt,
            problems,
            links,
            orders.get(links[0]?.order_id) ?? [],
          );
        } catch {
          return {
            id: row.id,
            received: row.created_at,
            category: "Integrity investigation",
            kind: "Unknown",
            state: held ? "held" : "UNRESOLVED",
            relation: "UNRESOLVED",
            orderId: null,
            receipt: undefined,
            issues: problems,
            evidence: [],
            reason:
              "Invalid receipt, history or journal; investigate original evidence",
          };
        }
      };
      const detail = await project();
      const tags: Label[] = [];
      const relation = detail.relation;
      if (held) tags.push("PERMANENT_HOLD");
      if (replay.has(row.id)) tags.push("REPLAY");
      if (!latest) tags.push("NEW");
      if (relation === "CONFLICT") tags.push("CONFLICT", "REJECTED");
      if (relation === "UNLINKED") {
        tags.push("UNLINKED");
        if (!problems.length) tags.push("UNCLASSIFIED", "RECOVERY_REQUIRED");
        if (detail.receipt?.session || detail.receipt?.intent || detail.orderId)
          tags.push("CANDIDATE");
      }
      if (relation === "UNRESOLVED") tags.push("RECOVERY_REQUIRED");
      if (relation === "LINKED_INCOMPLETE") tags.push("CANDIDATE");
      if (latest === "UNDER_REVIEW" || latest === "EVIDENCE_REQUIRED")
        tags.push(latest);
      if (relation === "LINKED" && !held && !latest) tags.push("RECONCILED");
      else if (!held) {
        if (!latest) tags.push("AWAITING_REVIEW");
        if (
          latest === "ESCALATED" ||
          relation === "LINKED_INCOMPLETE" ||
          relation === "UNLINKED"
        )
          tags.push("INVESTIGATING");
      }
      const priority = held
        ? "Frozen · investigation only"
        : tags.includes("CONFLICT")
          ? "Conflicting references"
          : tags.includes("RECOVERY_REQUIRED")
            ? "Recover evidence"
            : tags.includes("RECONCILED")
              ? "Linked · no review"
              : "Check relationship";
      return { ...detail, tags, priority, version, seq: row.seq };
    }),
  );
  return { items, orphanReviews };
}
export async function receiptPage(
  db: D1Database,
  before: number,
  params = new URLSearchParams(),
) {
  const { items, orphanReviews } = await backlog(db);
  const kind = params.get("kind"),
    tag = params.get("tag");
  const counts = Object.fromEntries(
    classes.map((c) => [c, items.filter((i) => i.tags.includes(c)).length]),
  );
  const oldest = items.filter((i) => !i.tags.includes("RECONCILED")).at(-1);
  const filtered = items.filter(
    (i) =>
      (!kind || i.category === kind) && (!tag || i.tags.includes(tag as Label)),
  );
  const page = filtered.filter((i) => i.seq < before).slice(0, 9);
  return {
    items: page
      .slice(0, 8)
      .map(({ receipt, issues, evidence, ...summary }) => summary),
    next: page.length > 8 ? page[7].seq : null,
    metrics: {
      total: items.length,
      counts,
      orphanReviews,
      oldest: oldest?.received ?? null,
    },
    matched: filtered.length,
    // Commit to the ordered membership, even when a swap leaves the count equal.
    membership: await sha256(
      JSON.stringify(filtered.map(({ id, seq }) => [id, seq])),
    ),
  };
}
export async function receiptDetail(db: D1Database, id: string) {
  const item = (await backlog(db)).items.find((i) => i.id === id);
  if (!item) throw Error("Missing receipt");
  return item;
}
