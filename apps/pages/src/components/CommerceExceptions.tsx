import { useState, useCallback } from "react";
import { api } from "../api/client";
import { useApi } from "../hooks/useApi";
import { AsyncState } from "./AsyncState";

const path = "/api/marketplace/local-exceptions";
type Case = {
  id: string;
  orderId: string | null;
  received?: string;
  relation?: string;
  category: string;
  state: string;
  kind?: string;
  attempts?: number;
  due?: number;
  reason?: string;
  attemptRef?: string;
};
type Detail = {
  version?: number;
  receipt?: Record<string, string | number>;
  issues?: { at: string; reason: string }[];
  relation?: string;
  reason?: string;
  reviews: {
    id: string;
    actor: string;
    disposition: string;
    at: string;
    reason: string;
  }[];
  evidence: {
    sequence: number;
    capture?: string;
    attempt?: string;
    category: string;
    outcome: string;
    at: string;
  }[];
  delivery: {
    seq: number;
    state: string;
    attempts: number;
    at: string;
    reason: string | null;
  }[];
  more: boolean;
};
const load = (signal: AbortSignal) =>
  api<{ items: Case[]; more: boolean }>(path, { signal });
export function CommerceExceptions() {
  const state = useApi(load);
  const [selected, select] = useState<string>();
  return (
    <section className="panel" style={{ overflowWrap: "anywhere" }}>
      <h2>Commerce exceptions</h2>
      <p>
        Local Governor review. Recording a review does not send a notification
        or retry a payment.
      </p>
      <ReceiptQueue />
      <AsyncState {...state} retry={state.reload} />
      {state.data && !state.error && (
        <>
          <button type="button" onClick={state.reload}>
            Refresh exceptions
          </button>
          {state.data.more && <p>Showing a limited set of exceptions.</p>}
          {!state.data.items.length && (
            <p>No unresolved notifications or attempts.</p>
          )}
          {state.data.items.map((item) => (
            <article key={item.id}>
              <h3>
                {item.category} ·{" "}
                {item.state === "held" ? "Permanent hold" : item.state}
              </h3>
              <p>
                {item.id} · Order {item.orderId}{" "}
                {item.attemptRef && " · Session " + item.attemptRef}
              </p>
              <p>
                {item.kind}{" "}
                {item.attempts !== undefined && " · Attempts: " + item.attempts}{" "}
                {item.reason}
              </p>
              {item.due !== undefined && (
                <p>
                  {item.state === "sending"
                    ? "Claim expires"
                    : "Next retry eligibility"}
                  : {new Date(item.due).toISOString()}
                </p>
              )}
              <button
                type="button"
                aria-expanded={selected === item.id}
                onClick={() =>
                  select(selected === item.id ? undefined : item.id)
                }
              >
                {selected === item.id
                  ? "Hide history"
                  : "Inspect " + item.orderId}
              </button>
              {selected === item.id && <History key={item.id} item={item} />}
            </article>
          ))}
        </>
      )}
    </section>
  );
}
function ReceiptQueue() {
  const [pages, page] = useState([Number.MAX_SAFE_INTEGER]);
  const cursor = pages.at(-1)!;
  const [membership, pinMembership] = useState<string>();
  const [kind, type] = useState("");
  const [tag, filter] = useState("");
  function reset() {
    pinMembership(undefined);
    select(undefined);
    page([Number.MAX_SAFE_INTEGER]);
  }
  const [selected, select] = useState<string>();
  const load = useCallback(
    (signal: AbortSignal) =>
      api<{
        items: (Case & { seq: number; tags: string[]; priority: string })[];
        matched: number;
        membership: string;
        metrics: {
          total: number;
          counts: Record<string, number>;
          oldest: string | null;
          orphanReviews: number;
        };
        next: number | null;
      }>(
        path +
          "?" +
          new URLSearchParams({ receipts: String(cursor), tag, kind }),
        { signal },
      ),
    [cursor, kind, tag],
  );
  const state = useApi(load);
  const membershipChanged =
    membership !== undefined &&
    state.data !== undefined &&
    membership !== state.data.membership;
  return (
    <section>
      <h3>Financial evidence · test receipts</h3>
      <p>
        Candidate references only. A journal link does not establish settlement.
      </p>
      <button
        onClick={() => {
          select(undefined);
          reset();
          state.reload();
        }}
      >
        Latest receipts
      </button>
      <AsyncState {...state} retry={state.reload} />
      {membershipChanged && (
        <p role="status">
          Matching receipts changed. Choose Latest receipts to restart this
          view.
        </p>
      )}
      {state.data && !state.error && !membershipChanged && (
        <>
          <h4>Backlog · {state.data.metrics.total} receipts</h4>
          {state.data.metrics.orphanReviews > 0 && (
            <p role="alert">
              Recovery required · {state.data.metrics.orphanReviews} cases with
              orphan reviews
            </p>
          )}
          <p>
            Oldest unresolved:{" "}
            {state.data.metrics.oldest
              ? state.data.metrics.oldest +
                " UTC (" +
                Math.max(
                  0,
                  Math.floor(
                    (Date.now() - Date.parse(state.data.metrics.oldest + "Z")) /
                      60000,
                  ),
                ) +
                " min)"
              : "None"}
          </p>
          <label>
            Evidence type{" "}
            <select
              value={kind}
              onChange={(e) => {
                type(e.target.value);
                reset();
              }}
            >
              <option value="">All types</option>
              {[
                "Payment evidence",
                "Refund evidence",
                "Dispute evidence",
                "Integrity investigation",
              ].map((k) => (
                <option key={k}>{k}</option>
              ))}
            </select>
          </label>{" "}
          <label>
            Backlog state{" "}
            <select
              value={tag}
              onChange={(e) => {
                filter(e.target.value);
                reset();
              }}
            >
              <option value="">All states</option>
              {Object.entries(state.data.metrics.counts).map(
                ([name, count]) => (
                  <option key={name} value={name}>
                    {name.replaceAll("_", " ")} ({count})
                  </option>
                ),
              )}
            </select>
          </label>
          <p>
            {state.data.matched} matching · Page {pages.length} · Counts cover
            all receipts and can overlap.
          </p>
          {pages.length > 1 && (
            <button
              onClick={() => {
                select(undefined);
                page(pages.slice(0, -1));
              }}
            >
              Newer receipts
            </button>
          )}
          {!state.data.items.length && <p>No test receipts.</p>}
          {state.data.items.map((item) => (
            <article key={item.id}>
              <h4>
                {item.category} ·{" "}
                {item.state === "held" ? "Permanent hold" : item.state}
              </h4>
              <p>
                {item.priority} · {item.tags.join(" · ")}
                <br />
                {item.kind} · Received {item.received} UTC
              </p>
              <p>
                Candidate order: {item.orderId ?? "Unknown"} · {item.reason}
              </p>
              <button
                aria-expanded={selected === item.id}
                onClick={() =>
                  select(selected === item.id ? undefined : item.id)
                }
              >
                {selected === item.id ? "Hide" : "Inspect"}{" "}
                {item.id.split(":")[1]}
              </button>
              {selected === item.id && (
                <History key={item.id} item={item} changed={state.reload} />
              )}
            </article>
          ))}
          {state.data.next && (
            <button
              onClick={() => {
                select(undefined);
                pinMembership(state.data!.membership);
                page([
                  ...pages.slice(0, -1),
                  pages.length === 1 ? state.data!.items[0].seq + 1 : cursor,
                  state.data!.next!,
                ]);
              }}
            >
              Older receipts
            </button>
          )}
        </>
      )}
    </section>
  );
}
function History({ item, changed }: { item: Case; changed?: () => void }) {
  const query = path + "?" + new URLSearchParams({ id: item.id });
  const load = useCallback(
    (signal: AbortSignal) => api<Detail>(query, { signal }),
    [query],
  );
  const state = useApi(load);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [disposition, select] = useState("UNDER_REVIEW");
  const latest = state.data?.reviews[0];
  return (
    <div>
      <AsyncState {...state} retry={state.reload} />
      {state.data && !state.error && (
        <>
          {state.data.receipt && (
            <>
              <p>
                {state.data.relation} · {state.data.reason}
              </p>
              <dl>
                {Object.entries(state.data.receipt).map(([k, v]) => (
                  <div key={k}>
                    <dt>{k}</dt>
                    <dd>
                      {k === "at" ? new Date(Number(v)).toISOString() : v}
                    </dd>
                  </div>
                ))}
              </dl>
              {state.data.issues?.map((i) => (
                <p key={i.reason}>
                  {i.at} · {i.reason}
                </p>
              ))}
            </>
          )}
          <h4>Audit history · {latest?.disposition ?? "OPEN"}</h4>
          {state.data.more && <p>Showing the most recent history.</p>}
          <ul>
            {state.data.reviews.map((r) => (
              <li key={r.id}>
                {r.at} · {r.actor} · {r.disposition} · {r.reason}
              </li>
            ))}
            {state.data.delivery.map((r) => (
              <li key={r.seq}>
                {r.at} · Delivery {r.state} · Attempt {r.attempts} {r.reason}
              </li>
            ))}
            {state.data.evidence.map((r) => (
              <li key={r.sequence}>
                {r.at} · {r.category} #{r.sequence} · {r.outcome}
                {r.attempt && " · Attempt " + r.attempt}
                {r.capture && " · Capture " + r.capture}
              </li>
            ))}
          </ul>
          {latest?.disposition !== "PERMANENT_HOLD" && (
            <>
              <label>
                Review disposition{" "}
                <select
                  value={disposition}
                  onChange={(e) => select(e.target.value)}
                >
                  {state.data.receipt && (
                    <option value="PERMANENT_HOLD">Permanent hold</option>
                  )}
                  <option value="UNDER_REVIEW">Under review</option>
                  <option value="EVIDENCE_REQUIRED">Evidence required</option>
                  <option value="ESCALATED">Escalated</option>
                </select>
              </label>
              <button
                type="button"
                disabled={saving || state.refreshing}
                onClick={async () => {
                  setSaving(true);
                  setError("");
                  try {
                    await api(query, {
                      method: "POST",
                      body: JSON.stringify({
                        disposition,
                        previous: latest?.id ?? "",
                        version: state.data?.version,
                      }),
                    });
                    changed?.();
                  } catch (e) {
                    setError(
                      e instanceof Error
                        ? e.message
                        : "Review could not be recorded",
                    );
                  } finally {
                    state.reload();
                    setSaving(false);
                  }
                }}
              >
                Record review
              </button>
            </>
          )}
          {error && <p role="alert">{error}</p>}
        </>
      )}
    </div>
  );
}
