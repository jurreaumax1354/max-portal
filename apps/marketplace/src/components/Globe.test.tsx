// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { MemoryRouter, useLocation } from "react-router-dom";
import { expect, it, vi } from "vitest";
import WorldExperience from "../world/WorldExperience";
import { globe } from "../../../../contracts/globe";
import { activeDistricts } from "../world/districts";
import Ecosystem from "../../../pages/src/pages/Ecosystem";
import UniverseMax from "../../../pages/src/pages/UniverseMax";

vi.mock("../../../pages/src/hooks/useApi", () => ({ useApi: () => ({ loading: true }) }));
vi.mock("../../../pages/src/components/bemax/BemaxOperations", () => ({ BemaxOperations: () => null }));

function Shell() {
  const { pathname } = useLocation();
  return pathname === "/world" ? <WorldExperience /> : <output>{pathname}</output>;
}

it("routes Portal and BEEMAX to one public globe without staff context", async () => {
  const host = document.createElement("div");
  const root = createRoot(host);
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  try {
    for (const Page of [Ecosystem, UniverseMax]) {
      await act(async () => root.render(<MemoryRouter><Page /></MemoryRouter>));
      const link = host.querySelector<HTMLAnchorElement>('a[href$="/world"]')!;
      expect(new URL(link.href).pathname).toBe("/world");
      expect(link.rel).toContain("noreferrer");
    }
  } finally {
    await act(async () => root.unmount());
    vi.unstubAllGlobals();
  }
});

it("navigates the existing registry, with no ambient account lookup or badge carryover", async () => {
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  const fetch = vi.fn(async () => Response.json({ city: "chess", visibility: "self", archetype: "Local player" }));
  vi.stubGlobal("fetch", fetch);
  vi.stubGlobal("scrollTo", vi.fn());
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  try {
    await act(async () => root.render(<MemoryRouter initialEntries={["/world"]}><Shell /></MemoryRouter>));
    const map = host.querySelector(".living-globe")!;
    expect(Object.keys(globe.cities).sort()).toEqual(activeDistricts.map(d => d.id).sort());
    expect(map.querySelectorAll("[type=radio]")).toHaveLength(4);
    expect(map.querySelector('a[href="/max-chess#tournament"]')).toBeTruthy();
    expect(fetch).not.toHaveBeenCalled();
    const consent = map.querySelector<HTMLInputElement>("[type=checkbox]")!;
    await act(async () => consent.click());
    expect(map.textContent).toContain("Local player");
    await act(async () => consent.click());
    expect(map.textContent).not.toContain("Local player");
    await act(async () => consent.click());
    await act(async () => map.querySelectorAll<HTMLInputElement>("[type=radio]")[1]!.click());
    expect(map.textContent).toContain("Presence hidden");
    expect(map.textContent).not.toContain("Local player");
    await act(async () => map.querySelector("button")!.click());
    expect(host.textContent).toBe("/world/signal-garden");
  } finally {
    await act(async () => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  }
});
