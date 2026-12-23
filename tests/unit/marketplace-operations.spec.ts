import { DatabaseSync } from "node:sqlite";
import { readFileSync, readdirSync } from "node:fs";
import { expect, it } from "vitest";
import { operations } from "../../scripts/marketplace-operations.mjs";

it("reports synthetic settlement gaps, holds, delivery failures and refunds without exposing private references", () => {
  const db = new DatabaseSync(":memory:");
  const apply = (path: string) => db.exec(readFileSync("apps/worker/d1/" + path, "utf8"));
  try {
    for (const file of readdirSync("apps/worker/d1/migrations").sort())
      if (file.endsWith(".sql")) apply("migrations/" + file);
    apply("marketplace-preview-seed.sql");
    db.exec("UPDATE marketplace_orders SET status='refunded' WHERE id='demo-order-1'");
    expect(operations(db)).toMatchObject({ attention: false, pilot: "absent",
      exceptions: [{ reason: "refund-recorded" }] });
    db.exec("DELETE FROM customer_library WHERE release_id='demo-orbit-trail'");
    expect(operations(db).exceptions).toContainEqual(expect.objectContaining({ reason: "missing-library-record" }));
    apply("proposals/marketplace-pilot/01_attempts.sql");
    expect(operations(db)).toMatchObject({ attention: true, pilot: "partial" });
    apply("proposals/marketplace-pilot/02_artifacts.sql");
    db.exec(`
      INSERT INTO access_audit(id,actor,resource,action,status)
      VALUES('audit','private-staff','private-case','commerce.exception.review:PERMANENT_HOLD',200);
      INSERT INTO marketplace_attempts(order_id,started,state,observed_ref)
      VALUES('demo-order-0',1,'conflict','private-provider');
      INSERT INTO marketplace_download_audits(id,customer_id,release_id,event_type,ip_address)
      VALUES('event','demo-customer','demo-orbit-trail','EXPIRED','private-address');
    `);
    db.exec("PRAGMA query_only=ON");
    const result = operations(db);
    expect(result).toMatchObject({ attention: true, hold: true, pilot: "present",
      attempts: [{ state: "conflict" }], downloadAudit: [{ event_type: "EXPIRED" }] });
    expect(JSON.stringify(result)).not.toMatch(/private-|demo-customer/);
  } finally {
    db.close();
  }
});

it("distinguishes a synthetic enrolled offer from a deliverable revision and detects revocation", () => {
  const db = new DatabaseSync(":memory:");
  const apply = (path: string) => db.exec(readFileSync("apps/worker/d1/" + path, "utf8"));
  try {
    for (const file of readdirSync("apps/worker/d1/migrations").sort())
      if (file.endsWith(".sql")) apply("migrations/" + file);
    apply("marketplace-preview-seed.sql");
    apply("proposals/marketplace-pilot/01_attempts.sql");
    apply("proposals/marketplace-pilot/02_artifacts.sql");
    db.exec("INSERT INTO marketplace_offers VALUES('test','demo-orbit-trail',1,'eligible',0,2000000000000)");
    const report = db.prepare(readFileSync("scripts/marketplace-evidence.sql", "utf8"));
    const observation = () => JSON.parse(String(report.all().find(r => r.reference === "demo-orbit-trail")!.observations));
    expect(observation()).toMatchObject({ qualification: "eligible", currentOffer: 0 });
    db.prepare(`INSERT INTO marketplace_manifests(version,release_id,offer_id,revision,publisher,
      approval,namespace,object_key,generation,digest,bytes) VALUES
      ('test-v1','demo-orbit-trail','test',1,'demo-games','test-review','test','file','generation',?,5)`)
      .run("a".repeat(64));
    expect(observation()).toMatchObject({ currentOffer: 1, artifactVersion: "test-v1", artifactDigest: "a".repeat(64) });
    db.exec("INSERT INTO marketplace_revocations(version) VALUES('test-v1')");
    expect(observation()).toMatchObject({ currentOffer: 0, artifactVersion: null, artifactDigest: null });
  } finally { db.close(); }
});

it("holds synthetic payouts and preserves reviewed creator attribution through reassignment and refund", () => {
  const db = new DatabaseSync(":memory:");
  try {
    for (const file of readdirSync("apps/worker/d1/migrations").sort())
      if (file.endsWith(".sql")) db.exec(readFileSync("apps/worker/d1/migrations/" + file, "utf8"));
    db.exec(readFileSync("apps/worker/d1/marketplace-preview-seed.sql", "utf8"));
    db.exec(`
      UPDATE marketplace_orders SET price_minor=500 WHERE id='demo-order-1';
      INSERT INTO marketplace_offers VALUES('test','demo-orbit-trail',1,'eligible',0,2000000000000);
      UPDATE marketplace_releases SET price_minor=500 WHERE id='demo-orbit-trail';
      INSERT INTO marketplace_orders(id,customer_id,release_id,status,currency,price_minor,review_ref_hash,accepted_terms)
        SELECT 'synthetic-order','demo-reviewer',release_id,'paid',currency,price_minor,'test',terms
        FROM marketplace_current_offers WHERE release_id='demo-orbit-trail';
      UPDATE marketplace_releases SET creator_id='demo-art' WHERE id='demo-orbit-trail';
    `);
    const result = operations(db);
    expect(result.payoutReview.find(r => r.orderId === "demo-order-1")).toMatchObject({
      reviewedCreator: null, blockers: expect.arrayContaining(["missing-or-inconsistent-reviewed-attribution"]),
    });
    expect(result.payoutReview.find(r => r.orderId === "synthetic-order")).toMatchObject({
      reviewedCreator: "demo-games", payableMinor: null, blockers: expect.arrayContaining(["beneficiary-unverified"]),
    });
    db.exec("UPDATE marketplace_orders SET status='refunded' WHERE id='synthetic-order'");
    expect(operations(db).payoutReview.find(r => r.orderId === "synthetic-order")?.blockers).toContain("refund-recorded");
  } finally { db.close(); }
});
