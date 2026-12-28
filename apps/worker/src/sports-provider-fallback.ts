/** Read-only development fallback: no source reconciliation, persistence or scheduling. */
import { FeedError } from "./scheduled.js";

export type ReadCandidate<T> = { provider: string; scope: string; read: () => Promise<T> };
export class ProvidersUnavailable extends Error {
  constructor(readonly failedProviders: string[]) { super("Provider reads temporarily unavailable"); }
}

/** Only transport/rate-limit/server failures fall back; data and authorization failures stop. */
export async function readWithFallback<T>(scope: string, candidates: ReadCandidate<T>[]): Promise<{ provider: string; value: T; failedProviders: string[] }> {
  if (!scope || scope.length > 128 || candidates.length < 1 || candidates.length > 4 || new Set(candidates.map(candidate => candidate.provider)).size !== candidates.length || candidates.some(candidate => !/^[A-Za-z0-9._-]{1,80}$/.test(candidate.provider) || candidate.scope !== scope)) throw new Error("Invalid provider candidates");
  const failedProviders: string[] = [];
  for (const candidate of candidates) {
    try { return { provider: candidate.provider, value: await candidate.read(), failedProviders }; }
    catch (error) {
      if (!(error instanceof FeedError) || error.category !== "temporary") throw error;
      failedProviders.push(candidate.provider);
    }
  }
  throw new ProvidersUnavailable(failedProviders);
}
