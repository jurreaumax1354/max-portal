import { useApi } from "../../../pages/src/hooks/useApi";
import { request, post } from "../api";
import { useState } from "react";
import type { Interest } from "../../../../icvs/mmos/marketplace-interest";

// Mount keyed by listing and revision, only with an authenticated submission handler.
export function ListingInterest({
  course = false,
  listingId,
  revision,
  submit,
}: {
  course?: boolean;
  listingId: string;
  revision: number;
  submit(input: Interest): Promise<{ id: string }>;
}) {
  const [availability, setAvailability] = useState(false);
  const [pending, setPending] = useState<Interest>();
  const [receipt, setReceipt] = useState("");
  const [busy, setBusy] = useState(false);
  if (receipt)
    return (
      <p role="status">
        Received · Reference {receipt}. No order or payment was created.
      </p>
    );
  return (
    <form
      onSubmit={async (event) => {
        event.preventDefault();
        if (busy) return;
        const data = new FormData(event.currentTarget);
        const message = String(data.get("message"));
        if (!pending && availability && message.length > 850) {
          const field = event.currentTarget.querySelector("textarea")!;
          field.setCustomValidity("Shorten your request to 850 characters.");
          field.reportValidity();
          return;
        }
        const input = pending ?? {
          key: crypto.randomUUID(),
          listingId,
          revision,
          message: availability
            ? `Course availability request · Preferred date: ${data.get("date")} · Participants: ${data.get("places")}\n${message}`
            : message,
          kind: availability ? "enquiry" : data.get("kind") as Interest["kind"],
          consent: data.has("consent"),
        };
        setBusy(true);
        setPending(input);
        try {
          const result = await submit(input);
          if (result.id) setReceipt(result.id);
        } catch {
          /* Keep the exact request for retry after an uncertain response. */
        } finally {
          setBusy(false);
        }
      }}
    >
      <fieldset disabled={busy || !!pending} style={{ minWidth: 0 }}>
        <legend>Contact the team</legend>
        <label>
          Reason{" "}
          <select name="kind" onChange={e => {
            setAvailability(e.target.value === "availability");
            e.target.form?.querySelector("textarea")?.setCustomValidity("");
          }}>
            {course && <option value="availability">Check course availability</option>}
            <option value="enquiry">Enquiry</option>
            <option value="purchase interest">Purchase interest</option>
          </select>
        </label>
        {availability && <>
          <p>The team will check availability. This request does not reserve a place.
            You can withdraw an open request from your account.</p>
          <label>Preferred date <input type="date" name="date" required
            min={new Date().toLocaleDateString("sv-SE")} /></label>
          <label>Participants <input name="places" type="number" required min={1} max={999} defaultValue={1} /></label>
        </>}
        <label>
          Message{" "}
          <textarea
            name="message"
            required
            maxLength={availability ? 850 : 1000}
            onChange={(e) =>
              e.target.setCustomValidity(
                e.target.value.trim() ? "" : "Enter a message",
              )
            }
          />
        </label>
        <label>
          <input type="checkbox" name="consent" required /> I agree to follow-up
          about this listing.
        </label>
      </fieldset>
      <p>This does not place an order or take payment.</p>
      {pending && !busy && (
        <p role="alert">
          Receipt unconfirmed. Retry this same message to avoid a duplicate.
        </p>
      )}
      <button disabled={busy}>
        {busy ? "Sending…" : pending ? "Retry submission" : "Send message"}
      </button>
    </form>
  );
}

const receipts = (signal: AbortSignal) =>
  request<{
    items: { id: string; title: string; revision: number; status: string }[];
  }>("/api/marketplace/interests", { signal });
export function InterestHistory() {
  const state = useApi(receipts);
  const [message, setMessage] = useState("");
  return (
    <section className="panel" style={{ overflowWrap: "anywhere" }}>
      <h2>Your enquiries</h2>
      {state.error && <button onClick={state.reload}>Retry enquiries</button>}
      {state.data?.items.map((item) => (
        <article key={item.id}>
          <h3>
            {item.title} · v{item.revision}
          </h3>
          <p>
            {item.id} · {item.status}
          </p>
          {item.status === "received" && (
            <button
              onClick={async () => {
                try {
                  await post(
                    "/api/marketplace/interests/" + item.id + "/withdraw",
                    {},
                  );
                  setMessage("Withdrawal recorded.");
                  state.reload();
                } catch {
                  setMessage(
                    "Could not withdraw. Refresh and check the status.",
                  );
                }
              }}
            >
              Withdraw enquiry
            </button>
          )}
        </article>
      ))}
      <p role="status">{message}</p>
    </section>
  );
}
