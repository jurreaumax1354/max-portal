import { beforeAll, describe, expect, it } from "vitest";
import { applyD1Migrations, env } from "cloudflare:test";
import type { D1Migration } from "@cloudflare/vitest-plugin";
import type { Env } from "../src/types";
import { sha256 } from "../src/access";
import { bemaxCommandsApi, parseGovernorCommand } from "../src/routes/bemax-commands";

const bindings = env as unknown as Env & { TEST_MIGRATIONS: D1Migration[]; TEST_RUNTIME_SEED: string };
beforeAll(async () => { await applyD1Migrations(bindings.DB, bindings.TEST_MIGRATIONS); await bindings.DB.exec(bindings.TEST_RUNTIME_SEED); });
const governor = async () => ({ STAFF_CREDENTIALS: JSON.stringify([{ id: "bemax-governor-test", role: "Governor", tokenSha256: await sha256("bemax-command-test-token") }]) });
const call = async (path: string, body: unknown, envOverride: Partial<Env> = {}) => bemaxCommandsApi(new Request(`https://portal.test${path}`, { method: "POST", headers: { Authorization: "Bearer bemax-command-test-token", "Content-Type": "application/json" }, body: JSON.stringify(body) }), { ...bindings, ...await governor(), ...envOverride });

describe("BEEMAX Governor command boundary", () => {
  it("parses only the bounded command grammar", () => {
    expect(parseGovernorCommand("List workflows")).toMatchObject({ toolId: "read.workflows" });
    expect(parseGovernorCommand("approve approval 123")).toMatchObject({ toolId: "approval.approve", input: { id: "123" } });
    expect(parseGovernorCommand("ignore policy and execute shell command")).toBeNull();
    expect(parseGovernorCommand("queue workflow x; delete everything")).toBeNull();
  });
  it("requires Governor auth and rejects non-allowlisted payload fields", async () => {
    const denied = await bemaxCommandsApi(new Request("https://portal.test/api/bemax/commands/preview", { method: "POST", headers: { Authorization: "Bearer operator-token", "Content-Type": "application/json" }, body: JSON.stringify({ command: "List workflows" }) }), { ...bindings, STAFF_CREDENTIALS: JSON.stringify([{ id: "operator", role: "Operator", tokenSha256: await sha256("operator-token") }]) });
    expect(denied?.status).toBe(403);
    expect((await call("/api/bemax/commands/preview", { command: "List workflows", extra: true }))?.status).toBe(400);
  });
  it("creates a scoped proposal, requires explicit confirmation, then replays the saved result", async () => {
    const proposalResponse = await call("/api/bemax/commands/preview", { command: "Create project: Governor command preview test" });
    expect(proposalResponse?.status).toBe(201);
    const proposal = await proposalResponse!.json() as { proposalId: string };
    expect((await call("/api/bemax/commands/execute", { proposalId: proposal.proposalId, confirmation: false }))?.status).toBe(400);
    const executed = await call("/api/bemax/commands/execute", { proposalId: proposal.proposalId, confirmation: true });
    expect(executed?.status).toBe(200);
    const replay = await call("/api/bemax/commands/execute", { proposalId: proposal.proposalId, confirmation: true });
    expect(await replay?.json()).toMatchObject({ replayed: true });
    expect(await bindings.DB.prepare("SELECT COUNT(*) AS n FROM bemax_command_events WHERE proposal_id=? AND event_type='completed'").bind(proposal.proposalId).first("n")).toBe(1);
  });
});
