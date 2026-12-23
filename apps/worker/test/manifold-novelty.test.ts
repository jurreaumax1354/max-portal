import { expect, it } from "vitest";
import { NoveltyScorer, PatternDiscovery, PatternValidation } from "../src/manifold";
import { DEFAULT_POLICY } from "../src/governance/safety";

it("scores large histories using the strongest single overlap, independent of ordering", () => {
  const pattern = { insight: "Signal SIGNAL flow transfer", sourceDomains: ["sport"] };
  const history = Array<string>(150000).fill("transfer");
  history.push("signal flow");
  const scorer = new NoveltyScorer();
  expect(scorer.score(pattern, history)).toBe(0.267);
  expect(scorer.score(pattern, history.reverse())).toBe(0.267);
});

it("keeps a repeated cross-domain discovery quarantined pending independent validation", () => {
  const [pattern] = new PatternDiscovery().discoverFromTransfers([{
    sourceDomain: "sports", targetDomain: "games", sourceIcv: "a", targetIcv: "b",
    result: { packetId: "test", success: true, utilityScore: 0.8, latencyMs: 4 },
  }]);
  expect(new NoveltyScorer().score(pattern, [pattern.insight])).toBe(0.04);
  expect(new PatternValidation().validate(pattern, 1, false, false, DEFAULT_POLICY).promoted).toBe(false);
  expect(pattern.quarantined).toBe(true);
});
