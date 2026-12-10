import { SELF, applyD1Migrations, env } from "cloudflare:test";
import type { D1Migration } from "@cloudflare/vitest-plugin";
import { beforeEach, describe, expect, it } from "vitest";
import marketplace from "../../apps/worker/src/marketplace-worker";
import type { Env } from "../../apps/worker/src/types";
import { sha256 } from "../../apps/worker/src/access";

const bindings = env as unknown as Env & { TEST_MIGRATIONS: D1Migration[] };
const origin = "https://market.test";
const tokenA = "a".repeat(64), tokenB = "b".repeat(64);
const headersA = { Cookie: `max_session=${tokenA}` };
const headersB = { Cookie: `max_session=${tokenB}` };
const body = { title: "Sample art", summary: "A synthetic submission", category: "art", priceMinor: 100, fileName: "art.txt", contentBase64: btoa("synthetic file"), rightsConfirmed: true };
const market = (path: string, options: RequestInit = {}, enabled = true) => {
  const headers = new Headers(options.headers);
  if (options.method === "POST") headers.set("Origin", origin);
  return marketplace.fetch(new Request(`${origin}${path}`, { ...options, headers }), { ...bindings, ALLOWED_ORIGINS: origin, MARKETPLACE_ORIGIN: origin, MARKETPLACE_SELLER_UPLOADS_ENABLED: enabled ? "true" : "false" });
};
const submit = (data: unknown = body, cookie = headersA, key = "submission-key-1") => market("/api/seller/submissions", { method: "POST", headers: { ...cookie, "Idempotency-Key": key }, body: JSON.stringify(data) });
const review = (path: string, options: RequestInit = {}, token = "synthetic-test-token") => SELF.fetch(`https://portal.test${path}`, { ...options, headers: { Authorization: `Bearer ${token}`, ...options.headers } });

beforeEach(async () => {
  await applyD1Migrations(bindings.DB, bindings.TEST_MIGRATIONS);
  await bindings.DB.batch([
    bindings.DB.prepare("DELETE FROM marketplace_seller_submission_events WHERE submission_id IN (SELECT id FROM marketplace_seller_submissions WHERE customer_id IN ('seller-a','seller-b'))"),
    bindings.DB.prepare("DELETE FROM marketplace_seller_submissions WHERE customer_id IN ('seller-a','seller-b')"),
    bindings.DB.prepare("DELETE FROM customer_sessions WHERE customer_id IN ('seller-a','seller-b')"),
    bindings.DB.prepare("DELETE FROM customer_accounts WHERE id IN ('seller-a','seller-b')"),
  ]);
  await bindings.DB.batch([
    bindings.DB.prepare("INSERT INTO customer_accounts(id,identity_subject,name) VALUES('seller-a','subject-a','A'),('seller-b','subject-b','B')"),
    bindings.DB.prepare("INSERT INTO customer_sessions(token_hash,customer_id,expires_at) VALUES(?,?,?)").bind(await sha256(tokenA),"seller-a",Date.now()+60_000),
    bindings.DB.prepare("INSERT INTO customer_sessions(token_hash,customer_id,expires_at) VALUES(?,?,?)").bind(await sha256(tokenB),"seller-b",Date.now()+60_000),
  ]);
});

describe("seller submissions", () => {
  it("requires a customer session, explicit enablement, rights confirmation and bounded files", async () => {
    expect((await market("/api/seller/submissions")).status).toBe(401);
    expect((await market("/api/seller/submissions", { method: "POST", headers: { ...headersA, "Idempotency-Key": "submission-key-1" }, body: JSON.stringify(body) }, false)).status).toBe(503);
    expect((await submit({ ...body, rightsConfirmed: false })).status).toBe(400);
    expect((await submit({ ...body, contentBase64: btoa("x".repeat(131073)) })).status).toBe(400);
    expect((await submit({ ...body, fileName: "../evil" })).status).toBe(400);
    expect((await market("/api/seller/submissions", { method: "POST", headers: headersA, body: JSON.stringify(body) })).status).toBe(400);
  });
  it("isolates drafts, replays requests, and keeps them out of the public catalog", async () => {
    const responses = await Promise.all([submit(), submit()]);
    expect(responses.map(r => r.status).sort()).toEqual([200,201]);
    const [first, second] = await Promise.all(responses.map(r => r.json() as Promise<{ item: { id: string }; replayed: boolean }>));
    expect(first.item.id).toBe(second.item.id);
    expect((await submit({ ...body, title: "Changed" })).status).toBe(409);
    expect((await (await market("/api/seller/submissions", { headers: headersB })).json() as { items: unknown[] }).items).toHaveLength(0);
    expect((await (await market("/api/products")).json() as { items: unknown[] }).items).toHaveLength(0);
    expect((await market(`/api/seller/submissions/${first.item.id}/withdraw`, { method: "POST", headers: headersB })).status).toBe(404);
  });
  it("restricts review and records the reviewer, then allows the owner to erase the file", async () => {
    const result = await (await submit()).json() as { item: { id: string } };
    const id = result.item.id;
    expect((await market(`/api/marketplace/submissions/${id}/approve`, { method: "POST", headers: headersA })).status).toBe(404);
    expect((await review("/api/marketplace/submissions", {}, "synthetic-operator-token")).status).toBe(403);
    expect((await review(`/api/marketplace/submissions/${id}/file`)).status).toBe(200);
    const decision = await review(`/api/marketplace/submissions/${id}/approve`, { method: "POST", body: JSON.stringify({ note: "Checked the submission" }) });
    expect(decision.status).toBe(200);
    expect((await review(`/api/marketplace/submissions/${id}/approve`, { method: "POST", body: JSON.stringify({ note: "Checked again" }) })).status).toBe(409);
    const events = await bindings.DB.prepare("SELECT actor,event_type AS eventType FROM marketplace_seller_submission_events WHERE submission_id=? ORDER BY id").bind(id).all();
    expect(events.results).toEqual([{ actor: "seller-a", eventType: "submitted" }, { actor: "governor", eventType: "approved" }]);
    expect((await market(`/api/seller/submissions/${id}/withdraw`, { method: "POST", headers: headersA })).status).toBe(200);
    expect((await review(`/api/marketplace/submissions/${id}/file`)).status).toBe(404);
    expect(await bindings.DB.prepare("SELECT content_base64 AS content FROM marketplace_seller_submissions WHERE id=?").bind(id).first()).toEqual({ content: "" });
    expect((await (await market("/api/products")).json() as { items: unknown[] }).items).toHaveLength(0);
  });
  it("enforces the per-seller storage and submission quotas", async () => {
    for (let i=0; i<10; i++) expect((await submit(body, headersA, `submission-key-${i}`)).status).toBe(201);
    expect((await submit(body, headersA, "submission-key-10")).status).toBe(429);
  });
  it("limits daily submissions even when old files are withdrawn", async () => {
    await bindings.DB.prepare(`WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i+1 FROM n WHERE i<20)
      INSERT INTO marketplace_seller_submissions(id,customer_id,request_key,request_hash,title,summary,category,price_minor,currency,file_name,file_bytes,content_sha256,content_base64,rights_confirmed,status)
      SELECT 'daily-'||i,'seller-a','daily-key-'||i,'hash','Title','Summary','art',0,'USD','file.txt',1,'hash','',1,'withdrawn' FROM n`).run();
    expect((await submit()).status).toBe(429);
  });
  it("enforces the shared encoded-file storage cap", async () => {
    await bindings.DB.prepare(`WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i+1 FROM n WHERE i<128)
      INSERT INTO marketplace_seller_submissions(id,customer_id,request_key,request_hash,title,summary,category,price_minor,currency,file_name,file_bytes,content_sha256,content_base64,rights_confirmed)
      SELECT 'storage-'||i,'seller-b','storage-key-'||i,'hash','Title','Summary','art',0,'USD','file.txt',98304,'hash',hex(zeroblob(65536)),1 FROM n`).run();
    expect((await submit()).status).toBe(429);
  });
});
