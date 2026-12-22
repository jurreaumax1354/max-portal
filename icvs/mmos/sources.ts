import type { Registry } from "./acquisition.js";

export const boundaries = ["MII_ISSUER_DIRECTORY", "MII_EVIDENCE", "MII_FACTORY_RECORDS"] as const;
export type Boundary = typeof boundaries[number];
export type AcquisitionState = "SOURCE_NOT_IDENTIFIED" | "AWAITING_CUSTODIAN" | "AWAITING_AUTHORIZED_CONNECTION" |
  "AWAITING_PERMISSION" | "AWAITING_RESPONSE" | "AWAITING_EVIDENCE" | "UNDER_VERIFICATION" |
  "INDEPENDENT_REVIEW_REQUIRED" | "VERIFIED" | "REJECTED" | "EXPIRED" | "REVOKED" |
  "FOUNDER_DECISION_REQUIRED" | "BLOCKED_BY_PREREQUISITE";
export type SourceRecord = {
  boundary: Boundary; scope: string; source: string; owner: string; custodian: string;
  origin: string; environment: string; offering: string; version: string; artifact: string;
  method: "service-binding-ed25519-v1"; publicKey: string; permissions: string[];
  from: number; until: number; registration: string; verification: string; approval: string;
  synthetic: boolean; suspended: boolean; revoked: boolean;
};
export const bindingStages = ["identitySubmitted", "identityVerified", "mandateValidated", "connectionAuthorized",
  "bindingSupplied", "endpointVerified", "scopeTested", "activated", "monitoring"] as const;
export type BindingStage = typeof bindingStages[number];
export type SourceReceipt = {
  stages: Record<BindingStage, "pending" | "passed" | "blocked" | "rehearsal">;
  boundary: Boundary; scope: string; identified: boolean; verified: boolean; authorized: boolean;
  mode: "unavailable" | "synthetic" | "live"; attempted: boolean; connected: boolean;
  status: "AWAITING_AUTHORIZED_SOURCE" | "UNVERIFIED" | "EXPIRED" | "SUSPENDED" | "REVOKED" |
    "AWAITING_PERMISSION" | "CONNECTION_FAILED" | "CONNECTED" | "SYNTHETIC_REHEARSAL" | "CONFLICT";
  next: string; source?: string; owner?: string; custodian?: string; registration?: string;
  verification?: string; approval?: string; from?: number; until?: number; method?: string;
  permissions?: string[]; verifier?: string; approver?: string; fingerprint?: string;
  acquisitions: { item: string; digest?: string; revision?: string; result: string; basis?: string[] }[];
};
export type SourceHistory = { at: number; sources: SourceReceipt[] };

export function describeAcquisition(packet: Registry[number]) {
  const accepted = (id: string) => packet.rows.find(row => row.id === id)?.status === "accepted";
  for (const row of packet.rows) {
    const evidence = row.id.endsWith(":evidence");
    const boundary = evidence ? "MII_EVIDENCE" : row.id === "factory" ? "MII_FACTORY_RECORDS" : "MII_ISSUER_DIRECTORY";
    const candidates = packet.sources?.filter(item => item.boundary === boundary);
    const source = evidence && row.gate ? candidates?.find(c => c.permissions?.includes(row.gate!)) ??
      (candidates?.length === 1 ? candidates[0] : undefined) : candidates?.[0];
    const decision = packet.history.find(h => h.id === row.previous)?.decision;
    const gate = packet.gates.find(g => g.gate === row.gate);
    row.boundary = boundary;
    row.received = !!decision;
    row.responsible = decision?.issuer ?? row.issuers?.join(", ") ?? (evidence ? source?.custodian : undefined);
    row.method = evidence ? "Scoped custodian projection" : row.id === "factory" ?
      "Signed decision and independent Factory comparison" : "Signed scoped response";
    const state = (): AcquisitionState => {
      if (row.status === "rejected") return "REJECTED";
      if (row.status === "revoked" || row.resolution === "revoked") return "REVOKED";
      if (row.status === "expired" || row.resolution === "expired") return "EXPIRED";
      if (row.blockers.length) return "BLOCKED_BY_PREREQUISITE";
      if (row.status === "accepted") {
        if (source?.status === "REVOKED") return "REVOKED";
        if (source?.status === "EXPIRED") return "EXPIRED";
        if (source?.acquisitions.some(a => a.item === row.gate && a.result === "REJECTED")) return "REJECTED";
        if (evidence && !gate?.evidence) return "AWAITING_EVIDENCE";
        if (row.id === "factory" && !packet.factoryMatched) return "UNDER_VERIFICATION";
        if (row.id.endsWith(":review") && gate?.verification !== "verified") return "UNDER_VERIFICATION";
        return "VERIFIED";
      }
      if (row.issuerRole === "founder") return "FOUNDER_DECISION_REQUIRED";
      if (row.status === "synthetic") return "AWAITING_PERMISSION";
      if (row.status === "unverified" && source?.connected) return "UNDER_VERIFICATION";
      if (!source?.identified) return "SOURCE_NOT_IDENTIFIED";
      if (source.status === "REVOKED") return "REVOKED";
      if (source.status === "EXPIRED") return "EXPIRED";
      if (!source.verified) return "UNDER_VERIFICATION";
      if (!source.authorized || source.mode === "synthetic") return "AWAITING_PERMISSION";
      if (!source.connected) return "AWAITING_AUTHORIZED_CONNECTION";
      if (source.permissions && !source.permissions.includes(evidence ? row.gate! : row.id)) return "AWAITING_PERMISSION";
      if (row.id.endsWith(":custody") && !row.issuers?.length) return "AWAITING_CUSTODIAN";
      if (row.id.endsWith(":access") && !row.issuers?.length) return "AWAITING_PERMISSION";
      if (evidence) return "AWAITING_EVIDENCE";
      if (row.issuerRole === "reviewer" || row.issuerRole === "delegator") return "INDEPENDENT_REVIEW_REQUIRED";
      return row.issuers?.length ? "AWAITING_RESPONSE" : "AWAITING_PERMISSION";
    };
    row.acquisitionState = state();
    if (!row.blockers.length && source && !source.connected && row.status === "pending" && row.issuerRole !== "founder")
      row.next = source.next + " " + row.purpose;
    if (row.acquisitionState === "UNDER_VERIFICATION" && row.status === "accepted")
      row.next = gate?.reason ?? "Obtain an authorised independent Factory comparison.";
    if (evidence && accepted(row.id) && !gate?.evidence) row.next = gate?.reason;
    if (source && !row.blockers.length && (source.status === "REVOKED" || source.status === "EXPIRED" ||
      source.status === "SUSPENDED" || source.status === "CONFLICT")) row.next = source.next;
    if (row.acquisitionState === "AWAITING_PERMISSION" && source?.connected)
      row.next = "Obtain the scoped " + boundary + " permission and current issuer mandate for " + row.id + ".";
  }
}
