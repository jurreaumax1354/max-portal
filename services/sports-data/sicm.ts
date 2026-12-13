/** SICM-001 research arithmetic. Measurements and calibration are not defined here. */
export type SicmDimensions = {
  TI: number | null; PS: number | null; FR: number | null;
  MG: number | null; CP: number | null; CSP: number | null;
};

export function coherenceIndex(values: SicmDimensions): number | null {
  const { TI, PS, FR, MG, CP, CSP } = values;
  if ([TI, PS, FR, MG, CP, CSP].some(value => typeof value !== "number" || !Number.isFinite(value))) return null;
  const result = TI! + PS! + (5 - FR!) + MG! + (5 - CP!) + CSP!;
  return Number.isFinite(result) ? result : null;
}

// Research parameters are undefined until a reviewed measurement specification exists.
export const sicmResearchParameters = Object.freeze({
  version: "sicm-001-research-unapproved",
  dynamicWeights: null, lastFiveMomentum: null, lastThreePressureTrend: null,
  lastGameVolatility: null, seasonArc: null, matchupGeometrySubscores: null,
  collapseSpikeQuadrants: null, sportCalibration: null,
});
