import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { academyFactoryRegistration } from "../../icvs/mii-readiness.ts";

test("WP003 resolves an offline Factory checkpoint while all nine gates and release remain held", () => {
  const directory = mkdtempSync(join(tmpdir(), "academy-factory-evidence-"));
  try {
    const snapshot = join(directory, "synthetic.sqlite"), packet = join(directory, "packet.json");
    const db = new DatabaseSync(snapshot, { enableForeignKeyConstraints: false });
    for (const name of readdirSync("apps/worker/d1/migrations").sort().filter(name => name.endsWith(".sql")))
      db.exec(readFileSync(join("apps/worker/d1/migrations", name), "utf8"));
    const record = academyFactoryRegistration;
    db.prepare("INSERT INTO products(id,name,stage,status,division_id) VALUES(?,'Fixture','Idea','Paused','max-institute')").run(record.productId);
    db.prepare(`INSERT INTO security_audit(id,event_type,resource,actor,role,details,created_at)
      VALUES(?,?,?,'fixture','Governor',?,'2026-12-20T20:00:00Z')`).run(record.auditId,record.eventType,record.productId,record.details);
    db.close();
    const offering = { id: record.productId, project: record.productId, kind: "digital", readiness: "IN_DEVELOPMENT",
      demandId: "fixture-missing-demand", capabilityId: "fixture-missing-capability", channelId: "fixture-missing-channel" };
    const assess = (project, qualification) => {
      writeFileSync(packet, JSON.stringify({ mode: "synthetic", matrix: { version: "max-revenue-matrix-local-v1",
        demand: [], capabilities: [], channels: [] }, offerings: [{ ...offering, project, qualification }] }));
      const result = spawnSync(process.execPath, ["scripts/inspect-marketplace.mjs", snapshot, packet, "1800000000000"], { encoding: "utf8" });
      assert.equal(result.status, 2, result.stderr);
      return JSON.parse(result.stdout).factoryAcademy;
    };
    const before = readFileSync(snapshot);
    const inspection = assess(record.productId);
    assert.equal(inspection.state, "registered");
    assert.equal(inspection.productId, record.productId);
    assert.equal(inspection.designation.accountableOwner, "MAX Founder");
    assert.equal(inspection.designation.releaseAuthority, "MAX Founder");
    assert.equal(inspection.releaseAuthorised, false);
    assert.equal(inspection.qualificationStatus, "HELD");
    assert.equal(inspection.gates.length, 9);
    assert.ok(inspection.gates.every(item => item.evidenceStatus !== "VERIFIED" && item.suppliedPacketDisposition === "MISSING"));
    assert.ok(inspection.reviewHandling.destination.includes("no destination is approved"));
    const claimed = assess(record.productId, {
      releaseId: "fixture-release", digest: "fixture-digest", operationId: "fixture-operation", version: "fixture-version",
      ownerId: "fixture-owner", creator: "fixture-creator", project: record.productId,
      gates: { owner: { status: "VERIFIED", evidence: { ref: "fixture-source", observedAt: 1799999990000 },
        review: { ref: "fixture-review", observedAt: 1799999999000 } } },
    });
    assert.equal(claimed.gates.find(item => item.gate === "Ownership").suppliedPacketDisposition, "PARTIAL");
    for (const item of claimed.gates) {
      assert.equal(item.reviewScope.candidateId, record.productId);
      assert.equal(item.reviewScope.gate, item.gate);
      assert.ok(item.reviewScope.originalRecord && item.reviewScope.minimumDisclosure && item.reviewScope.verify);
      assert.equal(item.reviewerDelegation, null);
      assert.deepEqual(item.progress, { originalRecordId: null, access: "not-established", evidenceReviewed: false,
        reviewerAppointed: false, reviewCompleted: false, gateVerified: false });
    }
    assert.equal(claimed.qualificationStatus, "HELD");
    assert.deepEqual(assess("different-factory-product").blockers, [
      "WP003 project reference does not match the registered Factory product",
      "Founder release authorisation is not recorded by private registration",
    ]);
    assert.deepEqual(readFileSync(snapshot), before);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});
