// Generated from contracts/ecosystem/v1/schema.json by scripts/generate-ecosystem-types.mjs.
// Validate wire data against the schema before using these types.
import type { Json } from "./index.js";

export type EcosystemId = string;

export type EcosystemTimestamp = number;

export type EcosystemVersion = {
  "major": number;
  "minor": number;
  "patch": number;
};

export type EcosystemContractRef = {
  "id": EcosystemId;
  "version": EcosystemVersion;
};

export type EcosystemNodeRef = {
  "projectId": EcosystemId;
  "nodeId": EcosystemId;
};

export type EcosystemComponentRef = {
  "projectId": EcosystemId;
  "componentId": EcosystemId;
};

export type EcosystemNodeKind = "repository" | "application" | "intelligence" | "icv-execution" | "entry-point";

export type EcosystemComponentKind = "ecosystem-component" | "project" | "service" | "application-module" | "icv-provider" | "icvs-provider" | "external-integration";

export type EcosystemLifecycle = "proposed" | "registered" | "deprecated" | "retired";

export type EcosystemNode = {
  "identity": EcosystemNodeRef;
  "kind": EcosystemNodeKind;
  "contract": EcosystemContractRef;
  "environment": EcosystemId;
  "lifecycle": EcosystemLifecycle;
  "evidence"?: Array<EcosystemEvidenceRef>;
};

export type EcosystemDependency = {
  "component": EcosystemComponentRef;
  "required": boolean;
  "version"?: EcosystemVersion;
};

export type EcosystemComponent = {
  "identity": EcosystemComponentRef;
  "kind": EcosystemComponentKind;
  "owner": EcosystemComponentRef;
  "version": EcosystemVersion;
  "dependencies": Array<EcosystemDependency>;
  "lifecycle": EcosystemLifecycle;
  "contracts": Array<EcosystemContractRef>;
};

export type EcosystemAudience = {
  "kind": "node";
  "node": EcosystemNodeRef;
} | {
  "kind": "audience";
  "id": EcosystemId;
};

export type EcosystemScopeRequirement = {
  "scope": EcosystemId;
  "resourceOwner": EcosystemComponentRef;
  "action": EcosystemId;
  "audience": EcosystemAudience;
  "policy"?: EcosystemContractRef;
};

export type EcosystemEvidenceSource = {
  "repository": string;
  "commit": string;
};

export type EcosystemEvidenceRef = {
  "id": EcosystemId;
  "type": "source" | "artifact" | "verification" | "runtime-observation";
  "producer": EcosystemNodeRef;
  "recordedAt": EcosystemTimestamp;
  "component"?: EcosystemComponentRef;
  "source"?: EcosystemEvidenceSource;
  "workPackage"?: EcosystemId;
  "verification"?: {
    "result": "PASS" | "WARNING" | "FAIL";
    "check": EcosystemId;
  };
  "integrity"?: {
    "algorithm": "sha256";
    "digest": string;
  };
};

export type EcosystemCapability = {
  "id": EcosystemId;
  "version": EcosystemVersion;
  "provider": {
    "node": EcosystemNodeRef;
    "component": EcosystemComponentRef;
  };
  "description": string;
  "input": EcosystemContractRef;
  "output": EcosystemContractRef;
  "requiredScopes": Array<EcosystemScopeRequirement>;
  "dependencies": Array<EcosystemDependency>;
  "availability": "declared" | "not-offered" | "unknown";
  "evidence": Array<EcosystemEvidenceRef>;
};

export type EcosystemVersionOffer = {
  "version": EcosystemVersion;
  "deprecation"?: {
    "since": EcosystemTimestamp;
    "sunset"?: EcosystemTimestamp;
    "replacement"?: EcosystemContractRef;
  };
};

export type EcosystemVersionSupport = {
  "contractId": EcosystemId;
  "versions": Array<EcosystemVersionOffer>;
};

export type EcosystemCompatibility = {
  "status": "compatible";
  "contractId": EcosystemId;
  "selected": EcosystemVersionOffer;
} | {
  "status": "unsupported";
  "contractId": EcosystemId;
  "reason": "invalid-offer" | "different-contract" | "no-common-version";
};

export type EcosystemDiscoveryRequest = {
  "limit": number;
  "cursor"?: string;
  "filter"?: {
    "node"?: EcosystemNodeRef;
    "component"?: EcosystemComponentRef;
    "nodeKind"?: EcosystemNodeKind;
    "componentKind"?: EcosystemComponentKind;
    "capabilityId"?: EcosystemId;
    "compatibility"?: EcosystemVersionSupport;
    "environment"?: EcosystemId;
    "nodeLifecycle"?: EcosystemLifecycle;
    "componentLifecycle"?: EcosystemLifecycle;
  };
};

export type EcosystemDiscoveryEntry = {
  "node": EcosystemNode;
  "component": EcosystemComponent;
  "capabilities"?: Array<EcosystemCapability>;
  "supportedContracts"?: Array<EcosystemVersionSupport>;
};

export type EcosystemDiscoveryResponse = {
  "effect": "metadata-only";
  "entries": Array<EcosystemDiscoveryEntry>;
  "observedAt": EcosystemTimestamp;
  "evidence": Array<EcosystemEvidenceRef>;
  "nextCursor"?: string;
  "expiresAt"?: EcosystemTimestamp;
};

export type EcosystemError = {
  "code": EcosystemId;
  "message": string;
  "details"?: Json;
};

export type EcosystemRequest = {
  "messageId": EcosystemId;
  "contract": EcosystemContractRef;
  "sender": EcosystemNodeRef;
  "recipient": EcosystemAudience;
  "correlationId": EcosystemId;
  "issuedAt": EcosystemTimestamp;
  "evidence": Array<EcosystemEvidenceRef>;
  "payload": Json;
  "expiresAt"?: EcosystemTimestamp;
};

export type EcosystemResponse = {
  "messageId": EcosystemId;
  "contract": EcosystemContractRef;
  "sender": EcosystemNodeRef;
  "recipient": EcosystemAudience;
  "correlationId": EcosystemId;
  "issuedAt": EcosystemTimestamp;
  "evidence": Array<EcosystemEvidenceRef>;
  "status": "ok";
  "result": Json;
  "expiresAt"?: EcosystemTimestamp;
} | {
  "messageId": EcosystemId;
  "contract": EcosystemContractRef;
  "sender": EcosystemNodeRef;
  "recipient": EcosystemAudience;
  "correlationId": EcosystemId;
  "issuedAt": EcosystemTimestamp;
  "evidence": Array<EcosystemEvidenceRef>;
  "status": "error";
  "error": EcosystemError;
  "expiresAt"?: EcosystemTimestamp;
};
