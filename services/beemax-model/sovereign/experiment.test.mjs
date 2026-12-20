import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { experiment } from "./experiment.mjs";
const [north, south] = JSON.parse(
  readFileSync(new URL("./fixtures.json", import.meta.url), "utf8"),
);

test("conflict abstains, withdrawn evidence has no residual influence", async () => {
  const { trace, replay } = await experiment(north);
  assert.equal(replay.valid, true);
  const [first, pair, conflict, restored] = trace.records.map((r) => r.output);
  assert.equal(first.exchange, null);
  assert.notEqual(pair.exchange.tiltThenMix, pair.exchange.mixThenTilt);
  assert.equal(conflict.open.stance, "abstain");
  assert.equal(conflict.exchange, null);
  assert.deepEqual(restored, { ...pair, revision: 4 });
});

test("reject foreign, executable, forged, replayed or unsupported inputs", async () => {
  const event = north.events[0];
  for (const invalid of [
    south.events[0],
    { ...event, execute: true },
    { ...event, kind: "observed" },
    { ...event, value: false },
    { ...event, context: "other" },
    north.events[3],
  ]) {
    await assert.rejects(experiment({ ...north, events: [invalid] }));
  }
  await assert.rejects(experiment({ ...north, events: [event, event] }));
  await assert.rejects(experiment({ ...north, events: Array(33).fill(event) }));
});
test("two fresh runs agree and retain independent snapshots", async () => {
  const a = await experiment(south);
  const b = await experiment(south);
  assert.deepEqual(a, b);
  a.trace.records[0].output.identity.id = "tampered";
  assert.equal(a.trace.records[1].output.identity.id, "south");
  assert.equal(b.trace.records[0].output.identity.id, "south");
});
