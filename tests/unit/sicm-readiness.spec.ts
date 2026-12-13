import { describe, expect, it } from "vitest";
import { coherenceIndex, sicmResearchParameters } from "../../services/sports-data/sicm";

describe("SICM research arithmetic", () => {
  it("uses the canonical formula with six supplied dimensions", () => {
    expect(coherenceIndex({ TI: 4, PS: 3, FR: 2, MG: 1, CP: 4, CSP: 2 })).toBe(14);
  });
  it("leaves the index unknown when a dimension is missing or invalid", () => {
    expect(coherenceIndex({ TI: null, PS: 3, FR: 2, MG: 1, CP: 4, CSP: 2 })).toBeNull();
    expect(coherenceIndex({ TI: NaN, PS: 3, FR: 2, MG: 1, CP: 4, CSP: 2 })).toBeNull();
    expect(coherenceIndex({ TI: Number.MAX_VALUE, PS: Number.MAX_VALUE, FR: 2, MG: 1, CP: 4, CSP: 2 })).toBeNull();
    expect(sicmResearchParameters.dynamicWeights).toBeNull();
    expect(sicmResearchParameters.collapseSpikeQuadrants).toBeNull();
  });
});
