import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";

test("the offline portfolio keeps drafts, listings, Factory, releases and packet evidence separate", () => {
  const dir = mkdtempSync(join(tmpdir(), "marketplace-synthetic-portfolio-"));
  try {
    const snapshot = join(dir, "synthetic.sqlite"), packet = join(dir, "packet.json");
    const db = new DatabaseSync(snapshot, { enableForeignKeyConstraints: false });
    for (const name of readdirSync("apps/worker/d1/migrations").filter(name => name.endsWith(".sql")).sort())
      db.exec(readFileSync(join("apps/worker/d1/migrations", name), "utf8"));
    db.exec(readFileSync("apps/worker/d1/marketplace-preview-seed.sql", "utf8"));
    db.exec(`INSERT INTO products(id,name,stage,status) VALUES('fixture-paused','Synthetic product','Idea','Paused');
      INSERT INTO customer_accounts(id,identity_subject,name)
      VALUES('private-fixture-customer','private-fixture-subject','Synthetic seller');
      INSERT INTO marketplace_owner_submissions(id,owner_id,request_key,request_hash,title,summary,category,
        price_minor,currency,file_name,file_bytes,content_sha256,content_base64,rights_confirmed,status)
      VALUES('same-id','private-fixture-actor','key','hash','Title','Private fixture summary','art',0,'USD','a.png',1,'digest','private-fixture-bytes',1,'approved');
      INSERT INTO marketplace_seller_submissions(id,customer_id,request_key,request_hash,title,summary,category,
        price_minor,currency,file_name,file_bytes,content_sha256,content_base64,rights_confirmed,status)
      VALUES('same-id','private-fixture-customer','key','hash','Title','Private fixture summary','art',0,'USD','a.png',1,'digest','private-fixture-bytes',1,'pending');
      INSERT INTO marketplace_listing_revisions(listing_id,revision,source,submission_id,title,summary,category,
        price_minor,currency,attribution,source_digest,media_id,media_digest,derivative,publisher)
      VALUES('fixture-listing',1,'owner','same-id','Title','Summary','art',0,'USD','private-fixture-name','digest','media','hash',x'00','private-fixture-actor');`);
    db.close();
    const original = readFileSync(snapshot);
    const inspect = (...args) => {
      const run = spawnSync(process.execPath, ["scripts/inspect-marketplace.mjs", "--portfolio", snapshot, ...args], { encoding: "utf8" });
      assert.equal(run.status, 2, run.stderr);
      assert.doesNotMatch(run.stdout, /private-fixture/);
      return JSON.parse(run.stdout);
    };

    const inventory = inspect();
    assert.equal(inventory.suppliedPacket, null);
    assert.equal(inventory.launchAuthority, "founder-required");
    assert.ok(inventory.products.some(row => row.id === "fixture-paused" && row.status === "Paused"));
    assert.ok(inventory.releases.some(row => row.id === "demo-orbit-trail" && row.productId === "demo-orbit-trail" && row.priceMinor === 0 && row.offerId === null));
    assert.deepEqual(inventory.submissions.filter(row => row.id === "same-id").map(row => [row.source, row.id, row.status]),
      [["owner", "same-id", "approved"], ["seller", "same-id", "pending"]]);
    assert.deepEqual(inventory.listings, [
      { id: "fixture-listing", revision: 1, source: "owner", submissionId: "same-id", current: 1 },
    ]);

    const asOf = 1800000000000;
    const record = { ref: "fixture-evidence", observedAt: asOf };
    const base = {
      id: "fixture-candidate", project: "fixture-paused", kind: "digital", readiness: "IN_DEVELOPMENT",
      demandId: "learning-demand", capabilityId: "workshop", channelId: "storefront",
      catalogue: { slug: "demo-orbit-trail", releaseId: "demo-orbit-trail", operationId: "fixture-workshop",
        version: "v1", status: "published", priceMinor: 1200, currency: "CAD", evidence: record },
      qualification: { releaseId: "demo-orbit-trail", ownerId: "fixture-owner", creator: "fixture-studio",
        project: "fixture-paused", operationId: "fixture-workshop", digest: "fixture", version: "v1",
        gates: { owner: { status: "VERIFIED", evidence: record, review: { ...record, ref: "fixture-review" } } } },
    };
    const matrix = JSON.parse(readFileSync("tests/fixtures/revenue-matrix.json", "utf8"));
    writeFileSync(packet, JSON.stringify({ mode: "synthetic", matrix, offerings: [base,
      { ...base, id: "fixture-matched", project: "demo-orbit-trail" },
      { ...base, id: "fixture-unresolved", catalogue: { ...base.catalogue, releaseId: "missing" } }] }));
    const inspected = inspect(packet, String(asOf)).suppliedPacket;
    const byId = new Map(inspected.offerings.map(row => [row.id, row]));
    assert.equal(inspected.mode, "synthetic");
    assert.equal(byId.get("fixture-candidate").releaseLink, "project-mismatch");
    assert.equal(byId.get("fixture-matched").releaseLink, "matched");
    assert.equal(byId.get("fixture-unresolved").releaseLink, "unresolved");
    assert.ok(inspected.offerings.every(row => row.gateDispositions.length === 9 &&
      row.gateDispositions.every(gate => gate.disposition !== "VERIFIED")));
    assert.deepEqual(readFileSync(snapshot), original);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
