import { expect, it } from "vitest";
import { memoryFinding, terms } from "../../apps/worker/src/bemax/evidence/qualification";
import { evidenceAnswer } from "../../apps/worker/src/bemax/reasoning/evidence-answer";
import { ProvenanceRecorder } from "../../max-core/provenance/ProvenanceRecorder";

// Public synthetic rehearsal only. Gold is separate from the unchanged reader's inputs.
const clock = Date.parse("2025-06-01T00:00:00Z");
const roles = { author: "writer", operator: "reader", evaluator: "judge", custodian: "keeper" };
const tasks = [
  { id: "route", family: "routing", source: "r1", query: "Orchid route", text: "Orchid route: violet" },
  { id: "bay", family: "storage", source: "r2", query: "Iris bay", text: "Iris bay: twelve" },
  { id: "dock", family: "arrival", source: "r3", query: "Fern dock", text: "Fern dock: east" },
];
const gold = new Map([
  ["route", { status: "verified", attribution: ["r1"], abstained: false }],
  ["bay", { status: "historical", attribution: [], abstained: true }],
]); // dock is unresolved, not a correct or incorrect judgment.
const development = [{ id: "dev", family: "timing", source: "d1", query: "Rose shift", text: "Rose shift: early" }];

function control(held: typeof tasks, actors = roles) {
  if (new Set(Object.values(actors)).size !== 4) throw new Error("overlapping roles");
  if (!held.length) throw new Error("empty holdout");
  const seen = new Set<string>();
  for (const task of [...development, ...held]) {
    for (const key of [task.id, task.family, task.source, terms(task.text).join(" "), terms(task.query).join(" ")].entries()) {
      const identity = JSON.stringify(key);
      if (seen.has(identity)) throw new Error("reused case or lineage");
      seen.add(identity);
    }
  }
  const history = new ProvenanceRecorder();
  const records = held.map(({ source, text }) => {
    const createdAt = "2025-05-01T00:00:00Z";
    history.record({ id: source, entityId: source, type: "quotation", source: "fixture", version: "1",
      timestamp: Date.parse(createdAt), dependencies: [], payload: text });
    return memoryFinding({ id: source, ownerId: actors.operator, type: "evidence", label: text, content: text, createdAt,
      metadata: { conversationId: "orchard", projectId: "orchard", sourceMessageIds: [`msg-${source}`],
        ...(source === "r2" ? { expiresAt: "2025-06-01T00:00:00Z" } : {}) } }, true, [], clock);
  });
  return held.map(({ id, query }) => {
    const { status, attribution, abstained, response, excluded } = evidenceAnswer(query, records, 3);
    for (const citation of attribution) {
      const replay = history.verify(citation, (_, event) => {
        if (!response.includes(`[${event.id}]`) || !response.includes(JSON.stringify(event.payload)))
          throw new Error("quotation mismatch");
        return event.id;
      });
      expect(replay.valid).toBe(true);
    }
    return { id, prediction: { status, attribution, abstained }, response, excluded };
  });
}

function score(outputs: ReturnType<typeof control>, labels = gold) {
  const ids = new Set(outputs.map(row => row.id));
  if (outputs.length !== tasks.length || tasks.some(task => !ids.has(task.id))) throw new Error("incomplete pairing");
  let judged = 0, correct = 0;
  for (const { id, prediction } of outputs) {
    const expected = labels.get(id);
    if (!expected) continue;
    judged++;
    if (prediction.status === expected.status && prediction.abstained === expected.abstained &&
        prediction.attribution.length === expected.attribution.length &&
        prediction.attribution.every((id, index) => id === expected.attribution[index])) correct++;
  }
  return { attempted: outputs.length, judged, accuracy: judged ? correct / judged : null };
}

it("replays the same control twice and scores only adjudicated holdouts", () => {
  const first = control(tasks);
  expect(control(tasks)).toEqual(first);
  expect(first[1]?.excluded).toMatchObject([{ id: "r2", status: "historical" }]);
  expect(score(first)).toEqual({ attempted: 3, judged: 2, accuracy: 1 });
  expect(score(first, new Map())).toEqual({ attempted: 3, judged: 0, accuracy: null });
  const wrong = structuredClone(first);
  wrong[0]!.prediction.attribution = ["r3"];
  expect(score(wrong).accuracy).toBe(0.5);
  expect(() => score(first.slice(1))).toThrow("incomplete pairing");
  expect(() => score([first[0]!, first[0]!, first[2]!])).toThrow("incomplete pairing");
});

it("denies evaluator overlap and contaminated partitions before reading", () => {
  for (const evaluator of [roles.author, roles.operator, roles.custodian])
    expect(() => control(tasks, { ...roles, evaluator })).toThrow("overlapping roles");
  expect(() => control([])).toThrow("empty holdout");
  for (const overlap of [{ source: "d1" }, { family: "timing" }, { text: "ROSE shift — early!" }, { query: "Rose shift?" }])
    expect(() => control([{ ...tasks[0]!, ...overlap }])).toThrow("reused case or lineage");
});

it("checks frozen control identity, retention and withdrawal on fixture read without reseeding", async () => {
  const { MemoryStorage } = await import("../../max-core/storage/index");
  const store = new MemoryStorage();
  const fixture = { owner: "keeper", project: "orchard", icv: "fixture-reader", purpose: "control-only",
    version: "unchanged-reader-1", allowed: tasks.map(item => item.source), expires: clock + 1, withdrawn: false };
  const saved = JSON.stringify({ ...fixture, outputs: control(tasks) });
  const hash = async (value: string) => Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value))));
  const witness = await hash(saved);
  await store.set("sealed-control", saved);
  const read = async (grant: typeof fixture, now = clock) => {
    if (grant.withdrawn || !(grant.expires > now)) return null;
    const text = await store.get("sealed-control");
    if (typeof text !== "string" || (await hash(text)).some((byte, i) => byte !== witness[i])) return null;
    const { outputs, ...identity } = JSON.parse(text);
    return JSON.stringify(identity) === JSON.stringify(grant) ? outputs : null;
  };
  expect(await read(fixture)).toEqual(control(tasks));
  expect(await read(fixture, fixture.expires)).toBeNull();
  for (const change of [{ withdrawn: true }, { project: "elsewhere" }, { allowed: ["r1"] }, { icv: "other" },
    { owner: "other" }, { purpose: "training" }, { version: "changed" }]) {
    expect(await read({ ...fixture, ...change })).toBeNull();
  }
  await store.set("sealed-control", saved.replace("violet", "amber"));
  expect(await read(fixture)).toBeNull();
  await store.remove("sealed-control");
  expect(await read(fixture)).toBeNull();
});
