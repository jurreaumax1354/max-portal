import { expect, it } from "vitest";
import { assessIntake, permitsUse, reviewScope, type Intake } from "../../icvs/mmos/supply";

function fixture(): Intake {
  const output = "asset";
  const digest = "a".repeat(64);
  return { origin: { project: "max-media", environment: "portal-os1-local" }, producer: "operator", offering: "demo",
    artifacts: [{ output, digest, capability: "analysis", projectId: "project", reviewId: "final" }],
    supply: { output, digest, version: "1", usage: "private", territory: "test", delivery: "memory", channel: "internal",
      from: 10, until: 50, evidence: [{ gate: "rights", output, digest, producer: "creator", status: "declared",
        expires: 40, review: { reviewer: "independent", ref: "judgment", at: 15, delegation: "grant", decision: "accept" } }] } };
}

it("requires a live independent scope-bound decision; a reviewed claim still cannot establish qualification", async () => {
  const input = fixture();
  const grant = { id: "grant", principalId: "independent", scope: await reviewScope(input, "rights"),
    action: "policy-review" as const, revoked: false, validFrom: 10, expiresAt: 30 };
  const decision = { principal: { id: "independent", unit: "D15", qualification: { ref: "q", expiresAt: 60 } },
    grant, ref: "judgment", evidenceDigest: input.supply.digest, independent: true, decision: "accept" as const, at: 15 };
  const trusted = new Map([["grant", decision]]);
  const state = async (now = 20) => (await assessIntake(input, now, trusted)).gates.find(g => g.gate === "rights")!.evidence;
  const result = await assessIntake(input, 20, trusted);
  expect(result.gates.every(g => !g.verified)).toBe(true);
  expect(result.release).toBe("NOT_GRANTED");
  expect(await state()).toBe("reviewed");
  expect(await state(30)).toBe("delegation-required");
  expect(await state(40)).toBe("expired");
  grant.revoked = true;
  expect(await state()).toBe("delegation-required");
  grant.revoked = false;
  input.supply.version = "2";
  expect(await state()).toBe("delegation-required");
  input.supply.evidence[0]!.review!.reviewer = "creator";
  expect(await state()).toBe("conflict");
  input.supply.evidence[0]!.status = "disputed";
  expect(await state()).toBe("disputed");
});

it("rejects tampered bytes and unpermitted uses", async () => {
  const input = fixture();
  const terms = input.supply;
  expect(permitsUse(terms, terms, 10)).toBe(true);
  for (const at of [9, 50]) expect(permitsUse(terms, terms, at)).toBe(false);
  for (const key of ["channel", "territory", "usage", "delivery"])
    expect(permitsUse(terms, { ...terms, [key]: "foreign" }, 20)).toBe(false);
  terms.digest = "b".repeat(64);
  await expect(assessIntake(input, 20)).rejects.toThrow(/digest/);
});

it("advances evidence and rights review only with separate matching decisions; never releases", async () => {
  const input = fixture();
  const template = input.supply.evidence[0]!;
  const scopes = [
    ["owner", "policy-review", "D15"], ["demand", "research-brief", "D12"],
    ["quote", "offer-parity", "D04"], ["rights", "policy-review", "D15"],
    ["distribution", "scope-review", "D14"], ["attribution", "reconciliation-match", "D11"],
  ] as const;
  input.supply.evidence = scopes.map(([gate]) => ({ ...template, gate,
    review: { ...template.review!, reviewer: "reviewer-" + gate, ref: "decision-" + gate, delegation: gate } }));
  const decisions = await Promise.all(scopes.map(async ([gate, action, unit]) => {
    const id = "reviewer-" + gate;
    return [gate, { principal: { id, unit, qualification: { ref: "q", expiresAt: 60 } },
      grant: { id: gate, principalId: id, scope: await reviewScope(input, gate), action, validFrom: 10, expiresAt: 30, revoked: false },
      ref: "decision-" + gate, evidenceDigest: input.supply.digest, independent: true, decision: "accept", at: 15 }] as const;
  }));
  const trusted = new Map(decisions);
  const reviewed = await assessIntake(input, 20, trusted);
  expect(reviewed.stages.slice(2, 4).map(row => row.status)).toEqual(["REVIEWED", "REVIEWED"]);
  expect(reviewed.stages.slice(4).every(row => row.status === "HELD")).toBe(true);
  trusted.delete("rights");
  const held = await assessIntake(input, 20, trusted);
  expect(held.stages[3]?.blockers).toContain("rights: delegation-required");
  expect((await assessIntake(input, 20)).stages[2]?.status).toBe("HELD");
});
