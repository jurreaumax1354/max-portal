/// <reference types="vite/client" />
import { applyD1Migrations, createExecutionContext, env, waitOnExecutionContext } from "cloudflare:test";
import type { D1Migration } from "@cloudflare/vitest-plugin";
import { afterEach, beforeAll, expect, it, vi } from "vitest";
import { makeApiError } from "../../pages/src/api/client";
import { hostFailure } from "../../pages/src/api/runtime-readiness";
import worker from "../src/index";
import type { Env } from "../src/types";

const fixture = env as unknown as Env & {
  TEST_MIGRATIONS: D1Migration[];
  TEST_RUNTIME_SEED: string;
};
const governor = "synthetic-test-token";
const settings: Partial<Env> = {
  BEEMAX_REASONING_PROVIDER: "",
  INTELLIGENCE_PROVIDERS: JSON.stringify([{
    id: "beemax", name: "Fixture BEEMAX", type: "beemax",
    models: ["synthetic-offline"], capabilities: ["reasoning"],
    enabled: true, credentialConfigured: true, budgetUsd: 1, staleAfterMs: 60000,
  }]),
  PROJECT_ICV_EMBEDDED_ENABLED: "false",
  RESEARCH_SOURCE_EMBEDDED_ENABLED: "false",
  PROJECT_ICV_EXECUTOR: undefined,
  RESEARCH_SOURCE: undefined,
};

beforeAll(async () => {
  await applyD1Migrations(fixture.DB, fixture.TEST_MIGRATIONS);
  await fixture.DB.exec(fixture.TEST_RUNTIME_SEED);
});
afterEach(() => vi.unstubAllGlobals());

async function call(path: string, opts: {
  body?: unknown; key?: string; token?: string; overrides?: Partial<Env>;
} = {}) {
  const ctx = createExecutionContext();
  const headers = new Headers({ Authorization: "Bearer " + (opts.token ?? governor) });
  if (opts.key) headers.set("Idempotency-Key", opts.key);
  if (opts.body !== undefined) headers.set("Content-Type", "application/json");
  const response = await worker.fetch(new Request("https://portal.test" + path, {
    method: opts.body === undefined ? "GET" : "POST",
    headers,
    body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
  }), { ...fixture, ...settings, ...opts.overrides }, ctx);
  await waitOnExecutionContext(ctx);
  return response;
}

it("retains context while keeping model text, confirmation and actual project state distinct", async () => {
  const unexpectedNetwork = vi.fn(() => { throw new Error("Unexpected external call"); });
  vi.stubGlobal("fetch", unexpectedNetwork);
  const observation = "The harbor rehearsal is on Tuesday before sunrise.";
  const title = "Harbor rehearsal plan";
  const verb = "Create project: " + title;
  const prompts: string[] = [];
  const model = { async fetch(_url: string, init: RequestInit) {
    const request = JSON.parse(String(init.body));
    prompts.push(request.input.messages[0].content);
    // Even exact command text from a reasoning provider must stay inert.
    return Response.json({
      providerId: request.providerId, operationId: request.operationId, costUsd: 0,
      output: { text: verb },
    });
  } } as unknown as Fetcher;
  const ctx = { BEEMAX_MODEL: model };
  const created = await call("/api/bemax/conversations", { body: { title }, overrides: ctx });
  expect(created.status).toBe(201);
  const { id } = await created.json() as { id: string };

  const chat = (message: string, key = crypto.randomUUID()) =>
    call("/api/bemax/chat", { body: { conversationId: id, message }, key, overrides: ctx });
  const remembered = await chat(observation);
  expect(remembered.status, await remembered.clone().text()).toBe(200);
  const memory = await remembered.json() as { memoriesCreated: string[] };
  expect(memory.memoriesCreated).toHaveLength(1);
  const ordinary = "Could you help me plan around the harbor rehearsal?";
  const key = crypto.randomUUID();
  const reply = await chat(ordinary, key);
  expect(reply.status, await reply.clone().text()).toBe(200);
  const receipt = await reply.json();
  // The statement survives as conversation context, not verified evidence.
  expect(receipt).toMatchObject({ response: verb, memoriesUsed: [] });
  expect(prompts[1]).toContain(JSON.stringify([{ role: "user", content: observation }, { role: "assistant", content: verb }]));
  expect(await (await chat(ordinary, key)).json()).toEqual(receipt);
  expect(prompts).toHaveLength(2);
  const history = await call(`/api/bemax/conversations/${id}/messages`);
  expect(await history.json()).toHaveLength(4);

  const projects = async () => (await (await call("/api/projects")).json() as { items: unknown[] }).items;
  const preview = (command: string) => call("/api/bemax/commands/preview", { body: { command } });
  expect(await projects()).toEqual([]);
  expect((await preview(ordinary)).status).toBe(400);
  const proposed = await preview(verb);
  expect(proposed.status).toBe(201);
  const { proposalId } = await proposed.json() as { proposalId: string };
  const confirm = (confirmation: boolean, token = governor) => call("/api/bemax/commands/execute", {
    body: { proposalId, confirmation }, token,
  });
  expect((await confirm(false)).status).toBe(400);
  expect((await confirm(true, "synthetic-operator-token")).status).toBe(403);
  expect((await confirm(true, "synthetic-second-governor-token")).status).toBe(404);
  expect(await projects()).toEqual([]);

  const confirmed = await confirm(true);
  expect(confirmed.status).toBe(200);
  const commandResult = await confirmed.json() as { result: { status: number; body: { id: string } } };
  expect(commandResult).toMatchObject({ result: { status: 201, body: { name: title, status: "queued" } } });
  expect(await (await confirm(true)).json()).toMatchObject({ replayed: true });
  const projectId = commandResult.result.body.id;
  expect(await projects()).toMatchObject([{ id: projectId, name: title, status: "queued" }]);
  const detail = await call(`/api/projects/${projectId}`);
  expect(detail.status).toBe(200);
  const { steps } = await detail.json() as { steps: unknown[] };
  expect(steps).toHaveLength(4);
  for (const step of steps) expect(step).toMatchObject({ status: "pending", attempts: 0, resultId: null });
  expect(unexpectedNetwork).not.toHaveBeenCalled();
});

it("carries the Worker's missing host signal to the Portal without reporting execution", async () => {
  for (const path of ["/api/icvs", "/api/provenance"]) {
    const response = await call(path);
    expect(response.status).toBe(503);
    const failure = makeApiError(response.status, await response.json());
    expect(hostFailure(failure.status, failure.code)).toBe("unconfigured");
  }
});
