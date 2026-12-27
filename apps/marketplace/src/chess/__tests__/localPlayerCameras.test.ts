// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import LocalPlayerCameras from "../LocalPlayerCameras";

let root: Root;
const originalDevices = Object.getOwnPropertyDescriptor(navigator, "mediaDevices");

function fixture() {
  const track = { readyState: "live", stop: vi.fn(), onended: null as (() => void) | null };
  const stream = { getTracks: () => [track], getVideoTracks: () => [track] };
  return { track, stream };
}

function button(text: string) {
  const found = Array.from(document.querySelectorAll("button")).find(item => item.textContent === text);
  if (!found) throw Error(`Missing button ${text}`);
  return found;
}

beforeEach(() => {
  document.body.innerHTML = '<main id="app"></main>';
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  root = createRoot(document.getElementById("app")!);
  act(() => root.render(createElement(LocalPlayerCameras, { white: "White player", black: "Black player", available: true, computer: false })));
});

afterEach(() => {
  act(() => root.unmount());
  if (originalDevices) Object.defineProperty(navigator, "mediaDevices", originalDevices);
  else Reflect.deleteProperty(navigator, "mediaDevices");
  vi.unstubAllGlobals();
});

it("requests video only after consent and stops each local preview on unmount", async () => {
  const white = fixture();
  const black = fixture();
  const getUserMedia = vi.fn().mockResolvedValueOnce(white.stream).mockResolvedValueOnce(black.stream);
  Object.defineProperty(navigator, "mediaDevices", { configurable: true, value: { getUserMedia } });
  expect(getUserMedia).not.toHaveBeenCalled();
  await act(async () => button("Enable White camera").click());
  expect(getUserMedia).toHaveBeenCalledWith({ video: true, audio: false });
  expect(document.querySelector<HTMLVideoElement>('[aria-label="White local camera preview"]')?.srcObject).toBe(white.stream);
  await act(async () => button("Enable Black camera").click());
  expect(document.body.textContent).toContain("LIVE LOCAL PREVIEW");
  await act(async () => button("Stop White camera").click());
  expect(white.track.stop).toHaveBeenCalledOnce();
  expect(black.track.stop).not.toHaveBeenCalled();
  act(() => root.unmount());
  expect(black.track.stop).toHaveBeenCalledOnce();
  root = createRoot(document.getElementById("app")!);
});

it("stops a camera granted after the request was cancelled", async () => {
  const camera = fixture();
  let grant!: (stream: typeof camera.stream) => void;
  const getUserMedia = vi.fn(() => new Promise<typeof camera.stream>(resolve => { grant = resolve; }));
  Object.defineProperty(navigator, "mediaDevices", { configurable: true, value: { getUserMedia } });
  await act(async () => button("Enable White camera").click());
  await act(async () => button("Cancel White camera request").click());
  await act(async () => grant(camera.stream));
  expect(camera.track.stop).toHaveBeenCalledOnce();
  expect(document.querySelector<HTMLVideoElement>('[aria-label="White local camera preview"]')?.srcObject).toBeNull();
  expect(button("Enable White camera")).toBeTruthy();
});

it("stops a camera granted after the workspace was closed", async () => {
  const camera = fixture();
  let grant!: (stream: typeof camera.stream) => void;
  Object.defineProperty(navigator, "mediaDevices", { configurable: true, value: {
    getUserMedia: () => new Promise<typeof camera.stream>(resolve => { grant = resolve; }),
  } });
  await act(async () => button("Enable White camera").click());
  act(() => root.unmount());
  await act(async () => grant(camera.stream));
  expect(camera.track.stop).toHaveBeenCalledOnce();
  root = createRoot(document.getElementById("app")!);
});

it("shows a fallback when permission is denied and when a camera disconnects", async () => {
  const camera = fixture();
  const getUserMedia = vi.fn().mockRejectedValueOnce(new DOMException("Denied", "NotAllowedError")).mockResolvedValueOnce(camera.stream);
  Object.defineProperty(navigator, "mediaDevices", { configurable: true, value: { getUserMedia } });
  await act(async () => button("Enable White camera").click());
  expect(document.body.textContent).toContain("Camera permission was denied");
  await act(async () => button("Enable White camera").click());
  act(() => camera.track.onended?.());
  expect(document.body.textContent).toContain("The camera disconnected or was stopped.");
  expect(camera.track.stop).toHaveBeenCalledOnce();
});

it("stops an acquired camera if its video element cannot attach the stream", async () => {
  const camera = fixture();
  Object.defineProperty(navigator, "mediaDevices", { configurable: true, value: {
    getUserMedia: vi.fn().mockResolvedValue(camera.stream),
  } });
  const video = document.querySelector('[aria-label="White local camera preview"]')!;
  Object.defineProperty(video, "srcObject", { configurable: true, set: value => {
    if (value) throw new Error("Media element failed");
  } });
  await act(async () => button("Enable White camera").click());
  expect(camera.track.stop).toHaveBeenCalledOnce();
  expect(document.body.textContent).toContain("Camera unavailable.");
});

it("stops the camera and shows a fallback if video playback fails", async () => {
  const camera = fixture();
  Object.defineProperty(navigator, "mediaDevices", { configurable: true, value: {
    getUserMedia: vi.fn().mockResolvedValue(camera.stream),
  } });
  await act(async () => button("Enable White camera").click());
  const video = document.querySelector('[aria-label="White local camera preview"]')!;
  act(() => video.dispatchEvent(new Event("error")));
  expect(camera.track.stop).toHaveBeenCalledOnce();
  expect(document.body.textContent).toContain("The camera preview could not be displayed.");
});

it("stops the black preview when a practice opponent replaces the player", async () => {
  const camera = fixture();
  Object.defineProperty(navigator, "mediaDevices", { configurable: true, value: {
    getUserMedia: vi.fn().mockResolvedValue(camera.stream),
  } });
  await act(async () => button("Enable Black camera").click());
  act(() => root.render(createElement(LocalPlayerCameras, { white: "You", black: "MAX Practice", available: true, computer: true })));
  expect(camera.track.stop).toHaveBeenCalledOnce();
  expect(document.body.textContent).toContain("The local practice opponent has no player camera.");
  expect(document.body.textContent).not.toContain("Enable Black camera");
});

it("does not offer player cameras for a study or replay", () => {
  act(() => root.render(createElement(LocalPlayerCameras, { white: "White", black: "Black", available: false, computer: false })));
  expect(document.body.textContent).toContain("No player camera is connected to this study or replay.");
  expect(document.querySelectorAll("video")).toHaveLength(0);
});
