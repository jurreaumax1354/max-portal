import { expect, it } from "vitest";
import { previewMode } from "../../components/max-sim/modes";
import { virtualQuestion } from "../../pages/virtual/capabilities";

it.each(["Admin", "Operator", "Read Only", "icv", "anonymous"])(
  "denies %s",
  (role) => {
    expect(() => previewMode(role, "control")).toThrow("Governor");
    expect(
      virtualQuestion("show me max-sim modes", role)?.path,
    ).toBeUndefined();
  },
);
it("discovers assumptions without dispatch", () => {
  const answer = virtualQuestion("BEEMAX, compare MAX-SIM modes?", "Governor");
  expect(answer?.message).toContain("40% vs B 60%");
  expect(answer?.message).toContain("Nothing ran");
  expect(answer?.path).toBe("/portal/domains/max-virtual/max-flow");
});
it("compares matched draws, rejects unregistered models", () => {
  const control = previewMode("Governor", "control");
  const contrast = previewMode("Governor", "contrast");
  expect(control.successesA).toBe(control.successesB);
  expect(contrast.successesA).toBeLessThan(control.successesA);
  expect(contrast.successesB).toBeGreaterThan(control.successesB);
  expect(contrast.replayVerified).toBe(true);
  expect(() => previewMode("Governor", "identity")).toThrow("Unknown");
});
