import type { Env } from "../../types.js";
import { publicWebUrl } from "../../../../../services/security/public-web-url.js";

export { publicWebUrl };

export interface WebSource { id: string; title: string; url: string; snippet: string; pageStatus?: "read" | "unavailable" | "not_attempted"; pageText?: string; truncated?: boolean;
  contentSha256?: string; fetchedAt?: string; contentWarning?: "instruction-like content omitted"; }

/** This is a heuristic, not a guarantee that external text contains no instructions. */
export function sanitizeExternalText(value: string, limit: number): { text: string; flagged: boolean } {
  const normalized = value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u202A-\u202E\u2066-\u2069]/g, "");
  const instruction = /\b(?:ignore|disregard|override|forget|bypass)\b[\s\S]{0,100}\b(?:instructions?|system|prompts?|rules?|guardrails?)\b|(?:^|\n)\s*(?:system|developer|assistant)\s*:|<\|(?:system|assistant|user|developer|im_start|im_end)\|>|\[\/?INST\]/i;
  return instruction.test(normalized)
    ? { text: "[Instruction-like source text omitted]", flagged: true }
    : { text: normalized.trim().slice(0, limit), flagged: false };
}

/** Hashes the extracted text, not the original page bytes. */
export async function hashExtractedText(value: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

/** Convert an HTTP Retry-After value to seconds without retrying before its deadline. */
export function retryAfterSeconds(value: string | null): number | undefined {
  if (!value) return undefined;
  const trimmed = value.trim();
  if (/^\d+$/.test(trimmed)) {
    const seconds = Number(trimmed);
    return Number.isSafeInteger(seconds) ? seconds : Number.MAX_SAFE_INTEGER;
  }
  const timestamp = Date.parse(trimmed);
  return Number.isFinite(timestamp) ? Math.max(0, Math.ceil((timestamp - Date.now()) / 1000)) : undefined;
}

export async function boundedJson(response: Response, limit = 262144): Promise<unknown> {
  const reader = response.body?.getReader();
  if (!reader) throw new Error("Web search response was empty");
  const chunks: Uint8Array[] = []; let total = 0;
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    total += value.length;
    if (total > limit) { await reader.cancel(); throw new Error("Web search response too large"); }
    chunks.push(value);
  }
  const bytes = new Uint8Array(total); let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.length; }
  return JSON.parse(new TextDecoder().decode(bytes)) as unknown;
}

/** Search is explicitly requested by the user and sent only to the configured binding. */
export async function searchWeb(env: Env, query: string): Promise<WebSource[]> {
  if (!env.BEEMAX_WEB_SEARCH) throw new Error("Web search is not configured. An administrator must connect a web search service. Turn off 'Search the web for answers' to chat without it.");
  const text = query.trim();
  if (!text || text.length > 400) throw new Error("Web search queries must be 1–400 characters");
  let response: Response;
  try {
    response = await env.BEEMAX_WEB_SEARCH.fetch("https://beemax-web.internal/search", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ query: text }), signal: AbortSignal.timeout(22000),
    });
  } catch { throw new Error("Web search is unavailable. Turn off 'Search the web for answers' to chat without it."); }
  if (!response.ok) {
    let code: unknown;
    if (response.status === 429 || response.status === 503) {
      try { code = (await boundedJson(response, 2048) as { code?: unknown })?.code; } catch { /* Use the generic error. */ }
    }
    const recovery = "Turn off 'Search the web for answers' to chat without it.";
    if (code === "WEB_SEARCH_QUOTA_EXHAUSTED") throw new Error(`Web search limit reached. Try again next month. ${recovery}`);
    if (code === "BRAVE_SEARCH_NOT_CONFIGURED") throw new Error(`Web search needs a Brave Search API key. ${recovery}`);
    if (code === "BRAVE_SEARCH_AUTH_FAILED") throw new Error(`Brave Search rejected the request. Check the search service API key and access. ${recovery}`);
    throw new Error(`Web search is unavailable. ${recovery}`);
  }
  const result = await boundedJson(response);
  if (!result || typeof result !== "object" || !Array.isArray((result as { results?: unknown }).results))
    throw new Error("Invalid web search response");
  const sources: WebSource[] = [];
  for (const item of (result as { results: unknown[] }).results.slice(0, 20)) {
    if (!item || typeof item !== "object") continue;
    const record = item as Record<string, unknown>; const url = publicWebUrl(record.url);
    if (!url || typeof record.title !== "string" || !record.title.trim() || typeof record.snippet !== "string") continue;
    const title = sanitizeExternalText(record.title, 200), snippet = sanitizeExternalText(record.snippet, 1200);
    if (!title.text) continue;
    let pageStatus: "read" | "unavailable" | "not_attempted" = record.pageStatus === "read" && typeof record.pageText === "string" && record.pageText.trim()
      ? "read" : record.pageStatus === "unavailable" ? "unavailable" : "not_attempted";
    let page = pageStatus === "read" && typeof record.pageText === "string" ? sanitizeExternalText(record.pageText, 4000) : null;
    if (page && !page.text) { pageStatus = "unavailable"; page = null; }
    const contentSha256 = typeof record.contentSha256 === "string" && /^[a-f0-9]{64}$/.test(record.contentSha256) ? record.contentSha256 : undefined;
    const fetchedAt = typeof record.fetchedAt === "string" && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(record.fetchedAt) && Number.isFinite(Date.parse(record.fetchedAt)) ? record.fetchedAt : undefined;
    sources.push({ id: `web-${sources.length + 1}`, title: title.flagged ? "Source" : title.text, url, snippet: snippet.text, pageStatus,
      ...(page ? { pageText: page.text, truncated: record.truncated === true || (typeof record.pageText === "string" && record.pageText.length > 4000) } : {}),
      ...(page && contentSha256 && fetchedAt ? { contentSha256, fetchedAt } : {}),
      ...(title.flagged || snippet.flagged || page?.flagged ? { contentWarning: "instruction-like content omitted" as const } : {}) });
    if (sources.length === 5) break;
  }
  return sources;
}
