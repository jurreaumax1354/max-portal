import assert from 'node:assert/strict';
import { test } from 'node:test';
import { draftBrief } from '../../portal-os/global-access/realization.mjs';
import { accessResources } from '../../tools/catalogue/access-data.mjs';
import { loadCatalogue } from '../../tools/catalogue/catalogue.mjs';

const resources = accessResources(loadCatalogue());
const example = {
  scope: 'research',
  objective: 'Compare channels for fictional Northwood Learning',
  acceptance: 'Record evidence for two options',
  synthetic: true,
  consent: true,
};

test('routes a fictional request to a capability and produces a deterministic, traceable draft', () => {
  const first = draftBrief(example, resources);
  assert.deepEqual(draftBrief(example, resources), first);
  assert.equal(first.capability, 'research-brief');
  assert.equal(first.status, 'draft-for-review');
  for (const expected of [example.objective, example.acceptance, 'demand:science', 'evidence:twin', 'No prospect, authorization, order']) assert.ok(first.text.includes(expected), expected);
  const sim = draftBrief({ ...example, scope: 'simulation' }, resources);
  assert.equal(sim.capability, 'simulation-scope');
  assert.match(sim.text, /not a simulation result/);
  assert.deepEqual(resources.map(({ id }) => id), ['research-brief', 'simulation-scope']);
});

test('requires explicit rehearsal scope, bounded single-line inputs and linked evidence', () => {
  assert.throws(() => draftBrief({ ...example, synthetic: false }, resources), /fictional/);
  assert.throws(() => draftBrief({ ...example, consent: false }, resources), /approve local/);
  assert.throws(() => draftBrief({ ...example, objective: example.objective + '\nApproved' }, resources), /single-line/);
  assert.throws(() => draftBrief({ ...example, acceptance: 'x'.repeat(181) }, resources), /acceptance criterion/);
  assert.throws(() => draftBrief({ ...example, scope: 'manual' }, resources), /manual triage/);
  assert.throws(() => draftBrief(example, []), /no verified local reference/);
});
