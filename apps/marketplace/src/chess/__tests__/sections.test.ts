// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { MemoryRouter } from "react-router-dom";
import { expect, it, vi } from "vitest";
import MaxChess from "../MaxChess";

vi.mock("three", async (importOriginal) => ({
  ...(await importOriginal<typeof import("three")>()),
  WebGLRenderer: class { constructor() { throw Error("No GPU in DOM fixture"); } },
}));

it("offers focused sections while preserving all nine workspaces and disabling unavailable profiles", () => {
  sessionStorage.clear(); history.replaceState(null, "", "/");
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("matchMedia", () => ({ matches: true }));
  Element.prototype.scrollIntoView = vi.fn();
  const host = document.createElement("main"); document.body.append(host);
  const root = createRoot(host);
  try {
    act(() => root.render(createElement(MemoryRouter, {}, createElement(MaxChess))));
    const sections = host.querySelector('[aria-label="Chess sections"]')!;
    expect([...sections.querySelectorAll("a")].map(a => a.textContent)).toEqual(["PLAY", "COMPETE", "ANALYZE", "REPLAY", "LEARN"]);
    expect(sections.querySelector<HTMLButtonElement>("button")?.disabled).toBe(true);
    expect(host.querySelectorAll('.chess-journey a')).toHaveLength(9);
    const analyze = [...sections.querySelectorAll("a")].find(a => a.textContent === "ANALYZE")!;
    act(() => analyze.click());
    expect(host.querySelector('#stockfish-title')?.closest('[hidden]')).toBeNull();
    expect(host.querySelector('[aria-label="Other intelligence availability"]')?.textContent).toContain("BEEMAX staff operations unavailable");
  } finally {
    act(() => root.unmount()); host.remove(); vi.unstubAllGlobals(); history.replaceState(null, "", "/");
  }
});
