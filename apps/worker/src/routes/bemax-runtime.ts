import { readEvidence } from "../bemax/evidence/read.js";
import { validProjectRef } from "../project-plan.js";
import { SessionEnded } from "../session-write.js";
import type { Env } from "../types.js";
import { staffIdentity } from "../access.js";
import { readObject } from "../customer-auth.js";
import { ChatTurn, chatTurnId, TurnConflict } from "../bemax/conversation/turn.js";
import { ConversationRepository } from "../bemax/conversation/repository.js";
import { D1MemoryRepository } from "../bemax/retrieval/d1-repository.js";
import { MemoryRetrievalService } from "../bemax/retrieval/service.js";
import { ContextReasoner } from "../bemax/reasoning/context-reasoner.js";
import { BemaxRuntime } from "../bemax/runtime/engine.js";
import type { LLMProvider } from "../bemax/providers/provider.js";
import { providerConfig, routeProvider } from "../providers.js";
import { searchWeb } from "../bemax/web/search.js";
import exaSearch from "../exa-web-gateway.js";

const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

class PortalRoutedLLMProvider implements LLMProvider {
  readonly name = "portal-provider-router";
  constructor(private readonly env: Env, private readonly model: string, private readonly capability: string, private readonly requiredProviderId?: string, private readonly lineage?: { actorId: string; conversationId: string }) {}

  async chat(prompt: string): Promise<string> {
    const result = await routeProvider(this.env, this.capability, this.model, {
      messages: [{ role: "user", content: prompt }],
    }, crypto.randomUUID(), this.requiredProviderId, this.lineage);
    if (typeof result.output === "string") return result.output;
    if (result.output && typeof result.output === "object" && "text" in result.output && typeof result.output.text === "string") return result.output.text;
    throw new Error("Configured inference provider returned no text output");
  }

  async summarize(text: string): Promise<string> { return this.chat(`Summarize faithfully without adding facts:\n\n${text.slice(0, 20_000)}`); }
  async embed(_text: string): Promise<number[]> { throw new Error("Embedding is not configured for the current Portal provider route"); }
}

/** Authenticated runtime endpoint; it uses the configured Portal inference gateway and D1 memory. */
export async function handleBemaxChat(request: Request, env: Env): Promise<Response> {
  if (request.method !== "POST") return json({ error: "Method not allowed" }, 405);
  const identity = await staffIdentity(request, env);
  if (!identity) return json({ error: "Staff sign-in required" }, 401);
  if (identity.role === "Read Only") return json({ error: "Write access required" }, 403);

  let body: Record<string, unknown>;
  try { body = await readObject(request); } catch { return json({ error: "Expected a valid JSON object" }, 400); }
  if (typeof body.conversationId !== "string" || !body.conversationId.trim() || body.conversationId.length > 200 ||
    typeof body.message !== "string" || !body.message.trim() || body.message.length > 20_000 ||
    (body.webSearch !== undefined && typeof body.webSearch !== "boolean")) {
    return json({ error: "conversationId and message are required" }, 400);
  }

  const key = request.headers.get("Idempotency-Key");
  if (key !== null && !/^[A-Za-z0-9_.:-]{1,128}$/.test(key)) return json({ error: "Invalid Idempotency-Key" }, 400);

  try {
    const conversationRepository = new ConversationRepository(env.DB);
    const conversation = await conversationRepository.get(body.conversationId, identity.id);
    // Explicit evidence questions are read-only: do not copy protected results into
    // conversation history, consolidate a query as a fact or invoke a provider.
    if (body.evidence !== undefined && typeof body.evidence !== "boolean") return json({error:"Invalid evidence mode"},400);
    const question = body.message.trim();
    if (body.evidence === true || body.projectId !== undefined || body.gameId !== undefined || /^evidence:/i.test(question)) {
      if (!conversation) return json({ error: "Conversation not found" },404);
      const {projectId,gameId}=body;
      if (body.webSearch || (projectId!==undefined && (!validProjectRef(projectId) || gameId!==undefined)) ||
          (gameId!==undefined && (typeof gameId!=="string" || !gameId.trim() || gameId.length>120 || /[\u0000-\u001f]/.test(gameId)))) return json({error:"Select one valid evidence scope"},400);
      if (projectId && identity.role!=="Governor") return json({error:"Governor permission required"},403);
      const result=await readEvidence(env,identity,question.replace(/^evidence:\s*/i,''),projectId??null,gameId??null);
      const live=await staffIdentity(request,env);
      if (!live || live.id!==identity.id || live.role!==identity.role || live.sessionId!==identity.sessionId) throw new SessionEnded();
      return json(result);
    }
    const turnId = await chatTurnId(identity.id, body.conversationId, key);
    const turn = conversation ? new ChatTurn(env.DB, identity.id, conversation.id, turnId,
      identity.sessionId ?? null, body.message.trim(), body.webSearch === true) : null;
    if (turn && key !== null) {
      const saved = await turn.replay();
      if (saved) return json(saved);
    }

    const configs = providerConfig(env);
    const configured = env.BEEMAX_REASONING_PROVIDER === "workers-ai"
      ? configs.find((provider) => provider.type === "workers-ai")
      : configs.find((provider) => provider.type === "beemax") ??
        configs.find((provider) => provider.enabled && provider.credentialConfigured && provider.models.length &&
          (provider.capabilities.includes("reasoning") || provider.capabilities.includes("chat")));
    if (!configured || !configured.enabled || !configured.credentialConfigured ||
      !(configured.capabilities.includes("reasoning") || configured.capabilities.includes("chat")) ||
      (configured.type === "workers-ai" ? false : configured.type === "beemax" ? !env.BEEMAX_MODEL : !env.INTELLIGENCE_GATEWAY))
      return json({ error: configured?.type === "workers-ai" && !configured.credentialConfigured
        ? "Workers AI is missing its account ID or API token on this Portal deployment."
        : "No reasoning provider is configured" }, 503);

    if (!conversation || !turn) return json({ error: "Conversation not found" }, 404);
    // A configured private search service takes precedence. Exa can also run
    // within the Portal Worker when explicitly enabled by the administrator.
    const searchEnv = !env.BEEMAX_WEB_SEARCH && env.EXA_SEARCH_ENABLED === "true"
      ? { ...env, BEEMAX_WEB_SEARCH: { fetch: (url: string, init: RequestInit) => exaSearch.fetch(new Request(url, init), env) } as unknown as Fetcher }
      : env;
    const webSources = body.webSearch === true ? await searchWeb(searchEnv, body.message) : [];
    const recentHistory = await conversationRepository.messages(conversation.id, identity.id, 6);

    const memoryRepository = new D1MemoryRepository(env.DB);
    const retrieval = new MemoryRetrievalService(memoryRepository);
    const memories = await retrieval.retrieveForChat(body.message, identity.id, 100);
    const provider = new PortalRoutedLLMProvider(env, configured.models[0]!,
      configured.capabilities.includes("reasoning") ? "reasoning" : "chat",
      configured.type === "beemax" || configured.type === "workers-ai" ? configured.id : undefined,
      { actorId: identity.id, conversationId: conversation.id });
    const reasoner = new ContextReasoner(provider);
    const runtime = new BemaxRuntime(reasoner);
    await turn.begin();
    const result = await runtime.process({ conversationId: conversation.id, message: body.message }, memories, webSources, recentHistory.filter((message) => message.id !== turnId));
    return json(await turn.complete(body.webSearch === true ? { ...result, webSources } : result));
  } catch (error) {
    if (error instanceof TurnConflict) return json({ error: error.message }, 409);
    if (error instanceof SessionEnded) return json({ error: "Staff sign-in required" }, 401);
    const message = error instanceof Error ? error.message : "BEMAX request failed";
    return json({ error: message }, 503);
  }
}
