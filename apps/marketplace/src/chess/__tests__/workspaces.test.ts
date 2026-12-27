// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter } from "react-router-dom";
import { Chess } from "chess.js";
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
  expect(document.querySelector('.chess-journey a[aria-current="location"]')?.textContent).toBe("GAME REVIEW");
});

it("reports an unreadable archive entry in History without changing the live game", () => {
  const live = new Chess();
  live.move("d4");
  const draft = JSON.stringify(live.pgn());
  const draftKey = "max-draft-v1:marketplace-tab:chess-game-pgn";
  const archiveKey = "max-draft-v1:marketplace-tab:recent-chess";
  const archive = JSON.stringify(["1. e4 e5 2. Qh9 *", "1. e4 *"]);
  sessionStorage.setItem(draftKey, draft);
  sessionStorage.setItem(archiveKey, archive);
  history.replaceState(null, "", "/#records");
  mount();

  const records = document.querySelector('[aria-label="Saved games"]')!;
  const details = records.querySelector("details")!;
  act(() => details.querySelector("summary")!.click());
  const [unreadable, valid] = details.querySelectorAll("button");
  act(() => unreadable.click());
  const error = records.querySelector('[role="alert"]');
  expect(error?.closest("[hidden]")).toBeNull();
  expect(error?.textContent).toBe("This record could not be opened.");

  act(() => valid.click());
  expect(shown("#play")).toBe(true);
  expect(document.querySelector("#play h3")?.textContent).toBe("Study board");
  expect(records.querySelector('[role="alert"]')).toBeNull();
  expect(sessionStorage.getItem(draftKey)).toBe(draft);
  expect(sessionStorage.getItem(archiveKey)).toBe(archive);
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
  select("position-analysis");
  expect(shown("#stockfish-title")).toBe(true);
  select("play");
  expect(shown("#play")).toBe(true);
  expect(board.querySelector('[aria-label="e4 white p"] svg')).toBeTruthy();
  expect(document.querySelector(".chess-matchup [data-turn=true]")?.textContent).toContain("Black");
});

it("keeps the Globe on the same nine workspaces without exposing Portal sharing", () => {
  mount("/world/chess");
  expect(document.querySelectorAll(".chess-journey a")).toHaveLength(12);
  expect(document.querySelector(".chess-share")).toBeNull();
  click('.chess-journey a[href="#position-analysis"]');
  expect(shown("#arena-research")).toBe(true);
  click('.chess-journey a[href="#play"]');
  expect(shown(".chess-game-panel")).toBe(true);
});

it("applies 2D finishes and coordinates to the same game and 3D fallback", () => {
  mount();
  click(".chess-view-toggle button:last-child");
  click('.chess-2d [aria-label="e2 white p"]');
  click('.chess-2d [aria-label="e4 empty"]');
  const controls = [...document.querySelectorAll("fieldset")].find(node => node.querySelector("legend")?.textContent === "2D board appearance")!;
  const finish = controls.querySelector<HTMLSelectElement>("select")!;
  act(() => { finish.value = "walnut"; finish.dispatchEvent(new Event("change", { bubbles: true })); });
  expect(document.querySelector<HTMLElement>(".chess-2d")?.style.getPropertyValue("--chess-dark")).toBe("#604632");
  act(() => controls.querySelector<HTMLInputElement>('input[type="checkbox"]')!.click());
  expect(document.querySelector(".chess-2d .rank")).toBeNull();
  click(".chess-view-toggle button:first-child");
  expect(document.querySelector<HTMLElement>(".chess-perspective-board")?.style.getPropertyValue("--chess-dark")).toBe("#604632");
  expect(document.querySelector(".chess-perspective-board .rank")).toBeNull();
  expect(document.querySelector('.chess-perspective-board [aria-label="e4 white p"]')).toBeTruthy();
  click(".chess-view-toggle button:last-child");
  const reset = [...document.querySelectorAll("button")].find(node => node.textContent === "Reset 2D appearance")!;
  act(() => reset.click());
  expect(document.querySelector(".chess-2d .rank")).toBeTruthy();
  expect(document.querySelector('.chess-2d [aria-label="e4 white p"]')).toBeTruthy();
});

it("marks a checked king with both a visual class and a textual description", () => {
  const game = new Chess("4r1k1/8/8/8/8/8/8/4K3 w - - 0 1");
  sessionStorage.setItem("max-draft-v1:marketplace-tab:chess-game-pgn", JSON.stringify(game.pgn()));
  mount();
  click(".chess-view-toggle button:last-child");
  const king = document.querySelector('[aria-label="e1 white k"]')!;
  expect(king.classList.contains("king-in-check")).toBe(true);
  expect(king.getAttribute("aria-description")).toContain("King in check");
  click(".chess-view-toggle button:first-child");
  expect(document.querySelector('.chess-perspective-board [aria-label="e1 white k"]')?.getAttribute("aria-description")).toContain("King in check");
});

it("keeps the local match and device save unchanged through replay, analysis and a variation", () => {
  localStorage.clear();
  mount();
  const press = (name: string) => {
    const button = [...document.querySelectorAll("button")].find(node => node.textContent === name);
    if (!button) throw Error(`Missing ${name}`);
    act(() => button.click());
  };
  click(".chess-view-toggle button:last-child");
  for (const [from, to] of [["e2 white p", "e4 empty"], ["e7 black p", "e5 empty"], ["g1 white n", "f3 empty"]]) {
    click(`.chess-2d [aria-label="${from}"]`);
    click(`.chess-2d [aria-label="${to}"]`);
  }
  press("Save current game");
  const deviceSave = localStorage.getItem("max-chess:device-save:v1");
  const draft = sessionStorage.getItem("max-draft-v1:marketplace-tab:chess-game-pgn");
  expect(deviceSave).toContain("Nf3");
  click('.chess-journey a[href="#studio"]');
  press("Previous move");
  click('.chess-journey a[href="#position-analysis"]');
  expect(document.querySelector(".chess-provider .chess-guide")?.textContent).toContain("ply 2");
  click('.chess-journey a[href="#play"]');
  expect(document.querySelector('.chess-2d [aria-label="g1 white n"]')).toBeTruthy();
  press("Practice from this position");
  click('.chess-2d [aria-label="d2 white p"]');
  click('.chess-2d [aria-label="d4 empty"]');
  expect(localStorage.getItem("max-chess:device-save:v1")).toBe(deviceSave);
  expect(sessionStorage.getItem("max-draft-v1:marketplace-tab:chess-game-pgn")).toBe(draft);
  press("Resume original game");
  expect(document.querySelector('.chess-2d [aria-label="f3 white n"]')).toBeTruthy();
  expect(document.querySelector('.chess-2d [aria-label="d2 white p"]')).toBeTruthy();
  localStorage.clear();
});
