import { expect, it } from "vitest";
import { evaluatePromotion } from "../src/governance/learning-gate";
import { DEFAULT_POLICY } from "../src/governance/safety";

// Policy checks only. No candidate generation, record writes or promotion.
it("withdraws eligibility when independent checks or evidence are withdrawn", () => {
  const record = Object.freeze({ confidence: 1, evidenceCount: 2, peerReviewed: true, realityValidated: true });
  expect(evaluatePromotion(record, DEFAULT_POLICY).allowed).toBe(true);
  for (const [changes, reason] of [
    [{ peerReviewed: false }, "peer_review_required"],
    [{ realityValidated: false }, "reality_validation_required"],
    [{ evidenceCount: 1 }, "insufficient_evidence"],
  ] as const) {
    expect(evaluatePromotion({ ...record, ...changes }, DEFAULT_POLICY)).toEqual({ allowed: false, reasons: [reason] });
  }
});
