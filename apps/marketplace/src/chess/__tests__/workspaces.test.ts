// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import MaxChess from "../MaxChess";

vi.mock("three", async (importOriginal) => ({
  ...(await importOriginal<typeof import("three")>()),
  WebGLRenderer: class { constructor() { throw Error("No GPU in DOM fixture"); } },
}));

let root: Root;
const originalDevices = Object.getOwnPropertyDescriptor(navigator, "mediaDevices");
function mount(path = "/max-chess") {
  root = createRoot(document.getElementById("app")!);
  act(() => root.render(createElement(MemoryRouter, { initialEntries: [path] }, createElement(MaxChess))));
}
function click(selector: string) {
  const element = document.querySelector<HTMLElement>(selector);
  if (!element) throw Error(`Missing ${selector}`);
  act(() => element.click());
}
function shown(selector: string) {
  const element = document.querySelector<HTMLElement>(selector);
  if (!element) throw Error(`Missing ${selector}`);
  return !element.closest("[hidden]");
}

beforeEach(() => {
  sessionStorage.clear();
  history.replaceState(null, "", "/");
  document.body.innerHTML = '<main id="app"></main>';
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("matchMedia", () => ({ matches: true }));
  vi.stubGlobal("confirm", () => true);
  Element.prototype.scrollIntoView = vi.fn();
});
afterEach(() => {
  act(() => root.unmount());
  if (originalDevices) Object.defineProperty(navigator, "mediaDevices", originalDevices);
  else Reflect.deleteProperty(navigator, "mediaDevices");
  vi.unstubAllGlobals();
  history.replaceState(null, "", "/");
});

it("switches focused workspaces without losing the current game", () => {
  mount();
  click('.chess-view-toggle button:last-child');
  click('.chess-2d [aria-label="d2 white p"]');
  click('.chess-2d [aria-label="d4 empty"]');
  click('.chess-journey a[href="#studio"]');
  expect(shown("#studio")).toBe(true);
  expect(shown("#play")).toBe(false);
  expect(shown("#tournament")).toBe(false);
  expect(document.querySelector('.chess-journey a[aria-current="location"]')?.textContent).toBe("MATCH REPLAY");
  click('.chess-journey a[href="#play"]');
  expect(shown("#play")).toBe(true);
  expect(document.querySelector('.chess-2d [aria-label="d4 white p"]')).toBeTruthy();
});

it("opens existing academy and review deep links in their workspaces", () => {
  history.replaceState(null, "", "/#academy");
  mount();
  expect(shown("#academy")).toBe(true);
  expect(shown("#play")).toBe(false);
  expect(document.querySelector('.chess-journey a[aria-current="location"]')?.textContent).toBe("MY GM JOURNEY");
  act(() => {
    history.replaceState(null, "", "/#import-review");
    window.dispatchEvent(new HashChangeEvent("hashchange"));
  });
  expect(shown("#import-review")).toBe(true);
  expect(shown("#academy")).toBe(false);
  expect(document.querySelector('.chess-journey a[aria-current="location"]')?.textContent).toBe("ANALYSIS LAB");
});

it("returns to the board when an academy position is opened as a study", () => {
  history.replaceState(null, "", "/#academy");
  mount();
  const button = Array.from(document.querySelectorAll("button")).find(item => item.textContent === "Explore on the study board");
  expect(button).toBeTruthy();
  act(() => button!.click());
  expect(shown("#play")).toBe(true);
  expect(document.querySelector(".chess-game-panel")?.textContent).toContain("Study board");
});

it("stops an active local camera when leaving Live Arena", async () => {
  const track = { readyState: "live", stop: vi.fn(), onended: null };
  const stream = { getTracks: () => [track], getVideoTracks: () => [track] };
  Object.defineProperty(navigator, "mediaDevices", { configurable: true, value: {
    getUserMedia: vi.fn().mockResolvedValue(stream),
  } });
  mount();
  click('.chess-journey a[href="#live-arena"]');
  const button = Array.from(document.querySelectorAll("button")).find(item => item.textContent === "Enable White camera");
  expect(button).toBeTruthy();
  await act(async () => button!.click());
  click('.chess-journey a[href="#studio"]');
  expect(track.stop).toHaveBeenCalledOnce();
});

it("keeps coordinates, legal destinations and game state aligned through the compact picker", () => {
  mount();
  click(".chess-view-toggle button:last-child");
  const board = document.querySelector(".chess-2d")!;
  expect(board.querySelectorAll("svg")).toHaveLength(32);
  expect(board.querySelector(".rank")?.textContent).toBe("8");
  expect(board.querySelector(".file")?.textContent).toBe("a");
  click('.chess-2d [aria-label="e2 white p"]');
  expect(board.querySelector('[aria-label="e4 empty"]')?.classList.contains("destination")).toBe(true);
  click('.chess-2d [aria-label="e4 empty"]');
  click(".chess-board-bottom button");
  expect(board.querySelector(".rank")?.textContent).toBe("1");
  expect(board.querySelector(".file")?.textContent).toBe("h");
  const picker = document.querySelector<HTMLSelectElement>(".chess-switcher select")!;
  const select = (id: string) => act(() => {
    picker.value = id;
    picker.dispatchEvent(new Event("change", { bubbles: true }));
  });
  select("validation");
  expect(shown("#stockfish-title")).toBe(true);
  select("play");
  expect(shown("#play")).toBe(true);
  expect(board.querySelector('[aria-label="e4 white p"] svg')).toBeTruthy();
  expect(document.querySelector(".chess-matchup [data-turn=true]")?.textContent).toContain("Black");
});

it("keeps the Globe on the same nine workspaces without exposing Portal sharing", () => {
  mount("/world/chess");
  expect(document.querySelectorAll(".chess-journey a")).toHaveLength(9);
  expect(document.querySelector(".chess-share")).toBeNull();
  click('.chess-journey a[href="#validation"]');
  expect(shown("#arena-research")).toBe(true);
  click('.chess-journey a[href="#play"]');
  expect(shown(".chess-game-panel")).toBe(true);
});
