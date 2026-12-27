// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { Chess } from "chess.js";
import { MemoryRouter } from "react-router-dom";
import { expect, it, vi } from "vitest";
import MaxChess from "../MaxChess";
import { downloadRecord } from "../replayArchive";

vi.mock("../replayArchive", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../replayArchive")>()),
  downloadRecord: vi.fn(),
}));
vi.mock("three", async (importOriginal) => ({
  ...(await importOriginal<typeof import("three")>()),
  WebGLRenderer: class { constructor() { throw Error("No GPU in DOM fixture"); } },
}));

it("exports the displayed initial, live and replay positions as FEN", () => {
  sessionStorage.clear();
  history.replaceState(null, "", "/");
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("matchMedia", () => ({ matches: true }));
  Element.prototype.scrollIntoView = vi.fn();
  const host = document.createElement("main");
  document.body.append(host);
  const root = createRoot(host);
  const reference = new Chess();
  const click = (selector: string) => {
    const node = host.querySelector<HTMLElement>(selector);
    if (!node) throw Error(`Missing ${selector}`);
    act(() => node.click());
  };
  const exportPosition = () => {
    const button = Array.from(host.querySelectorAll("button")).find(item => item.textContent === "Export displayed FEN");
    expect(button).toBeTruthy();
    act(() => button!.click());
    expect(downloadRecord).toHaveBeenLastCalledWith("max-chess-position.fen", "text/plain", reference.fen() + "\n");
  };
  try {
    act(() => root.render(createElement(MemoryRouter, {}, createElement(MaxChess))));
    exportPosition();
    click('.chess-view-toggle button:last-child');
    click('.chess-2d [aria-label="e2 white p"]');
    click('.chess-2d [aria-label="e4 empty"]');
    reference.move("e4");
    click('.chess-2d [aria-label="e7 black p"]');
    click('.chess-2d [aria-label="e5 empty"]');
    reference.move("e5");
    exportPosition();
    click('.chess-move-list button:first-child');
    reference.undo();
    exportPosition();
  } finally {
    act(() => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
    vi.clearAllMocks();
    history.replaceState(null, "", "/");
  }
});
