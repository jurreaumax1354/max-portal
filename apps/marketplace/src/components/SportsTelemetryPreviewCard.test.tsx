// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { SportsTelemetryPreviewCard } from "./SportsTelemetryPreviewCard";

let host: HTMLDivElement;
let root: Root;

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
});

it("does not infer live status or leagues from a staging source-only handshake", async () => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({ source: "local-sports" })));
  await act(async () => root.render(<SportsTelemetryPreviewCard />));
  expect(host.textContent).toContain("Unverified");
  expect(host.textContent).toContain("Not provided");
  expect(host.textContent).not.toMatch(/\bonline\b|MLB|NHL|live telemetry/i);
});

it("labels upstream health as reported and does not invent empty partition names", async () => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({
    systemHealth: "degraded", catalog: { teams: 2 }, v2Telemetry: { leaderboard: [] },
  })));
  await act(async () => root.render(<SportsTelemetryPreviewCard />));
  expect(host.textContent).toContain("Reported degraded");
  expect(host.textContent).toContain("Not provided");
  expect(host.textContent).not.toMatch(/MLB|NHL/);
});

it("reports a failed request as unavailable without asserting the service is offline", async () => {
  vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("network")));
  await act(async () => root.render(<SportsTelemetryPreviewCard />));
  expect(host.textContent).toContain("Telemetry unavailable");
  expect(host.textContent).not.toMatch(/\boffline\b/i);
});
