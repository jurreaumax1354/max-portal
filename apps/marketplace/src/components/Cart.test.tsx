// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { MemoryRouter } from "react-router-dom";
import { expect, it, vi } from "vitest";
import { Cart } from "./Cart";

it("isolates synthetic carts, rechecks identity and terms, and clears a confirmed release", async () => {
  const item = { id: "book", slug: "book", title: "Synthetic book", creatorName: "Studio",
    priceMinor: 1299, currency: "USD", type: "media", summary: "", creatorSlug: "studio" };
  const host = document.createElement("div");
  const root = createRoot(host);
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  let current = { ...item, priceMinor: 1599 };
  vi.stubGlobal("fetch", async () => Response.json(current));
  const render = async (customer: string, product?: typeof item) => {
    await act(async () => root.render(<MemoryRouter>
      <Cart key={customer + (product ? ":product" : "")} customer={customer} product={product}
        purchase={(id, accept) => <button onClick={accept}>Confirm {id}</button>} />
    </MemoryRouter>));
  };
  const click = (text: string) => act(() => {
    Array.from(host.querySelectorAll("button")).find(b => b.textContent === text)!.click();
  });
  try {
    await render("first", item);
    await click("Add to cart");
    await render("other");
    expect(host.textContent).toContain("empty");
    current.id = "replacement";
    await render("first");
    expect(host.textContent).toContain("no longer available");
    expect(host.textContent).not.toContain("Confirm");
    await render("other");
    current.id = item.id;
    await render("first");
    expect(host.textContent).toContain("15.99");
    await click("Confirm book");
    expect(host.textContent).toContain("Order confirmed");
    expect(host.textContent).toContain("empty");
  } finally {
    act(() => root.unmount());
    sessionStorage.clear();
    vi.unstubAllGlobals();
  }
});
