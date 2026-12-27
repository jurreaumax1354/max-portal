// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter } from "react-router-dom";
import { Chess } from "chess.js";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import MaxChess from "../MaxChess";
import { finish } from "../match";

vi.mock("three", async (importOriginal) => ({
  ...(await importOriginal<typeof import("three")>()),
  WebGLRenderer: class { constructor() { throw Error("No GPU in DOM fixture"); } },
}));

const key = "max-chess:device-save:v1";
let root: Root | undefined;
function mount() {
  root = createRoot(document.getElementById("app")!);
  act(() => root!.render(createElement(MemoryRouter, { initialEntries: ["/max-chess"] }, createElement(MaxChess))));
}
function click(selector: string) {
  const node = document.querySelector<HTMLElement>(selector);
  if (!node) throw Error(`Missing ${selector}`);
  act(() => node.click());
}
function button(name: string) {
  const node = [...document.querySelectorAll("button")].find(item => item.textContent === name);
  if (!node) throw Error(`Missing ${name}`);
  act(() => node.click());
}

beforeEach(() => {
  sessionStorage.clear();
  localStorage.clear();
  history.replaceState(null, "", "/");
  document.body.innerHTML = '<main id="app"></main>';
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("matchMedia", () => ({ matches: true }));
  vi.stubGlobal("confirm", vi.fn(() => true));
  Element.prototype.scrollIntoView = vi.fn();
});
afterEach(() => {
  if (root) act(() => root!.unmount());
  root = undefined;
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  sessionStorage.clear();
  localStorage.clear();
});

it("saves explicitly, survives a closed tab, restores the match and replays without changing the save", () => {
  mount();
  click(".chess-view-toggle button:last-child");
  click('[aria-label="e2 white p"]');
  click('[aria-label="e4 empty"]');
  click('[aria-label="e7 black p"]');
  click('[aria-label="e5 empty"]');
  expect(localStorage.getItem(key)).toBeNull();
  button("Save current game");
  const saved = localStorage.getItem(key)!;
  expect(JSON.parse(saved).pgn).toContain("e4 e5");

  act(() => root!.unmount());
  root = undefined;
  sessionStorage.clear(); // A new tab does not inherit the old tab's draft.
  mount();
  button("Restore device save");
  expect(window.confirm).toHaveBeenCalled();
  expect(document.querySelector(".chess-move-list")?.textContent).toContain("e4");
  expect(document.querySelector(".chess-move-list")?.textContent).toContain("e5");
  click(".chess-view-toggle button:last-child");
  button("Replay from start");
  expect(document.querySelector('[aria-label="e2 white p"]')).toBeTruthy();
  button("Return to live board");
  expect(document.querySelector('[aria-label="e5 black p"]')).toBeTruthy();
  expect(localStorage.getItem(key)).toBe(saved);
});

it("does not overwrite an existing device save or replace the match when confirmation is declined", () => {
  mount();
  button("Save current game");
  const saved = localStorage.getItem(key);
  click(".chess-view-toggle button:last-child");
  click('[aria-label="e2 white p"]');
  click('[aria-label="e4 empty"]');
  vi.mocked(window.confirm).mockReturnValue(false);
  button("Save current game");
  expect(localStorage.getItem(key)).toBe(saved);
  const currentDraft = sessionStorage.getItem("max-draft-v1:marketplace-tab:chess-game-pgn");
  button("Restore device save");
  expect(document.querySelector('[aria-label="e4 white p"]')).toBeTruthy();
  expect(sessionStorage.getItem("max-draft-v1:marketplace-tab:chess-game-pgn")).toBe(currentDraft);
  button("Delete device save");
  expect(localStorage.getItem(key)).toBe(saved);
});

it("rejects damaged or unavailable storage without modifying the live game", () => {
  mount();
  click(".chess-view-toggle button:last-child");
  click('[aria-label="e2 white p"]');
  click('[aria-label="e4 empty"]');
  localStorage.setItem(key, JSON.stringify({ version: 1, pgn: "1. d4 *", fen: "mismatch" }));
  const damaged = localStorage.getItem(key);
  button("Restore device save");
  expect(document.body.textContent).toContain("The device save could not be read");
  expect(document.querySelector('[aria-label="e4 white p"]')).toBeTruthy();
  expect(localStorage.getItem(key)).toBe(damaged);
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("Quota"); });
  button("Save current game");
  expect(document.body.textContent).toContain("The game could not be saved");
  expect(localStorage.getItem(key)).toBe(damaged);
});

it("preserves a custom starting position and recorded resignation across restoration", () => {
  const game = new Chess("7k/P7/8/8/8/8/8/7K w - - 0 1");
  game.move({ from: "a7", to: "a8", promotion: "r" });
  finish(game, "1-0", "Resignation");
  sessionStorage.setItem("max-draft-v1:marketplace-tab:chess-game-pgn", JSON.stringify(game.pgn()));
  mount();
  button("Save current game");
  act(() => root!.unmount());
  root = undefined;
  sessionStorage.clear();
  mount();
  button("Restore device save");
  expect(document.body.textContent).toContain("Resignation — White wins");
  const restored = new Chess();
  restored.loadPgn(JSON.parse(sessionStorage.getItem("max-draft-v1:marketplace-tab:chess-game-pgn")!));
  expect(restored.fen()).toBe(game.fen());
  expect(restored.history()).toEqual(game.history());
  expect(restored.getHeaders().Termination).toBe("Resignation");
});

it("keeps study positions separate from the device and active match saves", () => {
  mount();
  button("Save current game");
  const deviceSave = localStorage.getItem(key);
  const activeDraft = sessionStorage.getItem("max-draft-v1:marketplace-tab:chess-game-pgn");
  click('.chess-journey a[href="#development"]');
  button("Explore on the study board");
  expect(document.querySelector(".chess-game-panel")?.textContent).toContain("Study board");
  expect([...document.querySelectorAll("summary")].some(s => s.textContent === "Save or restore on this device")).toBe(false);
  expect(localStorage.getItem(key)).toBe(deviceSave);
  expect(sessionStorage.getItem("max-draft-v1:marketplace-tab:chess-game-pgn")).toBe(activeDraft);
});
