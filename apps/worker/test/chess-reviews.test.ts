import { applyD1Migrations, env } from "cloudflare:test";
import type { D1Migration } from "@cloudflare/vitest-plugin";
import { beforeAll, describe, expect, it } from "vitest";
import { sha256 } from "../src/access";
import { randomToken } from "../src/customer-auth";
import marketplaceWorker from "../src/marketplace-worker";
import type { Env } from "../src/types";

const bindings = env as unknown as Env & { TEST_MIGRATIONS: D1Migration[]; TEST_ROLLBACKS: Record<string, string> };
const origin = "https://max.test";
beforeAll(async () => { await applyD1Migrations(bindings.DB, bindings.TEST_MIGRATIONS); });
async function account() {
  const id = crypto.randomUUID(), token = randomToken();
  await bindings.DB.batch([
    bindings.DB.prepare("INSERT INTO customer_accounts(id,identity_subject,name) VALUES (?,?,'Chess tester')").bind(id, id),
    bindings.DB.prepare("INSERT INTO customer_sessions VALUES (?,?,?)").bind(await sha256(token), id, Date.now() + 60_000),
  ]);
  return `max_session=${token}`;
}
function call(path: string, cookie = "", body?: unknown, requestOrigin = origin) {
  return marketplaceWorker.fetch(new Request(`${origin}${path}`, {
    method: body === undefined ? "GET" : "POST",
    headers: { Cookie: cookie, ...(body === undefined ? {} : { Origin: requestOrigin, "Content-Type": "application/json" }) },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  }), { ...bindings, ALLOWED_ORIGINS: origin, MARKETPLACE_ORIGIN: origin });
}
const snapshot = { format: "max-chess-review-snapshot-v1", games: [{ pgn: "1. e4 e5 *" }], comparisons: {}, nextNumber: 2 };

describe("customer chess review storage", () => {
  it("requires authentication and isolates, protects, and deletes account records", async () => {
    const a = await account(), b = await account();
    expect((await call("/api/chess/review")).status).toBe(401);
    expect((await call("/api/chess/review/save", a, { revision: null, payload: snapshot }, "https://other.test")).status).toBe(403);
    const saved = await call("/api/chess/review/save", a, { revision: null, payload: snapshot });
    expect(saved.status).toBe(200);
    const { revision } = await saved.json() as { revision: string };
    expect(await (await call("/api/chess/review", b)).json()).toMatchObject({ revision: null, payload: null });
    expect(await (await call("/api/chess/review", a)).json()).toMatchObject({ revision, payload: snapshot });
    expect((await call("/api/chess/review/save", a, { revision: null, payload: snapshot })).status).toBe(409);
    expect((await call("/api/chess/review/delete", b, { revision })).status).toBe(409);
    const changed = await call("/api/chess/review/save", a, { revision, payload: { ...snapshot, nextNumber: 3 } });
    const nextRevision = (await changed.json() as { revision: string }).revision;
    expect(nextRevision).not.toBe(revision);
    expect((await call("/api/chess/review/delete", a, { revision })).status).toBe(409);
    await expect(bindings.DB.exec(bindings.TEST_ROLLBACKS["0041_chess_reviews"]!)).rejects.toThrow(/CHECK/);
    expect((await call("/api/chess/review/delete", a, { revision: nextRevision })).status).toBe(200);
    expect(await (await call("/api/chess/review", a)).json()).toMatchObject({ revision: null, payload: null });
  });
  it("keeps one complete snapshot when simultaneous revisions compete", async () => {
    const owner = await account();
    const created = await call("/api/chess/review/save", owner, { revision: null, payload: snapshot });
    expect(created.status).toBe(200);
    const { revision } = await created.json() as { revision: string };
    const proposals = [
      { ...snapshot, games: [{ pgn: "1. d4 d5 *" }], nextNumber: 3 },
      { ...snapshot, games: [{ pgn: "1. c4 e5 *" }], nextNumber: 4 },
    ];
    const writes = await Promise.all(proposals.map(payload =>
      call("/api/chess/review/save", owner, { revision, payload })));
    expect(writes.map(write => write.status).sort()).toEqual([200, 409]);
    const accepted = writes.findIndex(write => write.status === 200);
    const committed = await writes[accepted].json() as { revision: string };
    expect(committed.revision).not.toBe(revision);
    await expect(call("/api/chess/review/save", owner, {
      revision: committed.revision, payload: { format: "incomplete" },
    })).resolves.toHaveProperty("status", 400);
    expect(await (await call("/api/chess/review", owner)).json()).toMatchObject({
      revision: committed.revision, payload: proposals[accepted],
    });
  });
  it("rejects invalid snapshots and unbounded bodies", async () => {
    const a = await account();
    expect((await call("/api/chess/review/save", a, { revision: null, payload: {} })).status).toBe(400);
    expect((await call("/api/chess/review/save", a, { revision: null, payload: { ...snapshot, excess: "a".repeat(1_500_001) } })).status).toBe(400);
  });
});
