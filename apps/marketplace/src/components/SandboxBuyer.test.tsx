// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { vi } from "vitest";
import { SandboxBuyer } from "./SandboxBuyer";
import { expect, it } from "vitest";
import { sandboxHandoff } from "./SandboxBuyer";
import { parseCheckout } from "../reviewed-offer";
it("binds sandbox SDK bootstrap to the pending order", () => {
  const h = { provider: "square", client: "sandbox", location: "fixture" };
  const row = { id: "order", status: "pending", handoff: h };
  expect(sandboxHandoff(row, "order")).toEqual(h);
  expect(sandboxHandoff({ ...row, status: "paid" }, "order")).toBeNull();
  expect(sandboxHandoff(row, "other")).toBeNull();
  expect(
    sandboxHandoff({ ...row, handoff: { ...h, provider: "custom" } }, "order"),
  ).toBeNull();
});
it("accepts only the sandbox PayPal approval endpoint", () => {
  const url = "https://www.sandbox.paypal.com/checkoutnow?token=abc";
  const row = { id: "order", status: "pending", url };
  expect(parseCheckout(row, row.id)).toBe(url);
  for (const invalid of [
    url.replace("sandbox.", ""),
    url.replace("checkoutnow", "other"),
    url.split("?")[0],
  ]) {
    expect(() => parseCheckout({ ...row, url: invalid }, row.id)).toThrow();
  }
});

for (const provider of ["square", "braintree", "paypal"] as const) {
  it(
    "synthetic " +
      provider +
      " buyer submits no client amount or success claim",
    async () => {
      const host = document.createElement("div");
      document.body.appendChild(host);
      const root = createRoot(host);
      const send = vi
        .fn()
        .mockResolvedValue(Response.json({ submitted: false }));
      vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
      vi.stubGlobal("fetch", send);
      const appended = vi
        .spyOn(document.head, "append")
        .mockImplementation((node) => {
          if (node instanceof HTMLScriptElement)
            queueMicrotask(() => node.dispatchEvent(new Event("load")));
        });
      const destroy = vi.fn(async () => {});
      vi.stubGlobal("Square", {
        payments: () => ({
          card: async () => ({
            attach: async () => {},
            destroy,
            tokenize: async () => ({ status: "OK", token: "fake-nonce" }),
          }),
        }),
      });
      vi.stubGlobal("braintree", {
        client: { create: async () => ({}) },
        hostedFields: {
          create: async () => ({
            teardown: destroy,
            tokenize: async () => ({ nonce: "fake-nonce" }),
          }),
        },
      });
      try {
        await act(async () =>
          root.render(
            <SandboxBuyer
              order="test"
              handoff={
                provider === "paypal"
                  ? undefined
                  : { provider, location: "shop", client: "synthetic" }
              }
            />,
          ),
        );
        const button = host.querySelector("button")!;
        expect(button.disabled).toBe(false);
        await act(async () => button.click());
        expect(send).toHaveBeenCalledOnce();
        expect(send.mock.calls[0][0]).toBe("/api/orders/test/checkout");
        expect(JSON.parse(send.mock.calls[0][1].body)).toEqual(
          provider === "paypal"
            ? { step: "confirm" }
            : { step: "confirm", nonce: "fake-nonce" },
        );
        expect(host.textContent).toContain("unconfirmed");
        expect(button.disabled).toBe(true);
      } finally {
        await act(async () => root.unmount());
        host.remove();
        appended.mockRestore();
        vi.unstubAllGlobals();
      }
      if (provider !== "paypal") expect(destroy).toHaveBeenCalledOnce();
    },
  );
}
