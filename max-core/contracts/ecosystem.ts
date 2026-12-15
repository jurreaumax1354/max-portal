import type {
  EcosystemCapability,
  EcosystemCompatibility,
  EcosystemDiscoveryResponse,
  EcosystemVersion,
  EcosystemVersionOffer,
  EcosystemVersionSupport,
} from "./ecosystem.generated.js";

export type * from "./ecosystem.generated.js";

export const MAX_ECOSYSTEM_CONTRACT = {
  id: "urn:max:ecosystem",
  version: { major: 1, minor: 0, patch: 0 },
} as const;

const versionKey = ({ major, minor, patch }: EcosystemVersion): string =>
  `${major}.${minor}.${patch}`;

function indexOffers({ versions }: EcosystemVersionSupport): Map<string, EcosystemVersionOffer> | undefined {
  const index = new Map<string, EcosystemVersionOffer>();
  for (const offer of versions) {
    const key = versionKey(offer.version);
    if (index.has(key)) return undefined;
    index.set(key, offer);
  }
  return index;
}

/** Compare schema-validated offers. Compatibility requires an explicitly shared version. */
export function negotiateEcosystemVersion(
  requested: EcosystemVersionSupport,
  supported: EcosystemVersionSupport,
): EcosystemCompatibility {
  const { contractId } = requested;
  if (contractId !== supported.contractId) {
    return { status: "unsupported", contractId, reason: "different-contract" };
  }
  const consumer = indexOffers(requested);
  const provider = indexOffers(supported);
  if (!consumer || !provider) {
    return { status: "unsupported", contractId, reason: "invalid-offer" };
  }
  const offers = [...provider].filter(([key]) => consumer.has(key)).map(([, offer]) => offer);
  offers.sort(({ version: a }, { version: b }) =>
    b.major - a.major || b.minor - a.minor || b.patch - a.patch);
  const selected = offers[0];
  return selected
    ? { status: "compatible", contractId, selected }
    : { status: "unsupported", contractId, reason: "no-common-version" };
}

/** Find a declaration on one validated page. Missing or ambiguous matches return undefined. */
export function findDiscoveredCapability(
  page: EcosystemDiscoveryResponse,
  target: Pick<EcosystemCapability, "id" | "version" | "provider">,
): EcosystemCapability | undefined {
  let match: EcosystemCapability | undefined;
  for (const { node, component, capabilities } of page.entries) {
    const { node: n, component: c } = target.provider;
    if (node.identity.projectId !== n.projectId || node.identity.nodeId !== n.nodeId ||
        component.identity.projectId !== c.projectId || component.identity.componentId !== c.componentId) continue;
    for (const capability of capabilities ?? []) {
      const { node: cn, component: cc } = capability.provider;
      if (capability.id !== target.id || versionKey(capability.version) !== versionKey(target.version) ||
          cn.projectId !== n.projectId || cn.nodeId !== n.nodeId ||
          cc.projectId !== c.projectId || cc.componentId !== c.componentId) continue;
      if (match) return undefined;
      match = capability;
    }
  }
  return match;
}
