import { expect, it } from "vitest";
import { localInstitution } from "../src/local-institution.js";
import {
  assign,
  complete,
  fixture,
  qualify,
  read,
  scope,
  service,
  type Grant,
} from "./synthetic-institution.js";

// WP-006: synthetic checkpoint and outage characterization, never live provisioning.
const status = { action: "status" } as const;
const suspend = { action: "suspend" } as const;
const restore = { action: "restore" } as const;

it("Q1 restores the complete reference set, discards pending work and cannot recover it in a fresh shell", async () => {
  const { host, approve } = fixture();
  const open = () => localInstitution({ ...scope, maxJobs: 3 }, host);
  const apply = open();
  const run = (revision: number, command: Grant["command"], changes?: Partial<Grant>) =>
    apply(approve(revision, command, changes), revision, command);
  expect(await run(0, qualify)).toMatchObject({ revision: 1 });
  const before = [];
  for (const [index, job] of ["mix-1", "mix-2"].entries()) {
    const revision = 1 + index * 2;
    expect(await run(revision, { ...assign, job, input: "asset-" + job })).toMatchObject({ ok: true });
    expect(
      await run(revision + 1, { ...complete, job, output: "out-" + job }, { principal: service }),
    ).toMatchObject({ ok: true });
    const result = await run(revision + 2, { ...read, job });
    if (!result.ok || !result.record) throw new Error("Missing baseline");
    before.push(result.record);
  }
  expect(await run(5, assign)).toMatchObject({ count: 3 });
  const stale = approve(6, complete, { principal: service });
  expect(await run(6, suspend)).toMatchObject({ phase: "suspended" });

  // Even with the same logical configuration, another adapter has no checkpoint access.
  const fresh = open();
  expect(await fresh(approve(0, status), 0, status)).toMatchObject({ count: 0, phase: "quarantined" });
  expect(await fresh(approve(0, restore), 0, restore)).toEqual({ ok: false, error: "conflict" });

  expect(await run(7, restore)).toMatchObject({ count: 2, phase: "quarantined" });
  expect(await run(8, qualify)).toMatchObject({ revision: 9 });
  for (const record of before) {
    expect(await run(9, { ...read, job: record.job })).toMatchObject({ record });
  }
  expect(await run(9, read)).toEqual({ ok: false, error: "denied" });
  expect(await apply(stale, 9, complete)).toEqual({ ok: false, error: "denied" });
});

it("Q2 exposes a provider outage on completed reads, allows containment and requires requalification", async () => {
  const { run, host, events } = fixture();
  await run(0, qualify);
  await run(1, assign);
  expect(await run(2, complete, { principal: service })).toMatchObject({ revision: 3 });
  const offers = host.offers;
  host.offers = () => {
    throw new Error("Synthetic outage");
  };
  expect(await run(3, read)).toEqual({ ok: false, error: "unavailable" });
  expect(events.at(-1)).toMatchObject({ action: "read", outcome: "unavailable", revision: 3 });
  expect(await run(3, status)).toMatchObject({ phase: "qualified", count: 1 });
  expect(await run(3, suspend)).toMatchObject({ phase: "suspended" });
  expect(await run(4, restore)).toMatchObject({ phase: "quarantined", count: 1 });
  expect(await run(5, qualify)).toEqual({ ok: false, error: "unavailable" });
  host.offers = offers;
  expect(await run(5, qualify)).toMatchObject({ revision: 6 });
  expect(await run(6, read)).toMatchObject({ record: { output: complete.output } });
});

it("Q3 fails closed during authority loss but cannot confirm suspension until authority returns", async () => {
  const { run, host } = fixture();
  await run(0, qualify);
  const current = host.current;
  host.current = () => {
    throw new Error("Synthetic authority outage");
  };
  for (const command of [assign, status, suspend]) {
    expect(await run(1, command)).toEqual({ ok: false, error: "unavailable" });
  }
  host.current = current;
  expect(await run(1, status)).toMatchObject({ revision: 1, count: 0, phase: "qualified" });
  expect(await run(1, suspend)).toMatchObject({ phase: "suspended" });
});
