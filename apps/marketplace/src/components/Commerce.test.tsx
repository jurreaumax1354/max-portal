// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { MemoryRouter } from "react-router-dom";
import { afterEach, expect, it, vi } from "vitest";
import { ListingInterest } from "./ListingInterest";
import { SellerSubmissions } from "./SellerSubmissions";

const host = document.createElement("div");
const mount = () => {
  document.body.append(host);
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  return createRoot(host);
};
afterEach(() => vi.unstubAllGlobals());

it("retries a synthetic course availability request with the same reference and no booking claim", async () => {
  const root = mount();
  const submit = vi.fn().mockRejectedValueOnce(new Error("lost")).mockResolvedValue({ id: "fixture" });
  try {
    await act(async () => root.render(<ListingInterest course listingId="course" revision={3} submit={submit} />));
    const select = host.querySelector("select")!;
    select.value = "availability";
    await act(async () => { select.dispatchEvent(new Event("change", { bubbles: true })); });
    host.querySelector<HTMLInputElement>("[name=date]")!.value = "2099-01-03";
    host.querySelector("textarea")!.value = "Morning";
    host.querySelector<HTMLInputElement>("[name=consent]")!.checked = true;
    for (let i = 0; i < 2; i++) await act(async () => host.querySelector("button")!.click());
    expect(submit).toHaveBeenCalledTimes(2);
    expect(submit.mock.calls[0]).toEqual(submit.mock.calls[1]);
    expect(submit.mock.calls[0][0]).toMatchObject({ kind: "enquiry", revision: 3,
      message: expect.stringContaining("2099-01-03"), consent: true });
    expect(host.textContent).toContain("No order or payment");
  } finally { act(() => root.unmount()); }
});

it("shows the synthetic seller and separates reviewed items from pending work", async () => {
  const root = mount();
  vi.stubGlobal("fetch", async (path: string) => Response.json(path === "/api/account"
    ? { id: "fixture", name: "Fixture Studio" }
    : { uploadsEnabled: false, items: [
      { id: "one", title: "Draft", status: "pending" }, { id: "two", title: "Book", status: "approved" },
    ] }));
  try {
    await act(async () => root.render(<MemoryRouter><SellerSubmissions /></MemoryRouter>));
    expect(host.textContent).toContain("Fixture Studio");
    expect(host.textContent).toContain("Draft");
    await act(async () => host.querySelector<HTMLInputElement>("input[type=checkbox]")!.click());
    expect(host.textContent).not.toContain("Draft");
    expect(host.textContent).toContain("Book");
  } finally { act(() => root.unmount()); }
});
