type Presentation = {
  collection?: string;
  provenance?: string;
  image?: { src: `/showroom-assets/${string}`; alt: string };
  model?: `/showroom-assets/${string}.glb`;
};

/**
 * Reviewed, bundled derivatives keyed by release ID. The public catalog does not
 * project media URLs. A signed download or raw catalog field is not a preview.
 * Each model must be a self-contained GLB with no external resource URIs.
 */
const presentations: ReadonlyMap<string, Presentation> = new Map();
export function presentationFor(releaseId: string) { return presentations.get(releaseId); }
