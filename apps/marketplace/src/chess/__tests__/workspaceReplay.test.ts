// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { Chess } from "chess.js";
import { expect, it, vi } from "vitest";
import BattleStudio from "../BattleStudio";

it("pauses playback and cancels its timer when the workspace is hidden", () => {
  vi.useFakeTimers();
  const host = document.createElement("main");
  document.body.append(host);
  const root = createRoot(host);
  const game = new Chess();
  game.move("e4");
  game.move("e5");
  const moves = game.history({ verbose: true });
  const onSeek = vi.fn();
  const props = { fen: moves[0].before, moves, ply: 0, replay: true, onSeek };
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  try {
    act(() => root.render(createElement(BattleStudio, { ...props, active: true })));
    const play = Array.from(host.querySelectorAll("button")).find(button => button.textContent === "Play sequence");
    expect(play).toBeTruthy();
    act(() => play!.click());
    expect(host.textContent).toContain("Pause sequence");
    act(() => root.render(createElement(BattleStudio, { ...props, active: false })));
    act(() => vi.advanceTimersByTime(5000));
    expect(onSeek).not.toHaveBeenCalled();
    expect(host.textContent).toContain("Play sequence");
  } finally {
    act(() => root.unmount());
    host.remove();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  }
});
