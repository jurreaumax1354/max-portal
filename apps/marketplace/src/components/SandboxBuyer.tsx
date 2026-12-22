import { useEffect, useId, useRef, useState } from "react";
import { post } from "../api";
type Handoff = {
  provider: "square" | "braintree";
  client: string;
  location: string;
};
type Card = {
  attach: (selector: string) => Promise<void>;
  tokenize: () => Promise<{ status: string; token?: string }>;
  destroy: () => Promise<void>;
};
type Fields = {
  tokenize: () => Promise<{ nonce: string }>;
  teardown: () => Promise<void>;
};
type SDK = {
  Square?: {
    payments: (app: string, location: string) => { card: () => Promise<Card> };
  };
  braintree?: {
    client: { create: (options: object) => Promise<unknown> };
    hostedFields: { create: (options: object) => Promise<Fields> };
  };
};
const scripts = new Map<string, Promise<void>>();
function load(src: string) {
  const existing = scripts.get(src);
  if (existing) return existing;
  const promise = new Promise<void>((resolve, reject) => {
    const node = document.createElement("script");
    node.src = src;
    node.onload = () => resolve();
    node.onerror = () => {
      scripts.delete(src);
      reject(Error("Sandbox unavailable"));
    };
    document.head.append(node);
  });
  scripts.set(src, promise);
  return promise;
}
export function sandboxHandoff(raw: unknown, order: string) {
  const data = raw as { id?: string; status?: string; handoff?: Handoff };
  const h = data?.handoff;
  return data?.id === order &&
    data.status === "pending" &&
    h &&
    ["square", "braintree"].includes(h.provider) &&
    typeof h.client === "string" &&
    typeof h.location === "string"
    ? h
    : null;
}
export function SandboxBuyer({
  order,
  handoff,
}: {
  order: string;
  handoff?: Handoff;
}) {
  const prefix = "pay" + useId().replace(/[^a-z0-9]/gi, "");
  const token = useRef<() => Promise<string>>(null);
  const [ready, setReady] = useState(!handoff),
    [message, setMessage] = useState("");
  useEffect(() => {
    if (!handoff) return;
    const sdk = window as unknown as SDK;
    let active = true,
      remove: (() => Promise<void>) | undefined;
    async function prepare(h: Handoff) {
      if (h.provider === "square") {
        await load("https://sandbox.web.squarecdn.com/v1/square.js");
        if (!active) return;
        const card = await sdk.Square!.payments(h.client, h.location).card();
        if (!active) return card.destroy();
        remove = () => card.destroy();
        await card.attach("#" + prefix + "number");
        if (active)
          token.current = async () => {
            const t = await card.tokenize();
            if (t.status !== "OK" || !t.token) throw Error();
            return t.token;
          };
      } else {
        const base = "https://js.braintreegateway.com/web/3.132.0/js/";
        await load(base + "client.min.js");
        await load(base + "hosted-fields.min.js");
        if (!active) return;
        const client = await sdk.braintree!.client.create({
          authorization: h.client,
        });
        const fields = await sdk.braintree!.hostedFields.create({
          client,
          fields: Object.fromEntries(
            ["number", "cvv", "expirationDate"].map((k) => [
              k,
              { selector: "#" + prefix + k },
            ]),
          ),
        });
        if (!active) return fields.teardown();
        remove = () => fields.teardown();
        token.current = async () => (await fields.tokenize()).nonce;
      }
      if (active) setReady(true);
    }
    void prepare(handoff).catch(() => {
      if (active) setMessage("Sandbox unavailable. Check your saved order.");
    });
    return () => {
      active = false;
      token.current = null;
      void remove?.().catch(() => {});
    };
  }, [handoff, prefix]);
  return (
    <section aria-label="Sandbox authorization">
      {handoff && (
        <>
          <p>
            Sandbox only. Use provider test values. Never enter real payment
            details.
          </p>
          {(handoff.provider === "square"
            ? ["number"]
            : ["number", "expirationDate", "cvv"]
          ).map((k) => (
            <div key={k}>
              {k}
              <div style={{ minHeight: 48 }} id={prefix + k} />
            </div>
          ))}
        </>
      )}
      <button
        disabled={!ready}
        onClick={async () => {
          setReady(false);
          try {
            const nonce = handoff ? await token.current!() : undefined;
            const r = await post<{ submitted: boolean }>(
              "/api/orders/" + order + "/checkout",
              { step: "confirm", nonce },
            );
            if (!r.submitted) throw Error();
            window.location.assign(
              "/account?order=" + encodeURIComponent(order),
            );
          } catch {
            setMessage(
              "Authorization unconfirmed. Check your order history before retrying.",
            );
          }
        }}
      >
        Confirm {handoff?.provider ?? "PayPal"} sandbox payment
      </button>
      <p role="status">{message}</p>
    </section>
  );
}
