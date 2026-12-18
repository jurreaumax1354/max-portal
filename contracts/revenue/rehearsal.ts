// Internal rehearsal data. No transport, persistent schema or authorization is defined here.
export const matrixVersion = "max-revenue-matrix-local-v1";
export type Evidence = { ref: string; observedAt: number };
export type Demand = {
  id: string;
  category: string;
  market: string;
  segment: string;
  requestedUnits: number;
  evidence: Evidence;
};
export type Capability = {
  id: string;
  category: string;
  market: string;
  availableUnits: number;
  release: { operationId: string; digest: string; version: string; terms: string };
  quote: { priceMinor: number; currency: string; expiresAt: number };
  evidence: Evidence;
  rights: Evidence;
  qa: Evidence;
};
export type Channel = {
  id: string;
  market: string;
  capabilityId: string;
  kind: "marketplace" | "partner";
  review: Evidence;
};
export type Matrix = {
  version: typeof matrixVersion;
  demand: Demand[];
  capabilities: Capability[];
  channels: Channel[];
};
