// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { Tournament } from "../chess/Tournament";

it("retains the champion on a duplicate semifinal selection but invalidates a changed final", async () => {
  const host = document.createElement("div");
  const root = createRoot(host);
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  try {
    await act(async () => root.render(<Tournament />));
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
    for (const [index, input] of Array.from(host.querySelectorAll("input")).entries()) {
      await act(async () => {
        setter.call(input, "Fixture " + index);
        input.dispatchEvent(new Event("input", { bubbles: true }));
      });
    }
    await act(async () => host.querySelector("form")!.requestSubmit());
    const choose = (index: number) => act(async () => host.querySelectorAll<HTMLButtonElement>(".chess-match button")[index].click());
    await choose(0);
    await choose(2);
    await choose(4);
    expect(host.textContent).toContain("Champion: Fixture 0");
    await choose(2);
    expect(host.textContent).toContain("Champion: Fixture 0");
    await choose(3);
    expect(host.textContent).not.toContain("Champion:");
  } finally {
    await act(async () => root.unmount());
    vi.unstubAllGlobals();
  }
});
