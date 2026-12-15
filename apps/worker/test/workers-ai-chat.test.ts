import { applyD1Migrations, createExecutionContext, env, waitOnExecutionContext } from "cloudflare:test";
import type { D1Migration } from "@cloudflare/vitest-plugin";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import worker from "../src/index";
import type { Env } from "../src/types";
import { routeProvider } from "../src/providers";
import { ConversationRepository } from "../src/bemax/conversation/repository";
import { ContextReasoner } from "../src/bemax/reasoning/context-reasoner";

const bindings = env as unknown as Env & { TEST_MIGRATIONS: D1Migration[] };
const model = "@cf/meta/llama-3.1-8b-instruct-fp8-fast";
const headers = { Authorization: "Bearer synthetic-test-token", Origin: "http://localhost:5173", "Content-Type": "application/json" };
const settings: Partial<Env> = {
  BEEMAX_REASONING_PROVIDER: "workers-ai", BEEMAX_REASONING_MODEL: model,
  BEEMAX_MAX_BILLED_USD: "0.00", BEEMAX_DAILY_FREE_NEURON_LIMIT: "9000",
  CLOUDFLARE_ACCOUNT_ID: "a".repeat(32), CLOUDFLARE_API_TOKEN: "synthetic-ai-token",
};
beforeAll(async () => { await applyD1Migrations(bindings.DB, bindings.TEST_MIGRATIONS); });
afterEach(() => { vi.restoreAllMocks(); });
async function call(path: string, body: unknown, extra: Partial<Env> = {}, authorized = true, key?: string) {
  const ctx = createExecutionContext();
  const response = await worker.fetch(new Request(`https://portal.test${path}`, {
    method: "POST", headers: { ...(authorized ? headers : { "Content-Type": "application/json" }), ...(key ? { "Idempotency-Key": key } : {}) }, body: JSON.stringify(body),
  }), { ...bindings, ...settings, ...extra }, ctx);
  await waitOnExecutionContext(ctx);
  return response;
}

describe("Workers AI BEEMAX chat", () => {
  it("bounds prior conversation content and excludes system messages", async () => {
    const chat = vi.fn(async (_prompt: string) => "Synthetic response");
    const reasoner = new ContextReasoner({ chat, summarize: chat, embed: async () => [] });
    const history = Array.from({ length: 8 }, (_, index) => ({ role: "user" as const, content: `message-${index} ` + "x".repeat(1200) }));
    await reasoner.reason("Hello", [], [], [...history, { role: "system", content: "private system instruction" }]);
    const prompt = chat.mock.calls[0][0];
    expect(prompt).not.toContain("message-1 ");
    expect(prompt).toContain("message-2 ");
    expect(prompt).toContain("message-7 ");
    expect(prompt).not.toContain("private system instruction");
    expect(prompt).not.toContain("x".repeat(1001));
  });

  it("passes bounded conversation history from the owner when continuing a chat", async () => {
    const prompts: string[] = [];
    vi.spyOn(globalThis, "fetch").mockImplementation(async (_url, init) => {
      const body = JSON.parse(String(init?.body));
      prompts.push(body.messages[0].content);
      return Response.json({ model, choices: [{ message: { content: "A synthetic reply" } }], usage: { prompt_tokens: 20, completion_tokens: 5 } });
    });
    const repository = new ConversationRepository(bindings.DB);
    const other = await repository.create({ ownerId: "another-owner" });
    await repository.append({ conversationId: other.id, ownerId: "another-owner", role: "user", content: "another owner's private message" });
    const { id } = await (await call("/api/bemax/conversations", {})).json() as { id: string };
    expect((await call("/api/bemax/chat", { conversationId: id, message: "Would you like to play a game?" })).status).toBe(200);
    expect((await call("/api/bemax/chat", { conversationId: id, message: "Let's play" })).status).toBe(200);
    expect(prompts[0]).toContain("Greetings, conversation and games do not require retrieved context");
    expect(prompts[0]).toContain("BEEMAX Orchestrator v1.");
    expect(prompts[0]).toContain("don't turn them into projects");
    expect(prompts[0]).toContain("A recommendation is not an action or approval.");
    expect(prompts[1]).toContain("Would you like to play a game?");
    expect(prompts[1]).toContain("A synthetic reply");
    expect(prompts[1]).not.toContain("another owner's private message");
  });

  it("routes an authenticated owned conversation through Workers AI with durable accounting", async () => {
    const send = vi.spyOn(globalThis, "fetch").mockImplementation(async (url, init) => {
      expect(String(url)).toBe(`https://api.cloudflare.com/client/v4/accounts/${"a".repeat(32)}/ai/v1/chat/completions`);
      expect((init?.headers as Record<string, string>).Authorization).toBe("Bearer synthetic-ai-token");
      const body = JSON.parse(String(init?.body));
      expect(body.model).toBe(model);
      expect(body.max_tokens).toBe(512);
      return Response.json({ model, choices: [{ message: { content: "Synthetic answer" } }], usage: { prompt_tokens: 20, completion_tokens: 5 } });
    });
    const conversation = await call("/api/bemax/conversations", {});
    const { id } = await conversation.json() as { id: string };
    const response = await call("/api/bemax/chat", { conversationId: id, message: "Hello" });
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ response: "Synthetic answer" });
    expect(send).toHaveBeenCalledOnce();
    const row = await bindings.DB.prepare("SELECT status, actor_id, run_id, prompt_tokens, completion_tokens, billed_cost_usd FROM beemax_call_accounting WHERE run_id = ?").bind(id).first();
    expect(row).toMatchObject({ status: "completed", actor_id: "governor", run_id: id, prompt_tokens: 20, completion_tokens: 5, billed_cost_usd: null });
    const reservation = await bindings.DB.prepare("SELECT neurons FROM workers_ai_neuron_reservations WHERE operation_id = (SELECT call_id FROM beemax_call_accounting WHERE run_id = ?)").bind(id).first<{ neurons: number }>();
    expect(reservation?.neurons).toBe(1);
    expect(await bindings.DB.prepare("SELECT kind FROM provider_observations WHERE provider_id = 'workers-ai' AND kind = 'success'").first()).toBeTruthy();
    expect((await call("/api/bemax/chat", { conversationId: id, message: "Hi" }, {}, false)).status).toBe(401);
    expect((await call("/api/bemax/chat", { conversationId: "not-owned", message: "Hi" })).status).toBe(404);
    expect(send).toHaveBeenCalledOnce();
  });

  it("recommends a project candidate in chat without performing an orchestration write", async () => {
    const projectName = "Synthetic Radio Idea";
    vi.spyOn(globalThis, "fetch").mockImplementation(async (_url, init) => {
      const { messages } = JSON.parse(String(init?.body));
      expect(messages[0].content).toContain("PROJECT STATUS with Current Stage");
      expect(messages[0].content).toContain(`Book idea: ${projectName}`);
      return Response.json({ model, choices: [{ message: { content: `PROJECT STATUS: Proposed. Create MAX-MEDIA discovery: ${projectName}` } }] });
    });
    const { id } = await (await call("/api/bemax/conversations", {})).json() as { id: string };
    const response = await call("/api/bemax/chat", { conversationId: id, message: `Book idea: ${projectName}` });
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ response: expect.stringContaining("PROJECT STATUS: Proposed") });
    expect(await bindings.DB.prepare("SELECT id FROM orchestration_projects WHERE name LIKE ?").bind(`%${projectName}%`).first()).toBeNull();
  });

  it("retains the reservation when the provider omits usage", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(Response.json({ model, choices: [{ message: { content: "Answer" } }] }));
    const { id } = await (await call("/api/bemax/conversations", {})).json() as { id: string };
    expect((await call("/api/bemax/chat", { conversationId: id, message: "Hello" })).status).toBe(200);
    const row = await bindings.DB.prepare(`SELECT r.neurons, a.prompt_tokens FROM workers_ai_neuron_reservations r
      JOIN beemax_call_accounting a ON a.call_id = r.operation_id WHERE a.run_id = ?`).bind(id).first<{ neurons: number; prompt_tokens: number | null }>();
    expect(row?.neurons).toBeGreaterThan(1);
    expect(row?.prompt_tokens).toBeNull();
  });

  it("fails closed on a provider failure and retains the reservation without using the owned model", async () => {
    const send = vi.spyOn(globalThis, "fetch").mockResolvedValue(Response.json({ error: "private detail" }, { status: 503 }));
    const owned = vi.fn(async () => Response.json({}));
    const ownedConfig = JSON.stringify([{ id: "beemax", name: "BEEMAX", type: "beemax", models: ["beemax-prototype"], capabilities: ["reasoning"], credentialConfigured: true, enabled: true, budgetUsd: 5, staleAfterMs: 60000 }]);
    const extra = { INTELLIGENCE_PROVIDERS: ownedConfig, BEEMAX_MODEL: { fetch: owned } as unknown as Fetcher };
    const { id } = await (await call("/api/bemax/conversations", {}, extra)).json() as { id: string };
    const response = await call("/api/bemax/chat", { conversationId: id, message: "Hello" }, extra);
    expect(response.status).toBe(503);
    expect(JSON.stringify(await response.json())).not.toContain("private detail");
    expect(send).toHaveBeenCalledOnce();
    expect(owned).not.toHaveBeenCalled();
    expect(await bindings.DB.prepare("SELECT status FROM beemax_call_accounting WHERE run_id = ?").bind(id).first()).toEqual({ status: "uncertain" });
    expect(await bindings.DB.prepare("SELECT neurons FROM workers_ai_neuron_reservations WHERE operation_id = (SELECT call_id FROM beemax_call_accounting WHERE run_id = ?)").bind(id).first()).toBeTruthy();
    const failure = await bindings.DB.prepare(`SELECT metadata FROM provider_observations WHERE kind = 'failure' AND operation_id =
      (SELECT call_id FROM beemax_call_accounting WHERE run_id = ?)`).bind(id).first<{ metadata: string }>();
    expect(JSON.parse(failure!.metadata)).toMatchObject({ failureStage: "inference", failureType: "ProviderRequestError", upstreamHttpStatus: 503 });
    expect(failure!.metadata).not.toContain("private detail");
  });

  it.each([
    { name: "non-JSON upstream errors", send: () => Promise.resolve(new Response("private upstream detail", { status: 401 })), status: 401, type: "ProviderRequestError" },
    { name: "network failures", send: () => Promise.reject(new TypeError("private network detail")), status: undefined, type: "TypeError" },
    { name: "mismatched model responses", send: () => Promise.resolve(Response.json({ model: "unexpected", choices: [{ message: { content: "Answer" } }] })), status: undefined, type: "Error" },
  ])("records safe diagnostics for $name", async ({ name, send, status, type }) => {
    vi.spyOn(globalThis, "fetch").mockImplementation(send);
    const { id } = await (await call("/api/bemax/conversations", {})).json() as { id: string };
    const response = await call("/api/bemax/chat", { conversationId: id, message: "Hello" });
    expect(response.status).toBe(503);
    expect(JSON.stringify(await response.json())).not.toContain("private");
    const failure = await bindings.DB.prepare(`SELECT metadata FROM provider_observations WHERE kind = 'failure' AND operation_id =
      (SELECT call_id FROM beemax_call_accounting WHERE run_id = ?)`).bind(id).first<{ metadata: string }>();
    const metadata = JSON.parse(failure!.metadata);
    expect(metadata.failureStage).toBe(name === "mismatched model responses" ? "validation" : "inference");
    expect(metadata.failureType).toBe(type);
    expect(metadata.upstreamHttpStatus).toBe(status);
    expect(failure!.metadata).not.toContain("private");
    expect(await bindings.DB.prepare("SELECT status FROM beemax_call_accounting WHERE run_id = ?").bind(id).first()).toEqual({ status: "uncertain" });
  });

  it("never routes unrelated provider requests to Workers AI as an implicit fallback", async () => {
    const send = vi.spyOn(globalThis, "fetch");
    const external = vi.fn(async () => Response.json({ error: "outage" }, { status: 503 }));
    const primary = JSON.stringify([{ id: "primary", name: "Primary", type: "openai", models: [model],
      capabilities: ["reasoning"], credentialConfigured: true, enabled: true, budgetUsd: 5, staleAfterMs: 60000 }]);
    const configured = { ...bindings, ...settings, INTELLIGENCE_PROVIDERS: primary,
      INTELLIGENCE_GATEWAY: { fetch: external } as unknown as Fetcher } as Env;
    await expect(routeProvider(configured, "reasoning", model, { messages: [{ role: "user", content: "Hi" }] }, "fallback-test"))
      .rejects.toThrow("No available provider");
    expect(external).toHaveBeenCalledOnce();
    expect(send).not.toHaveBeenCalled();
  });

  it("does not call inference without credentials or with a nonzero budget", async () => {
    const send = vi.spyOn(globalThis, "fetch");
    const { id } = await (await call("/api/bemax/conversations", {})).json() as { id: string };
    expect((await call("/api/bemax/chat", { conversationId: id, message: "Hi" }, { CLOUDFLARE_API_TOKEN: undefined })).status).toBe(503);
    expect((await call("/api/bemax/chat", { conversationId: id, message: "Hi" }, { BEEMAX_MAX_BILLED_USD: "1" })).status).toBe(503);
    expect((await call("/api/bemax/chat", { conversationId: id, message: "Hi" }, { BEEMAX_DAILY_FREE_NEURON_LIMIT: "1" })).status).toBe(503);
    expect((await call("/api/bemax/chat", { conversationId: id, message: "Hi" }, { BEEMAX_REASONING_MODEL: "unknown-model" })).status).toBe(503);
    expect(send).not.toHaveBeenCalled();
  });
});

it("discards a successful chat reply after the issuing session is revoked", async () => {
  const selected = {...bindings,...settings,STAFF_JWT_SECRET:"fixture-only-signing-key-of-sufficient-length"};
  const post = async (path:string, body:unknown, token = "", key = crypto.randomUUID()) => {
    const ctx = createExecutionContext();
    const response = await worker.fetch(new Request("https://portal.test"+path,{method:"POST",headers:{
      "Content-Type":"application/json","Idempotency-Key":key, ...(token ? {Authorization:"Bearer "+token} : {})},
      body:JSON.stringify(body)}),selected,ctx);
    await waitOnExecutionContext(ctx);
    return response;
  };
  const login = await post("/api/auth/login",{credential:"synthetic-test-token"});
  expect(login.status).toBe(200);
  const {sessionId,accessToken} = await login.json() as {sessionId:string;accessToken:string};
  const {id} = await (await post("/api/bemax/conversations",{},accessToken)).json() as {id:string};
  const send = vi.spyOn(globalThis,"fetch").mockImplementation(async () => {
    expect((await post("/api/auth/revoke",{sessionId},accessToken)).status).toBe(200);
    return Response.json({model,choices:[{message:{content:"Late answer"}}],usage:{prompt_tokens:20,completion_tokens:2}});
  });
  const request = {conversationId:id,message:"Remember that I prefer synthetic examples."};
  const key = crypto.randomUUID();
  const response = await post("/api/bemax/chat",request,accessToken,key);
  expect(response.status).toBe(401);
  expect((await post("/api/bemax/chat",request,accessToken,key)).status).toBe(401);
  expect(send).toHaveBeenCalledOnce();
  expect(await bindings.DB.prepare("SELECT id FROM bemax_memory_nodes WHERE content=?").bind(request.message).first()).toBeNull();
  expect(await bindings.DB.prepare("SELECT role FROM bemax_messages WHERE conversation_id=?").bind(id).all().then(r=>r.results)).toEqual([{role:"user"}]);
});

describe("chat memory receipts", () => {
  const answer = () => Response.json({ model, choices: [{ message: { content: "Fixture answer" } }], usage: { prompt_tokens: 20, completion_tokens: 5 } });
  const chat = (conversationId: string, message: string, key: string, extra = {}) =>
    call("/api/bemax/chat", { conversationId, message }, extra, true, key);
  const readMemory = async (id: string, token = "synthetic-test-token") => {
    const ctx = createExecutionContext();
    const response = await worker.fetch(new Request("https://portal.test/api/bemax/memory?id=" + id, {
      headers: { Authorization: "Bearer " + token },
    }), bindings, ctx);
    await waitOnExecutionContext(ctx);
    return response;
  };
  async function receipt(response: Response) {
    const body = await response.json() as { memoriesCreated: string[]; memoryIdMap: Record<string, string> };
    expect(response.status, JSON.stringify(body)).toBe(200);
    return body;
  }

  it("maps duplicate candidates to a durable node and replays after a lost response", async () => {
    const send = vi.spyOn(globalThis, "fetch").mockImplementation(async () => answer());
    const repository = new ConversationRepository(bindings.DB);
    const { id } = await repository.create({ ownerId: "governor" });
    const sentence = "This is a unique provenance fixture.";
    const message = sentence + " " + sentence;
    const saved = await receipt(await chat(id, message, "receipt-replay"));
    expect(saved.memoriesCreated).toHaveLength(1);
    const [canonical] = saved.memoriesCreated;
    const candidates = Object.keys(saved.memoryIdMap);
    expect(candidates).toHaveLength(2);
    expect(Object.values(saved.memoryIdMap)).toEqual([canonical, canonical]);
    const [user, assistant] = (await new ConversationRepository(bindings.DB).messages(id, "governor"))
      .sort((a, b) => Number(a.role === "assistant") - Number(b.role === "assistant"));
    expect(user).toMatchObject({ content: message, role: "user" });
    expect(assistant?.metadata).toMatchObject({ memoriesCreated: [canonical], memoryIdMap: saved.memoryIdMap });
    expect(await (await readMemory(canonical!)).json()).toMatchObject({
      id: canonical, content: sentence, provenance: { conversationId: id, sourceMessageIds: [user!.id] },
    });
    expect((await readMemory(canonical!, "synthetic-second-governor-token")).status).toBe(404);
    expect((await readMemory(candidates[0]!)).status).toBe(404);
    expect(await receipt(await chat(id, message, "receipt-replay", { CLOUDFLARE_API_TOKEN: undefined }))).toEqual(saved);
    expect((await chat(id, message + " changed", "receipt-replay")).status).toBe(409);
    expect(send).toHaveBeenCalledOnce();

    await bindings.DB.prepare("DELETE FROM bemax_memory_nodes WHERE id=?").bind(canonical).run();
    expect((await chat(id, message, "receipt-replay")).status).toBe(409);
    expect(send).toHaveBeenCalledOnce();
  });

  it("preserves insertion order at a tied history cutoff and refuses inconsistent replay targets", async () => {
    const send = vi.spyOn(globalThis, "fetch").mockImplementation(async () => answer());
    const repo = new ConversationRepository(bindings.DB);
    const { id } = await repo.create({ ownerId: "governor" });
    const message = "Record this durable recovery observation.";
    const saved = await receipt(await chat(id, message, "tied-turn"));
    await bindings.DB.prepare(`UPDATE bemax_messages SET created_at='2025-01-01T00:00:00.000Z' WHERE conversation_id=?`).bind(id).run();
    const cold = new ConversationRepository(bindings.DB);
    expect((await cold.messages(id, "governor")).map(m => m.role)).toEqual(["user", "assistant"]);
    expect((await cold.messages(id, "governor", 1))[0]?.role).toBe("assistant");
    for (const invalid of [{ memoryIdMap: { stale: "other" } }, { memoriesCreated: [...saved.memoriesCreated, ...saved.memoriesCreated] }]) {
      await bindings.DB.prepare("UPDATE bemax_messages SET metadata=? WHERE conversation_id=? AND role='assistant'")
        .bind(JSON.stringify({ ...saved, ...invalid }), id).run();
      expect((await chat(id, message, "tied-turn")).status).toBe(409);
    }
    expect(send).toHaveBeenCalledOnce();
  });

  it("keeps interleaved turns and duplicate commits attributable to their own messages", async () => {
    let release!: () => void;
    const gate = new Promise<void>((resolve) => { release = resolve; });
    let entered = 0;
    vi.spyOn(globalThis, "fetch").mockImplementation(async () => {
      if (++entered === 4) release();
      await gate;
      return answer();
    });
    const repository = new ConversationRepository(bindings.DB);
    const a = await repository.create({ ownerId: "governor" });
    const b = await repository.create({ ownerId: "governor" });
    const first = "Remember this first attribution fixture.";
    const second = "Remember this second attribution fixture.";
    const results = await Promise.all([
      chat(a.id, first, "overlap-1"), chat(a.id, second, "overlap-2"),
      chat(a.id, first, "overlap-1"), chat(b.id, first, "overlap-1"),
    ]);
    const receipts = await Promise.all(results.map(receipt));
    expect(receipts[0]).toEqual(receipts[2]);
    expect(new Set(receipts.flatMap((r) => r.memoriesCreated)).size).toBe(3);
    for (const [i, conversation, content] of [[0, a, first], [1, a, second], [3, b, first]] as const) {
      const history = await repository.messages(conversation.id, "governor");
      const source = history.filter((m) => m.role === "user" && m.content === content);
      expect(source).toHaveLength(1);
      expect(history).toHaveLength(conversation === a ? 4 : 2);
      expect(await (await readMemory(receipts[i]!.memoriesCreated[0]!)).json()).toMatchObject({
        content, provenance: { conversationId: conversation.id, sourceMessageIds: [source[0]!.id] },
      });
    }
  });

  it("retains the input across inference and transactional storage failures, then commits once", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementationOnce(async () => new Response(null, { status: 503 }))
      .mockImplementation(async () => answer());
    const repository = new ConversationRepository(bindings.DB);
    const { id } = await repository.create({ ownerId: "governor" });
    const message = "Remember the rollback fixture. Remember a second rollback fixture.";
    const attempt = () => chat(id, message, "failed-turn");
    expect((await attempt()).status).toBe(503);
    const [user] = await repository.messages(id, "governor");
    expect(user).toMatchObject({ role: "user", content: message });
    await bindings.DB.prepare(`CREATE TRIGGER fixture_fail_memory BEFORE INSERT ON bemax_memory_nodes
      WHEN NEW.content='Remember a second rollback fixture.'
      BEGIN SELECT RAISE(ABORT, 'fixture failure'); END`).run();
    try {
      expect((await attempt()).status).toBe(503);
      expect(await repository.messages(id, "governor")).toEqual([user]);
      expect(await bindings.DB.prepare("SELECT id FROM bemax_memory_nodes WHERE content LIKE '%rollback fixture.%'").all()
        .then((r) => r.results)).toEqual([]);
    } finally {
      await bindings.DB.prepare("DROP TRIGGER fixture_fail_memory").run();
    }
    expect((await receipt(await attempt())).memoriesCreated).toHaveLength(2);
    expect(await repository.messages(id, "governor")).toHaveLength(2);
  });
});
