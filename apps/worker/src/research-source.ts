import { boundedJson, hashExtractedText, publicWebUrl, retryAfterSeconds, sanitizeExternalText } from "./bemax/web/search.js";

export interface SearchResult { title: string; url: string; source: string; publishedAt: string; accessedAt: string; pageText: string; contentSha256: string }
export interface ResearchResult {
  summary: string;
  findings: { text: string; citation: string }[];
  citations: { id: string; title: string; source: string; url: string; publishedAt: string; accessedAt: string; contentSha256: string; tier: number }[];
  freshness: { generatedAt: string; sourceAgeDays: number; freshnessDays: number; sourceCount: number; sourceQualityScore: number; confidence: "low" };
  completedBy: "research-icv";
}
export interface ResearchSourceAdapter {
  search(query: string): Promise<SearchResult[]>;
  summarize(results: SearchResult[]): Promise<ResearchResult>;
}
export class ResearchSourceError extends Error {
  constructor(readonly code: string, readonly retriable: boolean, readonly retryAfterSeconds?: number) { super(code); }
}

function domainMatches(host: string, domain: string): boolean { return host === domain || host.endsWith(`.${domain}`); }
function sourceTier(url: string): number {
  const host = new URL(url).hostname.toLowerCase();
  if (host.endsWith(".gov") || host.endsWith(".mil") || ["gov.uk", "iso.org", "w3.org"].some((d) => domainMatches(host, d))) return 1;
  if (["microsoft.com", "cloudflare.com", "apple.com"].some((d) => domainMatches(host, d))) return 2;
  if (["reuters.com", "apnews.com"].some((d) => domainMatches(host, d))) return 3;
  return 4;
}
export function maximumAgeDays(query: string): number | undefined {
  const text = query.toLowerCase();
  if (/\b(historical|history|historian)\b/.test(text)) return undefined;
  if (/\b(regulat\w*|legal|law|laws|statut\w*|legislat\w*)\b/.test(text)) return 30;
  if (/\b(market|stock|share price|trading)\b/.test(text)) return 1;
  if (/\b(documentation|technical|api|software)\b/.test(text)) return 180;
  return undefined;
}

/** Reads a configured service's fetched documents; it never fetches arbitrary URLs itself. */
export class BoundResearchSourceAdapter implements ResearchSourceAdapter {
  constructor(private readonly binding: Fetcher, private readonly query: string) {}
  async search(query: string): Promise<SearchResult[]> {
    if (!query.trim() || query.length > 400) throw new ResearchSourceError("INVALID_RESEARCH_QUERY", false);
    let response: Response;
    try {
      response = await this.binding.fetch("https://research-source.internal/search", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ query: query.trim() }), signal: AbortSignal.timeout(22000),
      });
    } catch { throw new ResearchSourceError("SOURCE_UNAVAILABLE", true); }
    if (!response.ok) {
      const retriable = response.status === 429 || response.status >= 500;
      const delay = retriable ? retryAfterSeconds(response.headers.get("Retry-After")) : undefined;
      // Refuse excessively delayed sources rather than retry earlier than requested.
      if (delay !== undefined && delay > 86400) throw new ResearchSourceError("SOURCE_RETRY_DELAY_UNSUPPORTED", false);
      throw new ResearchSourceError("SOURCE_UNAVAILABLE", retriable, delay);
    }
    let body: unknown;
    try { body = await boundedJson(response, 262144); } catch { throw new ResearchSourceError("INVALID_SOURCE_RESPONSE", false); }
    if (!body || typeof body !== "object" || !Array.isArray((body as { results?: unknown }).results)) throw new ResearchSourceError("INVALID_SOURCE_RESPONSE", false);
    const results: SearchResult[] = [];
    for (const item of (body as { results: unknown[] }).results.slice(0, 20)) {
      if (!item || typeof item !== "object") continue;
      const row = item as Record<string, unknown>;
      const url = publicWebUrl(row.url);
      if (!url || row.pageStatus !== "read" || typeof row.title !== "string" || !row.title.trim() ||
          typeof row.source !== "string" || !row.source.trim() || typeof row.pageText !== "string" || !row.pageText.trim() ||
          typeof row.publishedAt !== "string" || typeof row.accessedAt !== "string") continue;
      const title = sanitizeExternalText(row.title, 200), source = sanitizeExternalText(row.source, 200), page = sanitizeExternalText(row.pageText, 4000);
      if (title.flagged || source.flagged || page.flagged || !title.text || !source.text || !page.text) continue;
      results.push({ title: title.text, url, source: source.text,
        publishedAt: row.publishedAt, accessedAt: row.accessedAt, pageText: page.text, contentSha256: await hashExtractedText(row.pageText.trim()) });
      if (results.length === 5) break;
    }
    if (!results.length) throw new ResearchSourceError("NO_VERIFIABLE_SOURCES", false);
    return results;
  }
  async summarize(results: SearchResult[]): Promise<ResearchResult> {
    if (!results.length) throw new ResearchSourceError("NO_VERIFIABLE_SOURCES", false);
    const now = new Date();
    const maximum = maximumAgeDays(this.query);
    const citations: ResearchResult["citations"] = [];
    const findings: ResearchResult["findings"] = [];
    const ages: number[] = [];
    const scores = [0, 100, 80, 60, 30];
    for (const result of results) {
      const published = Date.parse(result.publishedAt), accessed = Date.parse(result.accessedAt);
      if (!Number.isFinite(published) || !Number.isFinite(accessed) || published > now.getTime() || accessed > now.getTime() || published > accessed)
        throw new ResearchSourceError("INVALID_SOURCE_TIMESTAMP", false);
      const age = (now.getTime() - published) / 86400000;
      if (maximum !== undefined && age > maximum) throw new ResearchSourceError("STALE_SOURCE", false);
      const id = `source-${citations.length + 1}`;
      citations.push({ id, title: result.title, source: result.source, url: result.url, publishedAt: new Date(published).toISOString(), accessedAt: new Date(accessed).toISOString(), contentSha256: result.contentSha256, tier: sourceTier(result.url) });
      // Use the bounded extracted text without generating factual claims.
      findings.push({ text: result.pageText.slice(0, 320), citation: id });
      ages.push(age);
    }
    if (citations.every((citation) => citation.tier === 4)) throw new ResearchSourceError("INSUFFICIENT_SOURCE_QUALITY", false);
    const age = Math.max(...ages);
    return { summary: "Source excerpts collected for review.", findings, citations,
      freshness: { generatedAt: now.toISOString(), sourceAgeDays: age, freshnessDays: age, sourceCount: citations.length,
        sourceQualityScore: Math.round(citations.reduce((total, item) => total + scores[item.tier]!, 0) / citations.length), confidence: "low" },
      completedBy: "research-icv" };
  }
}
