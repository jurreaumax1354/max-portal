import { SimulationEngine } from "../max-core/simulation/engine.js";

// Fictional supply and demand at synthetic points, never a real survey,
// commercial forecast or inventory reservation. Positions are longitude, latitude.
type Position = readonly [longitude: number, latitude: number];
type Bounds = readonly [west: number, south: number, east: number, north: number];
type Point = { position: Position; supply: number; demand: number };

const area: Bounds = [0, 0, 1, 1];
const observations: readonly Point[] = [
  { position: [0.25, 0.5], supply: 8, demand: 0 },
  { position: [0.75, 0.5], supply: 0, demand: 11 },
  { position: [1, 0.5], supply: 9, demand: 0 },
];

function inArea([lon, lat]: Position, [west, south, east, north]: Bounds) {
  // Half-open edges let adjacent cells be aggregated without double counting.
  return west <= lon && lon < east && south <= lat && lat < north;
}

export function runGeosProof() {
  const points = observations.filter(point => inArea(point.position, area));
  const baseline = {
    supply: points.reduce((total, point) => total + point.supply, 0),
    demand: points.reduce((total, point) => total + point.demand, 0),
  };
  const engine = new SimulationEngine({
    id: "max-geos-fictional-coverage",
    version: "1",
    initial: baseline,
    dependencies: ["max-geos-fictional-points-v1"],
    confidence: 0,
    step: ({ supply, demand }) => ({ supply: supply + 2, demand }),
  });
  const scenario = engine.advance();
  const replay = engine.verifyReplay();
  if (!replay.valid) throw new Error("MAX-GEOS simulation did not replay");
  return {
    basis: "synthetic" as const,
    model: "max-geos-fictional-coverage@1",
    pointsInArea: points.length,
    baselineUnmetUnits: Math.max(0, baseline.demand - baseline.supply),
    scenarioUnmetUnits: Math.max(0, scenario.demand - scenario.supply),
    replayVerified: replay.valid,
  };
}
export type GeosProof = ReturnType<typeof runGeosProof>;
