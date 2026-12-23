import { expect, it } from "vitest";
import { runEscalationWorker } from "../../../services/security/escalation-worker.js";
import { assign, complete, fixture, qualify, read, service } from "./synthetic-institution.js";

// WP-008: synthetic operations only. No Portal session, scheduler or delivery channel.
const status = { action: "status" } as const;

it("O1 scopes status to the current institutional mandate without disclosing job data", async () => {
  const { run, approve, apply, decisions } = fixture();
  await run(0, qualify);
  await run(1, assign);
  const handle = approve(2, status);
  expect(await apply(handle, 2, status)).toEqual({ ok: true, phase: "qualified", revision: 2, count: 1 });
  expect(await apply(handle, 2, read)).toEqual({ ok: false, error: "denied" });
  expect(await run(2, status, { institution: "archive" })).toEqual({ ok: false, error: "denied" });
  expect(await run(2, status, { principal: service })).toEqual({ ok: false, error: "denied" });
  expect(await run(2, read, { principal: service })).toEqual({ ok: false, error: "denied" });
  decisions.delete(handle);
  expect(await apply(handle, 2, status)).toEqual({ ok: false, error: "denied" });
});

it("O2 counts retained completions against capacity and preserves the original result on refusal", async () => {
  const { run, events } = fixture();
  await run(0, qualify);
  await run(1, assign);
  await run(2, complete, { principal: service });
  expect(await run(3, { ...assign, job: "next-job" })).toEqual({ ok: false, error: "capacity" });
  expect(events.at(-1)).toMatchObject({ action: "assign", outcome: "capacity", revision: 3 });
  expect(await run(3, status)).toMatchObject({ count: 1, revision: 3 });
  expect(await run(3, read)).toMatchObject({ record: { output: complete.output } });
});

it("O3 preserves state across an incompatible provider change until the prior offer returns", async () => {
  const { host, run, events } = fixture();
  await run(0, qualify);
  await run(1, assign);
  const original = host.offers;
  host.offers = (scope) => ({
    contractId: original(scope).contractId,
    versions: [{ version: { major: 2, minor: 0, patch: 0 } }],
  });
  expect(await run(2, complete, { principal: service })).toEqual({ ok: false, error: "incompatible" });
  expect(events.at(-1)).toMatchObject({ action: "complete", outcome: "incompatible", revision: 2 });
  expect(await run(2, status)).toMatchObject({ phase: "qualified", revision: 2 });
  host.offers = original;
  expect(await run(2, read)).toMatchObject({ record: { output: null } });
  expect(await run(2, complete, { principal: service })).toMatchObject({ ok: true, revision: 3 });
});

it("O4 distinguishes failed escalation writes from queued work without sending notifications", async () => {
  const now = new Date("2026-01-01T00:00:00Z");
  const queued: string[] = [];
  const repository = {
    listOpen: async () =>
      ["first", "second"].map((id) => ({
        id,
        category: "permission_denied",
        status: "open",
        severity: "critical",
        createdAt: now.toISOString(),
      })),
    createOnce: async ({ alertId }: { alertId: string }) => {
      if (alertId === "first") throw new Error("fixture write failure");
      queued.push(alertId);
      return true;
    },
  };
  // Zero is an injected test value, never a production policy or service target.
  const policy = { permission_denied: { escalateAfterMinutes: 0 } };
  expect(await runEscalationWorker(repository, policy, now)).toEqual({ created: 1, errors: 1 });
  expect(queued).toEqual(["second"]);
});
