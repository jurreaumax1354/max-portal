// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter } from "react-router-dom";
import axe from "axe-core";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import MaxChess from "../MaxChess";
import { readStudy, replayAt } from "../study";
import { position, decodePosition } from "../spatialContract";
import { buildEvents } from "../events";

// Exercise the real accessible fallback in a DOM with no GPU. Never report a native pass.
vi.mock("three", async (importOriginal) => ({
  ...(await importOriginal<typeof import("three")>()),
  WebGLRenderer: class {
    constructor() {
      throw Error("No GPU in DOM fixture");
    }
  },
}));
let root: Root;
function mount() {
  root = createRoot(document.getElementById("app")!);
  act(() =>
    root.render(createElement(MemoryRouter, {}, createElement(MaxChess))),
  );
}
beforeEach(() => {
  sessionStorage.clear();
  document.body.innerHTML = '<main id="app"></main>';
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("matchMedia", () => ({ matches: true }));
  vi.stubGlobal("confirm", () => true);
  Element.prototype.scrollIntoView = vi.fn();
  mount();
});
afterEach(() => {
  act(() => root.unmount());
  vi.unstubAllGlobals();
});
function find<T extends HTMLElement = HTMLElement>(selector: string) {
  const value = document.querySelector<T>(selector);
  if (!value) throw Error(`Missing ${selector}`);
  return value;
}
async function click(text: string) {
  const button = Array.from(document.querySelectorAll("button")).find((b) =>
    b.textContent?.trim().startsWith(text),
  );
  if (!button || button.disabled) throw Error(`No enabled ${text} button`);
  await act(async () => button.click());
}
function input(selector: string, value: string) {
  const field = find<HTMLTextAreaElement | HTMLSelectElement>(selector);
  act(() => {
    Object.getOwnPropertyDescriptor(
      Object.getPrototypeOf(field),
      "value",
    )!.set!.call(field, value);
    field.dispatchEvent(
      new Event(field instanceof HTMLSelectElement ? "change" : "input", {
        bubbles: true,
      }),
    );
  });
}
const liveKey = "max-draft-v1:marketplace-tab:chess-game-pgn";

it("keeps the live game through import, Render seeking, career inspection, review, and return", async () => {
  await click("2D");
  act(() => find('.chess-2d [aria-label="d2 white p"]').click());
  act(() => find('.chess-2d [aria-label="d4 empty"]').click());
  const live = sessionStorage.getItem(liveKey);
  expect(live).toContain("d4");
  act(() => find(".study-import summary").click());
  input(".study-import textarea", "1. e4 d5 2. exd5 Nf6 *");
  await click("Open study");
  expect(find(".render-caption").textContent).toContain("ply 4");
  act(() => find('[aria-label^="Show ply 3,"]').click());
  expect(find('.chess-2d [aria-label="d5 white p"]')).toBeTruthy();
  await click("Explore Piece Careers");
  expect(find(".battle-timeline").textContent).toContain(
    "Temporal Intelligence",
  );
  await click("Use current Arena game");
  expect(find<HTMLTextAreaElement>("#validation-pgn").value).toContain("exd5");
  input("#validation-side", "w");
  await click("Add to review");
  await click("Explore development");
  expect(find("#development").textContent).toContain("Insufficient");
  await click("Resume original game");
  expect(find('.chess-2d [aria-label="d4 white p"]')).toBeTruthy();
  await click("Study Game 1");
  expect(find(".render-caption").textContent).toContain("ply 4");
  expect(sessionStorage.getItem(liveKey)).toBe(live);
});

it("preserves a review across remount and handles save, stale revision, load and deletion", async () => {
  const calls: string[] = [];
  let saved: unknown;
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    const status = url.endsWith("/save") && saved ? 409 : 200;
    if (url.endsWith("/save") && status === 200)
      saved = JSON.parse(String(init.body)).payload;
    if (url.endsWith("/delete")) {
      expect(JSON.parse(String(init.body)).revision).toBe("test-revision");
      saved = null;
    }
    calls.push(`${init.method ?? "GET"} ${url} ${status}`);
    return Response.json(
      status === 409
        ? { error: "Load it before saving." }
        : { revision: "test-revision", payload: saved },
      { status },
    );
  });
  input("#validation-pgn", "1. e4 e5 *");
  input("#validation-side", "b");
  await click("Add to review");
  await click("Save review to account");
  expect(find(".validation-workspace").textContent).toContain(
    "Review saved to your account.",
  );
  act(() => root.unmount());
  mount();
  await click("Save review to account");
  expect(find(".validation-workspace").textContent).toContain(
    "Load it before saving.",
  );
  await click("Load account review");
  await click("Delete account review");
  expect(calls).toEqual([
    "POST /api/chess/review/save 200",
    "POST /api/chess/review/save 409",
    "GET /api/chess/review 200",
    "POST /api/chess/review/delete 200",
  ]);
  expect(saved).toBeNull();
  expect(find(".validation-workspace").textContent).toContain("1 / 10 GAMES");
});

it("keeps the imported game and private HUD frame aligned without exporting player names", () => {
  const game = readStudy('[White "Private Name"]\n\n1. e4 d5 2. exd5 *', "PGN");
  const moves = game.history({ verbose: true });
  const events = buildEvents(moves, "sample");
  const replay = replayAt(moves, 2);
  const wire = { ...position(replay, null, true), sequence: 1 };
  const decoded = decodePosition(wire, 0)!;
  expect(decoded.game.fen()).toBe(events[1].after);
  expect(JSON.stringify([events, wire])).not.toContain("Private Name");
  expect(game.fen()).toBe(events[2].after);
  expect(() => readStudy("1. e5 *", "PGN")).toThrow();
});

it("labels controls and exposes valid accessible relationships in the interactive replay", async () => {
  await click("Tiger vs Monkey");
  await click("Next move");
  await click("Explore Piece Careers");
  const result = await axe.run(find(".max-chess"), {
    runOnly: {
      type: "rule",
      values: [
        "button-name",
        "select-name",
        "label",
        "link-name",
        "aria-valid-attr-value",
        "aria-allowed-attr",
        "aria-required-attr",
        "duplicate-id-aria",
        "svg-img-alt",
      ],
    },
  });
  expect(
    result.violations.map((v) => [v.id, v.nodes.map((n) => n.target)]),
  ).toEqual([]);
}, 15000);

it("discards the stale account revision when another device has deleted the remote copy", async () => {
  const revisions: unknown[] = [];
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    if (url.endsWith("/save")) {
      revisions.push(JSON.parse(String(init.body)).revision);
      return Response.json({ revision: "saved" });
    }
    return Response.json({ revision: null, payload: null });
  });
  input("#validation-pgn", "1. e4 e5 *");
  input("#validation-side", "w");
  await click("Add to review");
  await click("Save review to account");
  await click("Load account review");
  expect(find(".validation-workspace").textContent).toContain(
    "No review is saved",
  );
  await click("Save review to account");
  expect(revisions).toEqual([null, null]);
});
