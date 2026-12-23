import { expect, it } from "vitest";
import { localInstitution } from "../src/local-institution.js";
import { MAX_ECOSYSTEM_CONTRACT as core } from "../../../max-core/contracts/ecosystem.js";

import {
  fixture,
  scope,
  service,
  assign,
  complete,
  read,
  qualify,
  type Grant,
} from "./synthetic-institution.js";

it("quarantines new plans and requires exact compatibility, bounded references and capacity", async () => {
  const { host, run } = fixture();
  expect(() => localInstitution({ ...scope, maxJobs: Infinity }, host)).toThrow();
  expect(() => localInstitution({ ...scope, environment: "../peer", maxJobs: 1 }, host)).toThrow();
  expect(await run(0, assign)).toMatchObject({ error: "conflict" });
  const offers = host.offers;
  host.offers = () => ({ contractId: core.id, versions: [{ version: { ...core.version, patch: 1 } }] });
  expect(await run(0, qualify)).toMatchObject({ error: "incompatible" });
  host.offers = () => ({
    contractId: core.id,
    versions: [{ version: core.version, deprecation: { since: 1, sunset: 2 } }],
  });
  expect(await run(0, qualify)).toMatchObject({ error: "incompatible" });
  host.offers = offers;
  expect(await run(0, qualify)).toMatchObject({ phase: "qualified", revision: 1 });
  expect(await run(1, { ...assign, input: "asset/peer" })).toMatchObject({ error: "invalid" });
  expect(await run(1, assign)).toMatchObject({ count: 1 });
  expect(await run(2, assign)).toMatchObject({ error: "conflict" });
  expect(await run(2, { ...assign, job: "work-2" })).toMatchObject({ error: "capacity" });
});

it("requires both Portal permission and a current, exact institutional mandate", async () => {
  const { run, apply, approve, events } = fixture();
  expect(await apply({}, 0, qualify)).toMatchObject({ error: "denied" });
  for (const change of [
    { institution: "archive" },
    { environment: "other" },
    { service: "other" },
    { revoked: true },
    { expiresAt: 0 },
    { principal: service },
    { principal: { kind: "staff", identity: { id: "staff", role: "Operator" } } },
  ] satisfies Partial<Grant>[]) {
    expect(await run(0, qualify, change)).toMatchObject({ error: "denied" });
  }
  await run(0, qualify);
  expect(await apply(approve(1, assign), 1, { ...assign, input: "substitution" })).toMatchObject({
    error: "denied",
  });
  expect(events.at(-1)).toMatchObject({ actor: "operator-1", outcome: "denied", revision: 1 });
});

it("rejects a prior instance mandate even at the same revision", async () => {
  const { host, approve } = fixture();
  const replacement = localInstitution({ ...scope, instance: "shell-2", maxJobs: 1 }, host);
  expect(await replacement(approve(0, qualify), 0, qualify)).toMatchObject({ error: "denied" });
  expect(await replacement(approve(0, qualify, { instance: "shell-2" }), 0, qualify)).toMatchObject({
    revision: 1,
  });
});

it("separates identical local job IDs and rejects foreign reads and service commits", async () => {
  const { host, run, apply, approve, events } = fixture();
  const peer = localInstitution(
    { ...scope, institution: "archive", maxJobs: 1 },
    {
      ...host,
      qualification: (id) => ({ ...host.qualification(id)!, institution: "archive" }),
    },
  );
  await peer(approve(0, qualify, { institution: "archive" }), 0, qualify);
  await run(0, qualify);
  await run(1, assign);
  expect(await peer(approve(1, read), 1, read)).toMatchObject({ error: "denied" });
  expect(
    await peer(approve(1, { action: "status" }, { institution: "archive" }), 1, { action: "status" }),
  ).toMatchObject({ count: 0 });
  const other = { ...assign, input: "archive-asset" };
  const archive = { institution: "archive" };
  expect(await peer(approve(1, other, archive), 1, other)).toMatchObject({ count: 1 });
  expect(await peer(approve(2, read, archive), 2, read)).toMatchObject({ record: { input: other.input } });
  expect(await run(2, read)).toMatchObject({ record: { input: assign.input } });
  expect(await apply(approve(2, read, { institution: "archive" }), 2, read)).toMatchObject({
    error: "denied",
  });
  expect(await run(2, complete)).toMatchObject({ error: "denied" });
  expect(await run(2, complete, { principal: { kind: "service", id: "other" } })).toMatchObject({
    error: "denied",
  });
  expect(await run(2, complete, { principal: service })).toMatchObject({ revision: 3 });
  expect(await run(3, complete, { principal: service })).toMatchObject({ error: "conflict" });
  expect(await run(3, read)).toMatchObject({ record: { output: complete.output } });
  expect(JSON.stringify(events)).not.toContain(complete.output);
});

it("rechecks the registry, supervision, qualification and current authority on commit", async () => {
  const { run, proof, host, approve, apply, decisions } = fixture();
  await run(0, qualify);
  for (const change of [{ supervisor: "" }, { institution: "peer" }, { expiresAt: 0 }, { revoked: true }]) {
    host.qualification = () => ({ ...proof, ...change });
    expect(await run(1, assign)).toMatchObject({ error: "ineligible" });
  }
  host.qualification = () => proof;
  await run(1, assign);
  const handle = approve(2, complete, { principal: service });
  const pending = apply(handle, 2, complete);
  decisions.delete(handle);
  expect(await pending).toMatchObject({ error: "denied" });
  proof.revision = "q2";
  expect(await run(2, complete, { principal: service })).toMatchObject({ error: "ineligible" });
  proof.revision = "q1";
  host.registry.get = async (id) => ({ id, role: "research", status: "suspended" });
  expect(await run(2, complete, { principal: service })).toMatchObject({ error: "ineligible" });
  expect(await run(2, read)).toMatchObject({ record: { output: null } });
});

it("fences concurrent writes, drops pending work and never restores an old grant", async () => {
  const { run, approve, apply } = fixture();
  await run(0, qualify);
  const results = await Promise.all([run(1, assign), run(1, assign)]);
  expect(results.filter((r) => r.ok)).toHaveLength(1);
  const stale = approve(2, complete, { principal: service });
  await run(2, { action: "suspend" });
  expect(await run(3, read)).toMatchObject({ error: "conflict" });
  expect(await run(3, { action: "restore" })).toMatchObject({ phase: "quarantined", count: 0 });
  await run(4, qualify);
  await run(5, assign);
  expect(await apply(stale, 6, complete)).toMatchObject({ error: "denied" });
});

it("restores completed references stopped and fails closed if audit is unavailable", async () => {
  const { run, host } = fixture();
  const record = host.record;
  host.record = () => {
    throw new Error("offline");
  };
  expect(await run(0, qualify)).toEqual({ ok: false, error: "unavailable" });
  host.record = record;
  await run(0, qualify);
  await run(1, assign);
  await run(2, complete, { principal: service });
  await run(3, { action: "suspend" });
  expect(await run(4, { action: "restore" })).toMatchObject({ phase: "quarantined", count: 1 });
  expect(await run(5, read)).toMatchObject({ error: "conflict" });
  await run(5, qualify);
  expect(await run(6, read)).toMatchObject({ record: { input: assign.input, output: complete.output } });
  await run(6, { action: "suspend" });
  expect(await run(7, { action: "retire" })).toMatchObject({ phase: "retired" });
  expect(await run(8, { action: "restore" })).toMatchObject({ error: "conflict" });
});
