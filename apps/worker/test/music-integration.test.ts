import { expect, it, vi } from "vitest";
import {
  findDiscoveredCapability,
  MAX_ECOSYSTEM_CONTRACT as core,
  type EcosystemDiscoveryResponse,
} from "../../../max-core/contracts/ecosystem.js";
import { InMemoryEventBus } from "../../../max-core/events/EventBus.js";
import { fixture, scope, service, assign, complete, read, qualify } from "./synthetic-institution.js";
import { syntheticMusic, type SyntheticPort } from "./synthetic-music-consumer.js";

// Local metadata, not a registered MAX provider. The shared assignment is research only.
const provider = {
  node: { projectId: "max-fixture", nodeId: "offline-worker" },
  component: { projectId: "max-fixture", componentId: scope.service },
};
const target = { provider, id: "research", version: core.version };
function discovery(): EcosystemDiscoveryResponse {
  return {
    effect: "metadata-only",
    observedAt: Date.now(),
    evidence: [],
    entries: [
      {
        node: {
          identity: provider.node,
          kind: "application",
          contract: core,
          environment: "local",
          lifecycle: "registered",
        },
        component: {
          identity: provider.component,
          kind: "service",
          owner: provider.component,
          version: core.version,
          dependencies: [],
          lifecycle: "registered",
          contracts: [core],
        },
        capabilities: [
          {
            ...target,
            description: "Synthetic reference job",
            availability: "declared",
            input: { id: "fixture:asset-ref", version: core.version },
            output: { id: "fixture:result-ref", version: core.version },
            dependencies: [],
            evidence: [],
            requiredScopes: [
              {
                scope: "fixture:research",
                resourceOwner: provider.component,
                action: "assign",
                audience: { kind: "audience", id: scope.institution },
              },
            ],
          },
        ],
      },
    ],
  };
}

// The consumer never receives the host, approvals factory, identity claims or service completion port.
function connect(
  max: ReturnType<typeof fixture>,
  page: EcosystemDiscoveryResponse,
  assignment: object,
  receipt: object,
  revision: number,
) {
  const capability = findDiscoveredCapability(page, target);
  if (capability?.availability !== "declared") throw new Error("No local binding");
  const apply = vi.fn(max.apply);
  // Only the test host can rotate the read decision after a new Portal approval.
  function authorizeRead(handle: object, expected: number) {
    receipt = handle;
    revision = expected;
  }
  const port: SyntheticPort = {
    mode: "synthetic-local",
    async request(job, input) {
      const reply = await apply(assignment, revision, {
        action: "assign",
        capability: capability.id,
        job,
        input,
      });
      return reply.ok ? { ok: true, output: null } : reply;
    },
    async result(job) {
      const reply = await apply(receipt, revision, { action: "read", job });
      return reply.ok ? { ok: true, output: reply.record?.output ?? null } : reply;
    },
  };
  return { music: syntheticMusic(port), calls: apply.mock.calls, authorizeRead };
}

it("synthetic MUSIC exchanges only references; completion and recovery remain MAX operations", async () => {
  const max = fixture();
  const page = discovery();
  expect(await max.run(0, qualify)).toMatchObject({ phase: "qualified" });
  const { music, calls, authorizeRead } = connect(max, page, max.approve(1, assign), {}, 1);
  const original = music.catalogue();
  expect(await music.submit()).toEqual({ ok: true, output: null });
  expect(calls[0][2]).toEqual(assign);
  expect(await max.run(2, complete, { principal: service })).toMatchObject({ revision: 3 });
  const readHandle = max.approve(3, read);
  authorizeRead(readHandle, 3);
  expect(await music.check()).toEqual({ ok: true, output: complete.output });
  expect(max.events.map((e) => [e.institution, e.actor, e.action])).toEqual([
    [scope.institution, "operator-1", "qualify"],
    [scope.institution, "operator-1", "assign"],
    [scope.institution, scope.service, "complete"],
    [scope.institution, "operator-1", "read"],
  ]);
  const shared = JSON.stringify([calls, max.events]);
  for (const privateValue of [original.artist, original.recording, original.rights])
    expect(shared).not.toContain(privateValue);
  await max.run(3, { action: "suspend" });
  expect(await max.run(4, { action: "restore" })).toMatchObject({ phase: "quarantined" });
  await max.run(5, qualify);
  expect(await music.check()).toEqual({ ok: false, error: "denied" });
  authorizeRead(max.approve(6, read), 6);
  expect(await music.check()).toEqual({ ok: true, output: complete.output });
  expect(music.catalogue()).toEqual(original);
});

it("synthetic metadata cannot confer permission or substitute a foreign provider", async () => {
  const max = fixture();
  await max.run(0, qualify);
  const page = discovery();
  const handle = max.approve(1, assign);
  const { music } = connect(max, page, handle, {}, 1);
  max.decisions.delete(handle);
  expect(await music.submit()).toEqual({ ok: false, error: "denied" });
  const foreign = max.approve(1, assign, { institution: "archive" });
  expect(await connect(max, page, foreign, {}, 1).music.submit()).toEqual({ ok: false, error: "denied" });
  page.entries[0].node = { ...page.entries[0].node, identity: { ...provider.node, projectId: "other" } };
  expect(() => connect(max, page, {}, {}, 1)).toThrow("No local binding");
  expect(await max.run(1, { action: "status" })).toMatchObject({ count: 0, revision: 1 });
});

it("synthetic MUSIC can withdraw supervision after assignment despite an active shared registration", async () => {
  const max = fixture();
  await max.run(0, qualify);
  const { music } = connect(max, discovery(), max.approve(1, assign), {}, 1);
  expect((await music.submit()).ok).toBe(true);
  max.proof.revoked = true;
  expect(await max.run(2, complete, { principal: service })).toEqual({ ok: false, error: "ineligible" });
  expect(await max.run(2, read)).toMatchObject({ record: { output: null } });
  expect(max.events.at(-2)).toMatchObject({ revision: 2, outcome: "ineligible", actor: scope.service });
});

it("surfaces a provider outage to the synthetic consumer without committing or falling back", async () => {
  const max = fixture();
  await max.run(0, qualify);
  const { music, calls } = connect(max, discovery(), max.approve(1, assign), {}, 1);
  const before = music.catalogue();
  max.host.offers = () => {
    throw new Error("private provider diagnostic");
  };
  expect(await music.submit()).toEqual({ ok: false, error: "unavailable" });
  expect(calls).toHaveLength(1);
  expect(max.events.at(-1)).toMatchObject({ outcome: "unavailable", revision: 1 });
  expect(await max.run(1, { action: "status" })).toMatchObject({ count: 0, phase: "qualified" });
  expect(music.catalogue()).toEqual(before);
});

it("an in-process notification is not an authorization to read a synthetic result", async () => {
  const max = fixture();
  await max.run(0, qualify);
  await max.run(1, assign);
  await max.run(2, complete, { principal: service });
  const handle = max.approve(3, read);
  const { music } = connect(max, discovery(), {}, handle, 3);
  const bus = new InMemoryEventBus();
  const receipts: unknown[] = [];
  bus.subscribe("fixture.ready", async () => {
    receipts.push(await music.check());
  });
  const notice = {
    id: "notice",
    type: "fixture.ready",
    source: scope.service,
    timestamp: Date.now(),
    payload: null,
  };
  await bus.publish(notice);
  max.decisions.delete(handle);
  await bus.publish(notice);
  expect(receipts).toEqual([
    { ok: true, output: complete.output },
    { ok: false, error: "denied" },
  ]);
});
