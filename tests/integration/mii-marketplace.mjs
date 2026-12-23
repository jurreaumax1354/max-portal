// Node, real bundled Workers, independent in-memory D1 databases, outbound denied.
import { generateKeyPairSync, sign, createHash } from "node:crypto";
import { mkdtemp, rm, writeFile, cp, readdir, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import assert from "node:assert/strict";
import { test } from "node:test";
import { build } from "esbuild";
import { createPreview } from "../../scripts/marketplace-preview.mjs";

for (const [profile, total, satisfied] of [["marketplaceEnvironment", 17, 9], ["marketplaceSupplyEnvironment", 23, 15], ["marketplaceAuthorityEnvironment", 24, 16], ["marketplaceTrustEnvironment", 24, 16], ["marketplaceSourceEnvironment", 24, 16], ["marketplaceInputEnvironment", 24, 16], ["marketplaceRuntimeEnvironment", 24, 16], ["marketplaceIndependentEnvironment", 24, 16], ["marketplaceRevenueEnvironment", 24, 16], ["marketplaceOnboardingEnvironment", 24, 16], ["marketplaceDeveloperEnvironment",24,16], ["marketplaceAcceptanceEnvironment",24,16], ["marketplacePrivateGateEnvironment",24,16], ["marketplaceActivationEnvironment",24,16], ["marketplaceOperationalEnvironment",24,16], ["marketplaceQualificationEnvironment",24,16]])
test(profile + ": one MII invocation provisions Marketplace, recovers a lost checkpoint and holds release", async t => {
  const bundle = await build({ entryPoints: ["icvs/mii-marketplace.ts"], bundle: true, format: "esm", write: false });
  const profiles = await import("data:text/javascript;base64," +
    Buffer.from(bundle.outputFiles[0].contents).toString("base64"));
  const pair = profiles[profile]();
  const folder = await mkdtemp(tmpdir() + "/wp004-");
  t.after(() => rm(folder, { recursive: true, force: true }));
  const file = folder + "/public.json";
  const onboarding = profile === "marketplaceQualificationEnvironment" || profile === "marketplaceOperationalEnvironment" || profile === "marketplaceActivationEnvironment" || profile === "marketplacePrivateGateEnvironment" || profile === "marketplaceAcceptanceEnvironment" || profile === "marketplaceDeveloperEnvironment" || profile === "marketplaceOnboardingEnvironment";
  const revenue = onboarding || profile === "marketplaceRevenueEnvironment";
  const split = revenue || profile === "marketplaceIndependentEnvironment";
  const runtime = split || profile === "marketplaceRuntimeEnvironment";
  const data = runtime ? folder + "/data" : undefined;
  let mf = await createPreview(true, 0, undefined, total === 24 ? file : null, data, split);
  t.after(() => mf?.dispose());
  const portal = await mf.getD1Database("DB", "portal");
  const market = await mf.getD1Database(split ? "MARKETPLACE_DB" : "DB", "market");
  const post = async payload => {
    const res = await mf.dispatchFetch("http://localhost/api/mii/snapshots", {
      method: "POST", headers: { Authorization: "Bearer dev-bypass", "Content-Type": "application/json",
        "Idempotency-Key": crypto.randomUUID() }, body: JSON.stringify(payload),
    });
    return { status: res.status, ...await res.json() };
  };
  const altered = structuredClone(pair);
  altered.target.requirements.find(item => item.id === "storage").dependsOn = split ? ["portal"] : [];
  assert.equal((await post({ ...altered, allowLocalWrites: true })).status, 400);
  const initial = await post(pair);
  assert.equal(initial.status, 202, JSON.stringify(initial.error));
  const id = initial.run.id;
  assert.equal(await market.prepare("SELECT name FROM sqlite_schema WHERE name='customer_accounts'").first(), null);
  const resume = { resume: id, allowLocalWrites: true };
  await portal.prepare(`CREATE TRIGGER lose_checkpoint BEFORE INSERT ON access_audit
    WHEN NEW.action LIKE 'mii.snapshots.v1.step:%' AND json_extract(NEW.resource,'$.requirementId')='storage'
    BEGIN SELECT RAISE(ABORT,'synthetic interruption'); END`).run();
  const interrupted = await post(resume);
  assert.equal(interrupted.status, 503);
  assert.equal(interrupted.runId, id);
  await portal.prepare("DROP TRIGGER lose_checkpoint").run();
  const accounts = db => db.prepare("SELECT count(*) n FROM customer_accounts").first("n");
  assert.equal(await accounts(market), 0);
  const { run } = await post(resume);
  assert.equal(run.id, id);
  assert.equal(run.status, "partial");
  const results = Object.fromEntries(run.graph.map(node => [node.requirement.id, node.result]));
  assert.equal(results.storage.disposition, "reused");
  assert.match(results.storage.ref, /^schema:[a-f0-9]{64}$/);
  for (const { requirement, result } of run.graph) {
    assert.equal(result.state, requirement.authorization ? "blocked" : "passed", requirement.id + ": " + result.evidence);
    if (requirement.authorization) assert.ok(result.evidence.includes(requirement.authorization));
    else for (const parent of requirement.dependsOn) assert.equal(results[parent].state, "passed");
  }
  assert.equal(run.graph.length, total);
  if (total >= 23) {
    for (const key of ["games", "media"]) {
      const intake = results[key + "-package"].intake;
      assert.equal(intake.origin.project, "MAX-" + key.toUpperCase());
      assert.equal(intake.qualification, "HELD");
      assert.equal(intake.release, "NOT_GRANTED");
      assert.equal(intake.gates.filter(row => row.verified).length, 0);
    }
    assert.match(results["hosting-boundary"].evidence, /shared production D1=true/);
    assert.equal(results["delivery-drill"].deliveryAudit.filter(x => x === "BYTES_VERIFIED").length, revenue ? 3 : 2);
  }
  if (total === 24) {
    const [packet] = run.acquisition;
    assert.equal(packet.offering, "max-academy-endgame-study");
    if (revenue) {
      const path = packet.firstRevenue;
      assert.equal(path.revenue, "NOT_VERIFIED");
      assert.equal(path.gates.length, 9);
      assert.ok(path.gates.every(g => g.status === "BLOCKED" && g.prerequisites.length === 7));
      assert.deepEqual(path.readyInputs, []);
      if (profile === "marketplaceQualificationEnvironment") {
        assert.deepEqual(Object.fromEntries(path.lifecycle.map(p => [p.id, p.status])), {
          technical: "LOCAL_PROOFS_ONLY", operations: "BLOCKED", qualification: "HELD",
          authority: "BLOCKED", payment: "NOT_VERIFIED", fulfillment: "NOT_VERIFIED", revenue: "NOT_VERIFIED",
        });
        assert.equal(path.lifecycle.find(p => p.id === "qualification").missing.length, 9);
        assert.ok(path.lifecycle.find(p => p.id === "authority").missing.includes("publication"));
      }
      if (profile==="marketplaceQualificationEnvironment" || profile==="marketplaceOperationalEnvironment" || profile==="marketplacePrivateGateEnvironment" || profile==="marketplaceActivationEnvironment") {
        const staging=packet.readiness.find(r=>r.environment==="staging");
        assert.equal(staging.allowed,false);
        assert.equal(staging.hostedVerified,false);
        assert.equal(packet.authorizations.length,0);
        assert.equal(new Set(packet.rows.map(row=>row.id)).size,59);
        assert.ok(results["hosting-boundary"].runtimeProof.domains.local.some(s=>s.startsWith("Signed catalogue")));
      }
      if (onboarding) {
        assert.equal(packet.inputs.inputs.filter(i => i.state === "SOURCE_NOT_IDENTIFIED").length, 14);
        assert.equal(packet.inputs.inputs.filter(i => i.missing.length && i.state === "BLOCKED_BY_PREREQUISITE").length, 45);
        assert.ok(packet.inputs.gates.every(g => g.intake.state === "MISSING" && !g.intake.reference &&
          !g.intake.connected && g.intake.scope === packet.scope));
        assert.ok(packet.inputs.bindings.every(b => !b.ready && b.minimumPermissions.includes("discover")));
      }
      const audit = results["delivery-drill"].deliveryAudit;
      assert.ok(audit.at(-1).includes(packet.digest));
      assert.deepEqual(audit.slice(-7, -1), ["DENIED", "RESTRICTED", "DENIED", "CORRUPT", "BYTES_VERIFIED", "DENIED"]);
    }
    assert.equal(packet.history.length, 0);
    assert.equal(packet.rows.length, 59);
    if (profile === "marketplaceSourceEnvironment") {
      assert.equal(packet.sources.length, 3);
      assert.ok(packet.sources.every(s => s.status === "AWAITING_AUTHORIZED_SOURCE" && !s.attempted));
      assert.equal(packet.sourceHistory.length, 1);
      assert.ok(packet.rows.every(r => r.acquisitionState && r.next && !r.received));
    }
    if (["marketplaceTrustEnvironment", "marketplaceSourceEnvironment", "marketplaceInputEnvironment", "marketplaceRuntimeEnvironment", "marketplaceIndependentEnvironment", "marketplaceRevenueEnvironment", "marketplaceOnboardingEnvironment","marketplaceDeveloperEnvironment","marketplaceAcceptanceEnvironment","marketplacePrivateGateEnvironment","marketplaceActivationEnvironment","marketplaceOperationalEnvironment","marketplaceQualificationEnvironment"].includes(profile)) {
      assert.equal(packet.origin, "MAX-ACADEMY");
      assert.equal(packet.authorizations.length, 0);
      assert.equal(packet.rows.find(r => r.id === "owner:custody").resolution, "awaiting custodian");
    }
    assert.equal(packet.rows.filter(r => r.gate).length, 45);
    assert.ok(packet.rows.every(r => ["pending", "blocked"].includes(r.status)));
    assert.equal((await post({ ...resume, response: { approved: true } })).status, 400);
    const { publicKey, privateKey } = generateKeyPairSync("ed25519");
    const decision = { scope: packet.scope, request: "origin", issuer: "fixture-origin", subject: "fixture-output",
      action: "accept", source: "fixture", digest: packet.digest, provenance: "fixture-assertion", reason: "fixture",
      destination: "private", from: Date.now(), until: Date.now() + 60000, previous: "none", parents: [], synthetic: true };
    const signature = sign(null, Buffer.from("max-mii-authority:v1:" + JSON.stringify(decision, Object.keys(decision).sort())), privateKey).toString("base64");
    const command = { ...resume, response: { decision, signature } };
    assert.equal((await post(command)).status, 400);
    const pin = { scope: packet.scope, request: "origin", issuer: decision.issuer, role: "origin",
      publicKey: publicKey.export({ format: "der", type: "spki" }).subarray(-32).toString("base64"),
      from: 1, until: decision.until, revoked: false, synthetic: true };
    await writeFile(file, JSON.stringify([pin]));
    const forged = structuredClone(command);
    forged.response.decision.reason = "edited";
    assert.equal((await post(forged)).status, 400);
    if (profile === "marketplaceInputEnvironment" || runtime) {
      await portal.prepare(`CREATE TRIGGER interrupt_verdict BEFORE INSERT ON access_audit
        WHEN NEW.action LIKE 'mii.snapshots.v1.intake:%' AND json_extract(NEW.resource,'$.state')='synthetic'
        BEGIN SELECT RAISE(ABORT,'test'); END`).run();
      assert.equal((await post(command)).status, 503);
      await portal.prepare("DROP TRIGGER interrupt_verdict").run();
      const interrupted = (await post(resume)).run;
      assert.equal(interrupted.id, id);
      assert.equal(interrupted.acquisition[0].history.length, 0);
      assert.ok(interrupted.acquisition[0].submissions.some(e => e.state === "under-review"));
    }
    await portal.prepare(`CREATE TRIGGER interrupt_resume BEFORE INSERT ON access_audit
      WHEN NEW.action LIKE 'mii.snapshots.v1.step:%' BEGIN SELECT RAISE(ABORT,'test'); END`).run();
    assert.equal((await post(command)).status, 503);
    await portal.prepare("DROP TRIGGER interrupt_resume").run();
    const replay = await post(command);
    assert.equal(replay.run.id, id);
    const [updated] = replay.run.acquisition;
    assert.equal(updated.history.length, 1);
    if (profile === "marketplaceInputEnvironment" || runtime) {
      assert.equal(updated.inputs.inputs.length, 59);
      assert.equal(updated.inputs.requirements.length, 8);
      assert.ok(updated.inputs.requirements.every(r => !r.readyForAssessment && r.outstanding.length));
      assert.equal(updated.inputs.manifests.length, 6);
      assert.equal(updated.inputs.gates.length, 9);
      assert.ok(updated.inputs.inputs.every(i => i.gates.length && i.next && !i.readyForDecision));
      assert.ok(updated.inputs.inputs.find(i => i.id === "rights:review").missing.includes("rights:custody"));
      assert.ok(updated.inputs.inputs.find(i => i.id === "inventory").independent);
      assert.ok(updated.submissions.some(e => e.state === "quarantined"));
      assert.ok(updated.submissions.some(e => e.state === "rejected"));
      assert.equal(updated.submissions.filter(e => e.state === "synthetic").length, 1);
      assert.ok(updated.sources.every(s => Object.keys(s.stages).length === 9 && !s.connected));
    }
    assert.equal(updated.sourceHistory.length, 1);
    assert.equal(updated.rows.find(r => r.id === "origin").status, "synthetic");
    assert.equal(updated.rows.find(r => r.id === "factory").status, "pending");
    assert.ok(updated.gates.every(g => g.verification === "unverified"));
    if (["marketplaceTrustEnvironment", "marketplaceSourceEnvironment", "marketplaceInputEnvironment", "marketplaceRuntimeEnvironment", "marketplaceIndependentEnvironment", "marketplaceRevenueEnvironment", "marketplaceOnboardingEnvironment","marketplaceDeveloperEnvironment","marketplaceAcceptanceEnvironment","marketplacePrivateGateEnvironment","marketplaceActivationEnvironment","marketplaceOperationalEnvironment","marketplaceQualificationEnvironment"].includes(profile)) {
      const pins = [pin];
      const keys = new Map();
      let current = updated;
      for (const step of ["custody", "delegate", "access", "evidence", "review"]) {
        const request = "rights:" + step;
        const { issuerRole: role, parents } = current.rows.find(r => r.id === request);
        if (!keys.has(role)) keys.set(role, generateKeyPairSync("ed25519"));
        const key = keys.get(role);
        pins.push({ ...pin, request, role, issuer: role, qualification: {
          ref: "fixture", reviewer: "reviewer", role: "policy-review", expiresAt: pin.until, independent: true },
          publicKey: key.publicKey.export({ format: "der", type: "spki" }).subarray(-32).toString("base64") });
        await writeFile(file, JSON.stringify(pins));
        const d = { ...decision, issuer: role, request, parents, from: Date.now(),
          subject: step === "custody" ? "custodian" : "reviewer", provenance: "fixture-" + step };
        const bytes = Buffer.from("max-mii-authority:v1:" + JSON.stringify(d, Object.keys(d).sort()));
        const payload = { ...resume, response: { decision: d, signature: sign(null, bytes, key.privateKey).toString("base64") } };
        if (step === "evidence") {
          await portal.prepare(`CREATE TRIGGER interrupt_evidence BEFORE INSERT ON access_audit
            WHEN NEW.action LIKE 'mii.snapshots.v1.step:%' BEGIN SELECT RAISE(ABORT,'test'); END`).run();
          assert.equal((await post(payload)).status, 503);
          await portal.prepare("DROP TRIGGER interrupt_evidence").run();
        }
        const restored = await post(payload);
        assert.equal(restored.run.id, id);
        current = restored.run.acquisition[0];
        assert.equal(current.history.filter(e => e.decision.request === request).length, 1);
      }
      assert.equal(current.history.length, 6);
      if (profile === "marketplaceInputEnvironment" || runtime) {
        const evidence = current.submissions.filter(e => e.request === "rights:evidence");
        assert.deepEqual(evidence.map(e => e.state), ["synthetic", "under-review", "received"]);
        assert.equal(new Set(evidence.map(e => e.digest)).size, 1);
        assert.equal(current.sourceHistory.length, 1);
      }
      assert.equal(current.authorizations.length, 0);
      assert.equal(current.gates.find(g => g.gate === "rights").review, "synthetic");
      assert.ok(current.gates.every(g => g.verification === "unverified"));
    }
    await writeFile(file, JSON.stringify([{ ...pin, revoked: true }]));
    const latest = (await post(resume)).run.acquisition[0];
    assert.equal(latest.rows.find(r => r.id === "factory").status, "blocked");
  }
  assert.equal(await accounts(market), 1);
  const staffIsolated = async db => {
    if (!split) return assert.equal(await accounts(db), 0);
    assert.equal(await db.prepare("SELECT count(*) n FROM sqlite_schema WHERE name IN ('customer_accounts','customer_sessions','marketplace_orders','customer_library','chess_reviews')").first("n"), 0);
  };
  await staffIsolated(portal);
  assert.equal(await market.prepare("SELECT count(*) n FROM customer_sessions").first("n"), 0);
  for (const db of split ? [market] : [portal, market]) for (const table of ["marketplace_orders", "marketplace_releases", "marketplace_listing_revisions"])
    assert.equal(await db.prepare("SELECT count(*) n FROM " + table).first("n"), 0);
  const repeated = await post(resume);
  assert.equal(repeated.run.id, id);
  assert.equal(await portal.prepare("SELECT count(*) n FROM access_audit WHERE action=? AND status=200")
    .bind("mii.snapshots.v1.step:" + id).first("n"), satisfied);
  assert.equal(await accounts(market), 1);
  if (runtime) {
    const proof = results["hosting-boundary"].runtimeProof;
    if (split) {
      assert.ok(proof.domains.hosted.production.some(e => e.kind === "storage" && e.state === "shared"));
      assert.ok(proof.domains.hosted.staging.some(e => e.kind === "service" && e.state === "no declared path"));
      assert.equal(await market.prepare("SELECT count(*) n FROM sqlite_schema WHERE name IN ('products','staff_sessions','factory_runs')").first("n"), 0);
      assert.equal((await mf.dispatchFetch("http://localhost/api/marketplace/operations", { headers: { Authorization: "Bearer dev-bypass" } })).status, 200);
      assert.equal((await mf.dispatchFetch("http://localhost/api/marketplace/opportunities", { headers: { Authorization: "Bearer dev-bypass" } })).status, 503);
    }
    assert.equal(proof.benchmark.requests, 16);
    assert.equal(proof.checks.productionDatabaseSeparate, false);
    assert.equal(proof.checks.stagingServiceSeparate, true);
    assert.equal(run.acquisition[0].readiness.length, 2);
    assert.ok(run.acquisition[0].readiness.every(r => !r.hostedVerified && !r.productionReady &&
      r.capacity === "CAPACITY_NOT_VERIFIED"));
    await mf.dispose();
    mf = undefined;
    const started = Date.now();
    const manifest = async root => {
      const entries = await readdir(root, { recursive: true, withFileTypes: true });
      const digests = {};
      for (const entry of entries.filter(e => e.isFile())) {
        const path = entry.parentPath + "/" + entry.name;
        digests[path.slice(root.length)] = createHash("sha256").update(await readFile(path)).digest("hex");
      }
      return digests;
    };
    const expected = await manifest(data);
    assert.ok(Object.keys(expected).length >= 2);
    const backup = folder + "/backup";
    await cp(data, backup, { recursive: true });
    const restore = async (from, to) => {
      assert.deepEqual(await manifest(from), expected);
      await cp(from, to, { recursive: true });
      assert.deepEqual(await manifest(to), expected);
    };
    await cp(backup, folder + "/bad", { recursive: true });
    await writeFile(folder + "/bad" + Object.keys(expected)[0], "corrupted");
    await assert.rejects(restore(folder + "/bad", folder + "/invalid"), {code: "ERR_ASSERTION"});
    await restore(backup, folder + "/restored");
    mf = await createPreview(true, 0, undefined, file, folder + "/restored", split);
    const restored = await post(resume);
    assert.equal(restored.run.id, id);
    assert.deepEqual(restored.run.graph.find(n => n.requirement.id === "hosting-boundary").result.runtimeProof, proof);
    assert.deepEqual(restored.run.acquisition[0].history, repeated.run.acquisition[0].history);
    const staff = await mf.getD1Database("DB", "portal");
    assert.equal(await staff.prepare("SELECT count(*) n FROM access_audit WHERE action=? AND status=200")
      .bind("mii.snapshots.v1.step:" + id).first("n"), satisfied);
    await staffIsolated(staff);
    assert.equal(await accounts(await mf.getD1Database(split ? "MARKETPLACE_DB" : "DB", "market")), 1);
    console.log({ synthetic: true, id, restoredMs: Date.now() - started, satisfied, backupFiles: Object.keys(expected).length });
  }
});

test("standalone Marketplace serves disposable samples without any Portal Worker or database", async t => {
  const preview = await createPreview(false, 0);
  t.after(() => preview.dispose());
  const response = await preview.dispatchFetch("http://localhost/api/products");
  assert.equal(response.status, 200);
  assert.ok((await response.json()).items.length > 0);
  assert.equal((await preview.dispatchFetch("http://localhost/api/mii")).status, 404);
  const store = await preview.getD1Database("MARKETPLACE_DB", "market");
  assert.equal(await store.prepare("SELECT count(*) n FROM sqlite_schema WHERE name IN ('staff_sessions','products','factory_runs','security_audit')").first("n"), 0);
});
