import { applyD1Migrations, env } from "cloudflare:test";
import type { D1Migration } from "@cloudflare/vitest-plugin";
import { beforeEach, describe, expect, it } from "vitest";
const bindings = env as unknown as { DB: D1Database; OTHER_DB: D1Database; TEST_MIGRATIONS: D1Migration[]; TEST_ROLLBACKS: Record<string, string> };
beforeEach(async () => { await applyD1Migrations(bindings.DB, bindings.TEST_MIGRATIONS); });
const exists = async (name: string) => !!await bindings.DB.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name=?").bind(name).first();
describe("guarded D1 rollbacks", () => {
  it("refuses to roll back a sequential MAX-LAYER project", async () => {
    const now = new Date().toISOString();
    await bindings.DB.prepare(`INSERT INTO orchestration_projects
      (id,name,module,status,actor,correlation_id,request_key,request_hash,created_at,updated_at)
      VALUES('sequential-test','Test','max-media','queued','governor','test','sequential-key','hash',?,?)`).bind(now,now).run();
    await bindings.DB.prepare("INSERT INTO max_layer_sequential_projects VALUES('sequential-test')").run();
    await expect(bindings.DB.exec(bindings.TEST_ROLLBACKS["0050_max_layer_sequential_workflows"]!)).rejects.toThrow(/CHECK/);
    expect(await bindings.DB.prepare("SELECT project_id FROM max_layer_sequential_projects WHERE project_id='sequential-test'").first()).not.toBeNull();
    await bindings.DB.prepare("DELETE FROM max_layer_sequential_projects WHERE project_id='sequential-test'").run();
    await bindings.DB.prepare("DELETE FROM orchestration_events WHERE project_id='sequential-test'").run();
    await bindings.DB.prepare("DELETE FROM orchestration_projects WHERE id='sequential-test'").run();
  });
  it("preserves BEEMAX command proposals and events before rolling back an empty schema", async () => {
    await bindings.DB.prepare(`INSERT INTO bemax_command_proposals(id,actor_id,tool_id,input_json,input_hash,snapshot_json,status,expires_at,created_at,updated_at)
      VALUES('rollback-command','governor','tool','{}','hash','{}','pending','2099-01-01','2026-01-01','2026-01-01')`).run();
    await expect(bindings.DB.exec(bindings.TEST_ROLLBACKS["0042_bemax_governor_commands"]!)).rejects.toThrow(/CHECK/);
    await bindings.DB.prepare("DELETE FROM bemax_command_proposals WHERE id='rollback-command'").run();
    await bindings.DB.prepare(`INSERT INTO bemax_command_events(id,actor_id,tool_id,event_type,details_json,created_at)
      VALUES('rollback-event','governor','tool','test','{}','2026-01-01')`).run();
    await expect(bindings.DB.exec(bindings.TEST_ROLLBACKS["0042_bemax_governor_commands"]!)).rejects.toThrow(/CHECK/);
    expect(await exists("bemax_command_events")).toBe(true);
    await bindings.DB.prepare("DELETE FROM bemax_command_events WHERE id='rollback-event'").run();
    await bindings.DB.exec(bindings.TEST_ROLLBACKS["0042_bemax_governor_commands"]!);
    expect(await exists("bemax_command_proposals")).toBe(false);
    expect(await exists("bemax_command_events")).toBe(false);
    await applyD1Migrations(bindings.DB, bindings.TEST_MIGRATIONS);
    expect(await exists("bemax_command_proposals")).toBe(true);
    expect(await exists("bemax_command_events")).toBe(true);
  });
  it("refuses to discard seller submissions and review history", async () => {
    await bindings.DB.exec(bindings.TEST_ROLLBACKS["0059_marketplace_publications"]!);
    await bindings.DB.prepare("INSERT INTO customer_accounts(id,identity_subject,name) VALUES('rollback-seller','rollback-subject','Seller')").run();
    await bindings.DB.prepare(`INSERT INTO marketplace_seller_submissions(id,customer_id,request_key,request_hash,title,summary,category,price_minor,currency,file_name,file_bytes,content_sha256,content_base64,rights_confirmed)
      VALUES('rollback-submission','rollback-seller','request-key','hash','Title','Summary','art',0,'USD','test.txt',1,'hash','eA==',1)`).run();
    await expect(bindings.DB.exec(bindings.TEST_ROLLBACKS["0036_marketplace_seller_submissions"]!)).rejects.toThrow(/CHECK constraint failed/);
    expect(await bindings.DB.prepare("SELECT id FROM marketplace_seller_submissions WHERE id='rollback-submission'").first()).not.toBeNull();
    await bindings.DB.prepare("DELETE FROM marketplace_seller_submission_events WHERE submission_id='rollback-submission'").run();
    await bindings.DB.prepare("DELETE FROM marketplace_seller_submissions WHERE id='rollback-submission'").run();
    await bindings.DB.prepare("DELETE FROM customer_accounts WHERE id='rollback-seller'").run();
  });
  it("refuses to discard ICV registrations or audit history", async () => {
    const now = new Date().toISOString();
    await bindings.DB.prepare("INSERT INTO icv_registry(id,name,role,domain,status,updated_by,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?)")
      .bind("icv-rollback", "Test", "research", "global", "inactive", "governor", now, now).run();
    await expect(bindings.DB.exec(bindings.TEST_ROLLBACKS["0024_icv_registry_foundation"]!)).rejects.toThrow(/CHECK/);
    expect(await exists("icv_registry")).toBe(true);
    expect((await bindings.DB.prepare("SELECT COUNT(*) AS count FROM icv_lifecycle_events").first<{ count: number }>())?.count).toBe(1);
    await bindings.DB.prepare("DELETE FROM icv_lifecycle_events WHERE icv_id=?").bind("icv-rollback").run();
    await bindings.DB.prepare("DELETE FROM icv_registry WHERE id=?").bind("icv-rollback").run();
    await bindings.DB.prepare("INSERT INTO security_audit(id,event_type,created_at) VALUES(?,?,?)").bind("audit-test", "auth_failure", now).run();
    await expect(bindings.DB.exec(bindings.TEST_ROLLBACKS["0022_security_audit"]!)).rejects.toThrow(/CHECK/);
    expect((await bindings.DB.prepare("SELECT COUNT(*) AS count FROM security_audit").first<{ count: number }>())?.count).toBe(1);
    await bindings.DB.prepare("DELETE FROM security_audit WHERE id=?").bind("audit-test").run();
    await bindings.DB.prepare(`INSERT INTO workflows(workflow_id,name,module_name,status,progress,correlation_id,created_by,created_at,updated_at,updated_by,revision,payload)
      VALUES(?,?,?,?,?,?,?,?,?,?,?,?)`).bind("wf-rollback", "Test", "test", "draft", 0, "corr", "governor", now, now, "governor", 1, "{}").run();
    await expect(bindings.DB.exec(bindings.TEST_ROLLBACKS["0021_workflow_history"]!)).rejects.toThrow(/CHECK/);
    expect((await bindings.DB.prepare("SELECT COUNT(*) AS count FROM workflow_history").first<{ count: number }>())?.count).toBe(1);
    await bindings.DB.prepare("DELETE FROM workflow_history WHERE workflow_id=?").bind("wf-rollback").run();
    await bindings.DB.prepare("DELETE FROM workflows WHERE workflow_id=?").bind("wf-rollback").run();
  });
  it("protects stored MAX-LAYER ideas and can reapply an empty migration", async () => {
    const now = new Date().toISOString();
    await bindings.DB.prepare(`INSERT INTO orchestration_projects
      (id,name,module,status,actor,correlation_id,request_key,request_hash,created_at,updated_at)
      VALUES('layer-test','Test','max-media','queued','governor','test','test-key','hash',?,?)`).bind(now,now).run();
    await bindings.DB.prepare("INSERT INTO orchestration_max_layer VALUES('layer-test','max-layer-discovery-v1','Synthetic idea','auto')").run();
    await expect(bindings.DB.exec(bindings.TEST_ROLLBACKS["0048_max_layer_discovery"]!)).rejects.toThrow(/CHECK/);
    expect(await exists("orchestration_max_layer")).toBe(true);
    await bindings.DB.prepare("DELETE FROM orchestration_max_layer WHERE project_id='layer-test'").run();
    await bindings.DB.prepare("DELETE FROM orchestration_events WHERE project_id='layer-test'").run();
    await bindings.DB.prepare("DELETE FROM orchestration_projects WHERE id='layer-test'").run();
    await bindings.DB.exec(bindings.TEST_ROLLBACKS["0048_max_layer_discovery"]!);
    expect(await exists("orchestration_max_layer")).toBe(false);
    await applyD1Migrations(bindings.DB, bindings.TEST_MIGRATIONS);
    expect(await exists("orchestration_max_layer")).toBe(true);
  });
  it("preserves conversation project links and reapplies an empty link migration", async () => {
    const now = new Date().toISOString();
    await bindings.DB.prepare(`INSERT INTO orchestration_projects
      (id,name,module,status,actor,correlation_id,request_key,request_hash,created_at,updated_at)
      VALUES('link-project','Test','max-media','queued','governor','test','link-key','hash',?,?)`).bind(now,now).run();
    await bindings.DB.prepare("INSERT INTO orchestration_max_layer VALUES('link-project','max-layer-discovery-v1','Synthetic idea','auto')").run();
    await bindings.DB.prepare("INSERT INTO bemax_conversations VALUES('link-chat','governor','Test',?,?)").bind(now,now).run();
    await bindings.DB.prepare("INSERT INTO bemax_conversation_projects VALUES('link-project','link-chat')").run();
    await expect(bindings.DB.exec(bindings.TEST_ROLLBACKS["0049_bemax_conversation_projects"]!)).rejects.toThrow(/CHECK/);
    expect(await bindings.DB.prepare("SELECT conversation_id FROM bemax_conversation_projects WHERE project_id='link-project'").first()).toEqual({conversation_id:"link-chat"});
    await bindings.DB.prepare("DELETE FROM bemax_conversation_projects WHERE project_id='link-project'").run();
    await bindings.DB.exec(bindings.TEST_ROLLBACKS["0049_bemax_conversation_projects"]!);
    expect(await exists("bemax_conversation_projects")).toBe(false);
    expect(await bindings.DB.prepare("SELECT id FROM bemax_conversations WHERE id='link-chat'").first()).not.toBeNull();
    await bindings.DB.prepare("DELETE FROM orchestration_max_layer WHERE project_id='link-project'").run();
    await bindings.DB.prepare("DELETE FROM orchestration_events WHERE project_id='link-project'").run();
    await bindings.DB.prepare("DELETE FROM orchestration_projects WHERE id='link-project'").run();
    await bindings.DB.prepare("DELETE FROM bemax_conversations WHERE id='link-chat'").run();
    await applyD1Migrations(bindings.DB, bindings.TEST_MIGRATIONS);
    expect(await exists("bemax_conversation_projects")).toBe(true);
  });
  it("keeps the publication schema and migration ledger when listing and enquiry history exist", async () => {
    const db = bindings.OTHER_DB;
    await applyD1Migrations(db, bindings.TEST_MIGRATIONS);
    const down = bindings.TEST_ROLLBACKS["0059_marketplace_publications"]!;
    await db.batch([
      db.prepare("INSERT INTO customer_accounts(id,identity_subject,name) VALUES('listing-reviewer','listing-subject','Fixture')"),
      db.prepare(`INSERT INTO marketplace_listing_revisions(listing_id,revision,source,submission_id,title,summary,
        category,price_minor,currency,attribution,source_digest,media_id,media_digest,derivative,publisher)
        VALUES('listing',1,'seller','sample','Sample','Summary','course',10,'USD','Seller','digest','media','digest',x'01','governor')`),
      db.prepare(`INSERT INTO marketplace_opportunities(id,customer_id,listing_id,revision,request_key,submission,team,created_at)
        VALUES('enquiry','listing-reviewer','listing',1,'fixture','{}','MAX-COMMERCE','2026-12-20')`),
    ]);
    await expect(db.exec(down)).rejects.toThrow(/CHECK constraint failed/);
    expect(await db.prepare("SELECT count(*) AS n FROM marketplace_listing_events").first("n")).toBe(1);
    expect(await db.prepare("SELECT count(*) AS n FROM marketplace_opportunity_activity").first("n")).toBe(1);
    expect(await db.prepare("SELECT name FROM d1_migrations WHERE name='0059_marketplace_publications.sql'").first()).not.toBeNull();
    await db.prepare("SELECT * FROM marketplace_current_listings").all();
  });

  it("rejects out-of-order submission rollbacks while the publication view depends on them", async () => {
    for (const key of ["0036_marketplace_seller_submissions", "0051_marketplace_owner_submissions"]) {
      await expect(bindings.DB.exec(bindings.TEST_ROLLBACKS[key]!)).rejects.toThrow(/CHECK constraint failed/);
    }
    await bindings.DB.prepare("SELECT * FROM marketplace_current_listings").all();
  });

  it("removes empty new tables in reverse migration order", async () => {
    await bindings.DB.exec(bindings.TEST_ROLLBACKS["0059_marketplace_publications"]!);
    expect(await exists("marketplace_listing_revisions")).toBe(false);
    expect(await bindings.DB.prepare("SELECT name FROM sqlite_master WHERE name='marketplace_current_listings'").first()).toBeNull();
    expect(await bindings.DB.prepare("SELECT name FROM d1_migrations WHERE name='0059_marketplace_publications.sql'").first()).toBeNull();
    await bindings.DB.exec(bindings.TEST_ROLLBACKS["0052_research_assignment_revocation_reconciliation"]!);
    await bindings.DB.exec(bindings.TEST_ROLLBACKS["0050_max_layer_sequential_workflows"]!);
    await bindings.DB.exec(bindings.TEST_ROLLBACKS["0049_bemax_conversation_projects"]!);
    await bindings.DB.exec(bindings.TEST_ROLLBACKS["0048_max_layer_discovery"]!);
    await bindings.DB.exec(bindings.TEST_ROLLBACKS["0041_chess_reviews"]!);
    expect(await exists("chess_reviews")).toBe(false);
    await bindings.DB.exec(bindings.TEST_ROLLBACKS["0040_project_factory_handoff"]!);
    expect(await exists("project_factory_handoffs")).toBe(false);
    await bindings.DB.exec(bindings.TEST_ROLLBACKS["0036_marketplace_seller_submissions"]!);
    expect(await exists("marketplace_seller_submissions")).toBe(false);
    await bindings.DB.exec(bindings.TEST_ROLLBACKS["0035_project_icv_executor"]!);
    expect(await exists("project_icv_operations")).toBe(false);
    await bindings.DB.exec(bindings.TEST_ROLLBACKS["0034_project_orchestration"]!);
    expect(await exists("orchestration_projects")).toBe(false);
    await bindings.DB.exec(bindings.TEST_ROLLBACKS["0033_research_startup"]!);
    await bindings.DB.exec(bindings.TEST_ROLLBACKS["0032_research_execution_leases"]!);
    const leaseColumns = await bindings.DB.prepare("PRAGMA table_info(research_executions)").all<{ name: string }>();
    expect(leaseColumns.results.map((column) => column.name)).not.toContain("lease_owner");
    await bindings.DB.exec(bindings.TEST_ROLLBACKS["0031_research_orchestration"]!);
    expect(await exists("research_orchestration_jobs")).toBe(false);
    await bindings.DB.exec(bindings.TEST_ROLLBACKS["0030_runtime_observability"]!);
    expect(await exists("runtime_event_metadata")).toBe(false);
    await bindings.DB.exec(bindings.TEST_ROLLBACKS["0029_capability_registry"]!);
    expect(await exists("capability_registry")).toBe(false);
    await bindings.DB.exec(bindings.TEST_ROLLBACKS["0028_staff_sessions"]!);
    for (const table of ["staff_sessions", "staff_refresh_tokens", "staff_refresh_rotations", "staff_refresh_replays", "staff_revocations", "staff_login_attempts"]) expect(await exists(table)).toBe(false);
    await bindings.DB.exec(bindings.TEST_ROLLBACKS["0027_demonstration_completion"]!);
    await bindings.DB.exec(bindings.TEST_ROLLBACKS["0026_research_runtime"]!);
    for (const table of ["research_resolutions", "research_acceptances", "research_assignment_slots", "research_executions", "workflow_results", "research_runtime_events"]) expect(await exists(table)).toBe(false);
    await bindings.DB.exec(bindings.TEST_ROLLBACKS["0025_icv_metadata_audit"]!);
    expect(await bindings.DB.prepare("SELECT name FROM sqlite_master WHERE type='trigger' AND name='icv_registry_metadata_audit'").first()).toBeNull();
    for (const [migration, tables] of [
      ["0024_icv_registry_foundation", ["icv_registry", "icv_lifecycle_events", "icv_assignments"]],
      ["0023_security_escalation_archive", ["security_escalations", "workflow_history_archive"]],
      ["0022_security_audit", ["security_alerts", "security_audit", "authorization_audit"]],
      ["0021_workflow_history", ["workflow_history", "workflows"]],
    ] as const) {
      for (const table of tables) expect(await exists(table)).toBe(true);
      await bindings.DB.exec(bindings.TEST_ROLLBACKS[migration]!);
      for (const table of tables) expect(await exists(table)).toBe(false);
    }
    await applyD1Migrations(bindings.DB, bindings.TEST_MIGRATIONS);
    const restoredColumns = await bindings.DB.prepare("PRAGMA table_info(research_executions)").all<{ name: string }>();
    expect(restoredColumns.results.map((column) => column.name)).toContain("lease_owner");
    for (const table of ["icv_registry", "icv_lifecycle_events", "icv_assignments", "security_escalations", "workflow_history_archive", "security_audit", "workflow_history", "research_resolutions", "research_acceptances", "research_assignment_slots", "research_executions", "workflow_results", "research_runtime_events", "runtime_event_metadata", "research_orchestration_jobs", "orchestration_projects", "orchestration_steps", "orchestration_dependencies", "orchestration_results", "orchestration_reviews", "orchestration_events", "orchestration_starts", "orchestration_cancellations", "orchestration_retries", "project_icv_operations", "project_factory_handoffs", "chess_reviews"]) expect(await exists(table)).toBe(true);
    for (const view of ["runtime_assignments", "runtime_results", "runtime_events"]) {
      expect(await bindings.DB.prepare("SELECT name FROM sqlite_master WHERE type='view' AND name=?").bind(view).first()).not.toBeNull();
    }
  });

  it("refuses to discard persisted project records", async () => {
    const now = new Date().toISOString();
    await bindings.DB.prepare(`INSERT INTO orchestration_projects(id,name,module,status,actor,correlation_id,request_key,request_hash,created_at,updated_at)
      VALUES('project-rollback','Test','max-sport','queued','governor','correlation','project-key','hash',?,?)`).bind(now,now).run();
    await expect(bindings.DB.exec(bindings.TEST_ROLLBACKS["0034_project_orchestration"]!)).rejects.toThrow(/CHECK/);
    expect(await exists("orchestration_projects")).toBe(true);
    expect(await bindings.DB.prepare("SELECT id FROM orchestration_projects WHERE id='project-rollback'").first()).not.toBeNull();
  });
  it("refuses to discard research runtime events", async () => {
    const now = new Date().toISOString();
    await bindings.DB.prepare(`INSERT INTO workflows(workflow_id,name,module_name,status,progress,correlation_id,created_by,created_at,updated_at,updated_by,revision,payload)
      VALUES(?,?,?,?,?,?,?,?,?,?,?,?)`).bind("runtime-rollback", "Test research", "max-sport", "draft", 0, "corr", "governor", now, now, "governor", 1, '{"type":"research"}').run();
    await expect(bindings.DB.exec(bindings.TEST_ROLLBACKS["0026_research_runtime"]!)).rejects.toThrow(/CHECK/);
    expect(await exists("research_runtime_events")).toBe(true);
    expect((await bindings.DB.prepare("SELECT COUNT(*) AS count FROM research_runtime_events WHERE workflow_id=?").bind("runtime-rollback").first<{ count: number }>())?.count).toBe(1);
  });
  it("refuses to discard workflow idempotency records", async () => {
    const now = new Date().toISOString();
    await bindings.DB.prepare(`INSERT INTO workflows(workflow_id,name,module_name,status,progress,correlation_id,created_by,created_at,updated_at,updated_by,revision,payload,request_id,request_hash)
      VALUES(?,?,?,?,?,?,?,?,?,?,1,?,?,?)`).bind("keyed-report", "Report", "max-sport", "draft", 0, "corr", "governor", now, now, "governor", "{}", "synthetic-key", "hash").run();
    await expect(bindings.DB.exec(bindings.TEST_ROLLBACKS["0026_research_runtime"]!)).rejects.toThrow(/CHECK/);
    expect(await bindings.DB.prepare("SELECT request_id FROM workflows WHERE workflow_id='keyed-report'").first()).toEqual({ request_id: "synthetic-key" });
  });
  it("refuses to discard active staff sessions", async () => {
    const now = Date.now();
    await bindings.DB.prepare("INSERT INTO staff_sessions(id,user_id,role,created_at,expires_at) VALUES(?,?,?,?,?)")
      .bind("synthetic-session", "governor", "Governor", now, now + 60000).run();
    await expect(bindings.DB.exec(bindings.TEST_ROLLBACKS["0028_staff_sessions"]!)).rejects.toThrow(/CHECK/);
    expect(await bindings.DB.prepare("SELECT id FROM staff_sessions WHERE id='synthetic-session'").first()).not.toBeNull();
  });

  it("refuses to discard a persisted orchestration job", async () => {
    const now = new Date().toISOString();
    await bindings.DB.prepare(`INSERT INTO workflows(workflow_id,name,module_name,status,progress,correlation_id,created_by,created_at,updated_at,updated_by,revision,payload)
      VALUES(?,?,?,?,?,?,?,?,?,?,1,?)`).bind("orchestration-rollback", "Test research", "max-sport", "queued", 0, "correlation", "governor", now, now, "governor", '{"type":"research"}').run();
    await bindings.DB.prepare(`INSERT INTO research_orchestration_jobs(id,workflow_id,actor,request_key,status,stage,next_attempt_at,created_at,updated_at)
      VALUES(?,?,?,?,'pending','resolve',?,?,?)`).bind("job-rollback", "orchestration-rollback", "governor", "request-key", now, now, now).run();
    await expect(bindings.DB.exec(bindings.TEST_ROLLBACKS["0033_research_startup"]!)).rejects.toThrow(/CHECK/);
    await expect(bindings.DB.exec(bindings.TEST_ROLLBACKS["0031_research_orchestration"]!)).rejects.toThrow(/CHECK/);
    expect(await bindings.DB.prepare("SELECT id FROM research_orchestration_jobs WHERE id='job-rollback'").first()).not.toBeNull();
  });

});

it("reapplies empty investigation storage and refuses to discard audit history", async () => {
  const down = bindings.TEST_ROLLBACKS["0057_sports_investigations"]!;
  await bindings.DB.exec(down);
  expect(await exists("sports_review_grants")).toBe(false);
  await applyD1Migrations(bindings.DB, bindings.TEST_MIGRATIONS);
  for (const name of ["sports_review_grants", "sports_review_audit", "sports_investigations"])
    expect(await exists(name)).toBe(true);
  await bindings.DB.prepare("INSERT INTO sports_review_audit(actor,action,status) VALUES ('fixture','catalog',200)").run();
  await expect(bindings.DB.exec(down)).rejects.toThrow(/CHECK/);
  expect(await bindings.DB.prepare("SELECT actor FROM sports_review_audit").first("actor")).toBe("fixture");
});
