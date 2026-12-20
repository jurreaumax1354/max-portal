import { request, type Item } from "../../api";

export const collections = [
  ["products", "All collections"],
  ["apps", "Apps"],
  ["games", "Games"],
  ["media", "Media"],
  ["sports", "Sports"],
  ["institute", "Learning"],
] as const;

export type Collection = typeof collections[number][0];
export type CommercePath = "/world/commerce" | "/world/showroom";
export const isSlug = (value: unknown): value is string =>
  typeof value === "string" && /^[a-z0-9-]+$/.test(value);

export const catalogSearch = (value: string | null) => (value ?? "").trim().slice(0, 100);

export function readBrowse(params: URLSearchParams) {
  const collection = collections.find(([key]) => key === params.get("collection"))?.[0] ?? "products";
  const offset = Number(params.get("cursor") ?? 0);
  const cursor = Number.isInteger(offset) && offset >= 0 && offset <= 1_000_000 ? offset : 0;
  const selection = params.get("product");
  return { collection, cursor, q: catalogSearch(params.get("q")), slug: isSlug(selection) ? selection : null };
}

export function browseQuery(collection: Collection, cursor: number, slug?: string, q = "") {
  const query = new URLSearchParams();
  if (collection !== "products") query.set("collection", collection);
  if (cursor !== 0) query.set("cursor", String(cursor));
  if (slug) query.set("product", slug);
  if (q) query.set("q", q);
  return query.size ? `?${query}` : "";
}

/** Allow only known world routes and reconstruct query fields. No redirect URL is accepted. */
export function commerceReturn(value: unknown, product: string | undefined): string | null {
  if (typeof value !== "string" || !product) return null;
  const match = /^\/(world\/(?:commerce|showroom))(\?[^#]*)?$/.exec(value);
  if (!match) return null;
  const browse = readBrowse(new URLSearchParams(match[2] ?? ""));
  if (browse.slug !== product) return null;
  return `/${match[1]}${browseQuery(browse.collection, browse.cursor, browse.slug, browse.q)}`;
}

const allowedTypes = new Set(["app", "framework", "game", "media", "sport", "sports", "course"]);

function asItem(value: unknown): Item | null {
  if (!value || typeof value !== "object") return null;
  const item = value as Record<string, unknown>;
  if (typeof item.id !== "string" || !isSlug(item.slug) || typeof item.title !== "string" ||
    typeof item.summary !== "string" || typeof item.creatorName !== "string" || !(isSlug(item.creatorSlug) || (item.creatorSlug === null && typeof item.revision === "number")) ||
    typeof item.type !== "string" || !allowedTypes.has(item.type) ||
    typeof item.priceMinor !== "number" || !Number.isSafeInteger(item.priceMinor) || item.priceMinor < 0 ||
    typeof item.currency !== "string" || !/^[A-Z]{3}$/.test(item.currency) ||
    (item.previewOnly !== undefined && typeof item.previewOnly !== "boolean")) return null;
  return {
    id: item.id, slug: item.slug, title: item.title, summary: item.summary, creatorName: item.creatorName,
    creatorSlug: item.creatorSlug ?? "", revision: typeof item.revision === "number" ? item.revision : undefined, mediaId: isSlug(item.mediaId) ? item.mediaId : undefined, type: item.type, priceMinor: item.priceMinor, currency: item.currency,
    previewOnly: item.previewOnly === true,
  };
}

export async function catalogPage(collection: Collection, cursor: number, q: string, signal: AbortSignal) {
  const response = await request<{ items?: unknown; nextCursor?: unknown }>(
    `/api/${collection}?limit=24&cursor=${cursor}&q=${encodeURIComponent(q)}`, { signal },
  );
  if (!response || !Array.isArray(response.items)) throw new Error("Invalid catalog page");
  const items = response.items.map(asItem).filter((entry): entry is Item => entry !== null);
  const next = response.nextCursor;
  return {
    items,
    nextCursor: typeof next === "number" && Number.isInteger(next) && next > cursor && next <= 1_000_000 ? next : null,
  };
}

export async function catalogItem(slug: string, signal: AbortSignal) {
  if (!isSlug(slug)) throw new Error("Invalid product reference");
  const item = asItem(await request<unknown>(`/api/products/${encodeURIComponent(slug)}`, { signal }));
  if (!item || item.slug !== slug) throw new Error("Product details unavailable");
  return item;
}
