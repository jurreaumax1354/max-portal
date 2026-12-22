import { studySheet } from "../../scripts/marketplace-study.mjs";
import { beforeEach, expect, it, vi } from "vitest";
import { db, payload, pilot, install, publish, legacyId } from "../fixtures/marketplace-pilot";
import { sha256 } from "../../apps/worker/src/access";

beforeEach(() => install(0));
const release = { releaseId: "r" };
async function replace() {
  await db.prepare("UPDATE marketplace_releases SET download_ref='new' WHERE id='r'").run();
  await publish("v2", "different payload");
}
async function fixture() {
  const storage = vi.fn(async (_url: string, init: RequestInit) => {
    const location = JSON.parse(String(init.body));
    return file(location.generation === "gen-v1" ? payload : "different payload", location.generation);
  });
  const f = pilot(undefined, { fetch: storage } as unknown as Fetcher);
  const id = await f.buy();
  const grant = async () => (await (await f.call("/api/downloads", release)).json<{ url: string }>()).url;
  const events = async () =>
    (await db.prepare("SELECT stage FROM marketplace_retrieval_events ORDER BY rowid").all()).results.map(
      (e) => e.stage,
    );
  return { ...f, id, grant, storage, events };
}
function file(body: string, generation = "gen-v1") {
  return new Response(body, { headers: { "X-Generation": generation, "X-Version": "v1" } });
}
it("pins approved version and digest in review and immutable accepted terms", async () => {
  const f = pilot();
  const quote = await f.review();
  expect(quote.offer).toMatchObject({
    artifactVersionId: "v1",
    byteDigest: await sha256(payload),
    byteLength: payload.length,
  });
  expect(JSON.stringify(quote)).not.toContain("object_key");
  expect((await f.accept(quote.reviewRef)).status).toBe(201);
  const terms = await db
    .prepare("SELECT accepted_terms FROM marketplace_orders WHERE review_ref_hash IS NOT NULL")
    .first<string>("accepted_terms");
  expect(JSON.parse(terms!)).toMatchObject(quote.offer);
  await expect(db.prepare("UPDATE marketplace_manifests SET generation='changed'").run()).rejects.toThrow();
  await expect(
    db.prepare("UPDATE marketplace_manifests SET digest=?").bind("a".repeat(64)).run(),
  ).rejects.toThrow();
});
it.each(["before grant", "between authorization and retrieval", "retry"])(
  "keeps v1 after replacement %s",
  async (when) => {
    const f = await fixture();
    if (when === "before grant") await replace();
    const url = await f.grant();
    if (when === "retry")
      expect(new Uint8Array(await (await f.call(url)).arrayBuffer())).toEqual(
        new TextEncoder().encode(payload),
      );
    if (when !== "before grant") await replace();
    expect((await f.review()).offer.artifactVersionId).toBe("v2");
    expect(new Uint8Array(await (await f.call(url)).arrayBuffer())).toEqual(
      new TextEncoder().encode(payload),
    );
    expect(JSON.parse(String(f.storage.mock.calls.at(-1)![1].body))).toEqual({
      namespace: "pilot",
      key: "file",
      generation: "gen-v1",
      version: "v1",
    });
    expect(await f.events()).toEqual(
      Array(when === "retry" ? 2 : 1)
        .fill([
          "REQUEST_ACCEPTED",
          "STORAGE_HANDOFF",
          "STORAGE_TRANSFER_COMPLETED",
          "STORAGE_BYTES_VERIFIED",
          "RESPONSE_PREPARED",
        ])
        .flat(),
    );
  },
);
it.each([
  ["ARTIFACT_UNAVAILABLE", () => new Response(null, { status: 404 })],
  ["ARTIFACT_INCOMPLETE", () => file("short")],
  ["ARTIFACT_CORRUPT", () => file("X" + payload.slice(1))],
  ["ARTIFACT_MISMATCH", () => file(payload, "gen-v2")],
] as const)("holds %s without reporting verified bytes", async (code, response) => {
  const f = await fixture();
  f.storage.mockImplementationOnce(async () => response());
  const result = await f.call(await f.grant());
  expect(result.status).toBe(503);
  expect(await result.json()).toMatchObject({ code });
  expect(await f.events()).not.toContain("STORAGE_BYTES_VERIFIED");
});
it("refuses revoked generations even with a grant", async () => {
  const f = await fixture(),
    url = await f.grant();
  await db.prepare("INSERT INTO marketplace_revocations(version) VALUES('v1')").run();
  expect((await f.call(url)).status).toBe(410);
  expect((await f.call("/api/downloads/grant", release)).status).toBe(410);
  expect(f.storage).not.toHaveBeenCalled();
});
it("checks withdrawal and owner again at resolution", async () => {
  const f = await fixture(),
    url = await f.grant();
  expect((await f.call(url, undefined, true)).status).toBe(403);
  await db.prepare("UPDATE marketplace_releases SET withdrawn_at=CURRENT_TIMESTAMP").run();
  expect((await f.call(url)).status).toBe(403);
  expect(f.storage).not.toHaveBeenCalled();
});
it("holds unpinned legacy paid order without changing it", async () => {
  const f = pilot(),
    saved = () => db.prepare("SELECT * FROM marketplace_orders WHERE id=?").bind(legacyId).first();
  const old = await saved();
  expect(await (await f.call("/api/downloads", release, true)).json()).toMatchObject({
    code: "ARTIFACT_UNPINNED",
  });
  expect(await saved()).toEqual(old);
});
it("rejects stale reviews and never offers a mutable reference alone", async () => {
  const f = pilot(),
    q = await f.review();
  await db.prepare("UPDATE marketplace_releases SET download_ref='changed'").run();
  expect((await f.call("/api/offers/review", release)).status).toBe(404);
  expect((await f.accept(q.reviewRef)).status).toBe(409);
});
it("concurrent replacement can only reject or commit the reviewed generation", async () => {
  const f = pilot(),
    q = await f.review();
  const [result] = await Promise.all([f.accept(q.reviewRef), replace()]);
  expect([201, 409]).toContain(result.status);
  const stored = await db
    .prepare(
      "SELECT json_extract(accepted_terms,'$.artifactVersionId') AS pin FROM marketplace_orders WHERE review_ref_hash IS NOT NULL",
    )
    .first("pin");
  expect(stored).toBe(result.status === 201 ? "v1" : null);
});
it("rolls back acceptance on entitlement persistence failure", async () => {
  const f = pilot(),
    q = await f.review();
  await db
    .prepare(
      "CREATE TRIGGER fail_entitlement BEFORE INSERT ON customer_library BEGIN SELECT RAISE(ABORT,'failure'); END",
    )
    .run();
  expect((await f.accept(q.reviewRef)).status).toBe(503);
  expect(
    await db.prepare("SELECT id FROM marketplace_orders WHERE review_ref_hash IS NOT NULL").first(),
  ).toBeNull();
  await db.prepare("DROP TRIGGER fail_entitlement").run();
  expect((await f.accept(q.reviewRef)).status).toBe(201);
});

it("never issues a redirect to mutable storage when generation support is absent", async () => {
  const f = pilot();
  await f.buy();
  const grant = await (await f.call("/api/downloads", release)).json<{ url: string }>();
  const result = await f.call(grant.url);
  expect(result.status).toBe(503);
  expect(result.headers.has("Location")).toBe(false);
  expect(await result.json()).toMatchObject({ code: "ARTIFACT_UNAVAILABLE" });
});
it("refuses a generation revoked during the storage read", async () => {
  const f = await fixture();
  f.storage.mockImplementationOnce(async () => {
    await db.prepare("INSERT INTO marketplace_revocations(version) VALUES('v1')").run();
    return file(payload);
  });
  const result = await f.call(await f.grant());
  expect(await result.json()).toMatchObject({ code: "ACCESS_WITHDRAWN" });
  expect(await f.events()).not.toContain("RESPONSE_PREPARED");
});

it("delivers the Academy draft only to the synthetic entitled account, pinned to its reviewed bytes", async () => {
  const draft = studySheet();
  const digest = await sha256(draft);
  await db.prepare("UPDATE marketplace_releases SET title='Academy draft',type='course',digest=? WHERE id='r'")
    .bind(digest).run();
  await publish("study", draft);
  const storage = vi.fn(async () => new Response(draft, {
    headers: { "X-Generation": "gen-study", "X-Version": "study" },
  }));
  const f = pilot(undefined, { fetch: storage } as unknown as Fetcher);
  const quote = await f.review();
  expect(quote.offer).toMatchObject({ byteDigest: digest, artifactVersionId: "study" });
  expect((await f.accept(quote.reviewRef)).status).toBe(201);
  expect((await f.call("/api/downloads", release, true)).ok).toBe(false);
  expect(storage).not.toHaveBeenCalled();
  const { url } = await (await f.call("/api/downloads", release)).json<{ url: string }>();
  expect(await (await f.call(url)).text()).toBe(draft);
  expect(storage).toHaveBeenCalledTimes(1);
});
