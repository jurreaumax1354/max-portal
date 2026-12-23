import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { test } from 'node:test';
import { validateRegistry } from '../../portal-os/catalogue/registry.mjs';
import { baseline, expandGeographies, loadCatalogue } from '../../tools/catalogue/catalogue.mjs';
import { git, root, verifyRepositoryEvidence } from '../../tools/catalogue/inventory.mjs';

const source = loadCatalogue();
const records = () => structuredClone(source.records);
const find = (rows, id) => rows.find((row) => row.id === id);

test('all three inputs form a traceable catalogue at the pinned baseline', () => {
  assert.equal(source.baseline, baseline);
  const ids = validateRegistry(source.records);
  assert.equal(ids.size, source.records.length);
  assert.equal(source.artifacts.length, git('ls-tree', '-r', '--name-only', '-z', baseline).split('\0').filter(Boolean).length);
  assert.equal(new Set(source.artifacts.map(({ id }) => id)).size, source.artifacts.length);
  for (const id of ['demand-map','capability-map','supply-map','max-gips-wp001','kipd-001','kipd-004','kipd-007','kipd-008','kipd-009','kipd-010','max-revenue-001']) {
    assert.equal(ids.get('collection:' + id).status, 'missing');
  }
  const chessFile = source.artifacts.find((record) => record.path === 'apps/marketplace/src/chess/MaxChess.tsx');
  assert.ok(chessFile.links.includes('collection:max-chess'));
  assert.equal(chessFile.rights, 'not cleared');
  assert.ok(source.artifacts.some((record) => record.category === 'historical custody' && record.identicalPaths > 1));
  assert.equal(ids.get('collection:fixture-max-chess').status, 'synthetic');
  assert.equal(ids.get('collection:max-chess').status, 'recorded');
  const gaps = source.records.filter((record) => record.module === 'supply');
  for (const demand of source.records.filter((record) => record.module === 'demand')) {
    assert.ok(gaps.some((gap) => gap.links.includes(demand.id)), demand.id);
  }
  for (const asset of source.records.filter((record) => record.module === 'collection' && record.status === 'synthetic')) {
    assert.ok(ids.get('rights:demo').links.includes(asset.id), asset.id);
  }
});

test('reject duplicate identity, normalised name and evidence locator', () => {
  const rows = records();
  const original = find(rows, 'collection:max-chess');
  rows.push(structuredClone(original), { ...original, id: 'collection:alternate', title: 'Max—chess' });
  const evidence = find(rows, 'evidence:chess');
  rows.push({ ...evidence, id: 'evidence:chess-copy', title: 'Copied source' });
  assert.throws(() => validateRegistry(rows), (error) =>
    ['duplicate identifier','duplicate normalised title','duplicate evidence locator'].every((phrase) => error.message.includes(phrase)));
});

test('reject dangling relationships, insufficient provenance and broken execution trace', () => {
  const rows = records();
  find(rows, 'revenue:demo').status = 'hypothesis';
  find(rows, 'mii:demo').details.disposition = 'PRODUCTIZE';
  find(rows, 'demand:ai').evidence = ['evidence:historical-search'];
  find(rows, 'architecture:agents').links = ['company:mcp-project','product:unknown'];
  find(rows, 'mii:chess').links[1] = 'supply:demo';
  find(rows, 'mii:chess').details.approval = 'granted';
  assert.throws(() => validateRegistry(rows), (error) =>
    ['verified primary web evidence required','invalid relationship product:unknown','missing relationship to product','link examples through product records','same supply gap','separate authority','excluded rights require a blocked revenue opportunity','excluded rights cannot enter execution'].every((phrase) => error.message.includes(phrase)));
});

test('verify real pinned Git evidence and disallow nonexistent evidence or malformed review dates', () => {
  const rows = records();
  const chess = find(rows, 'evidence:chess');
  chess.details.source = 'apps/marketplace/src/chess/Nonexistent.tsx';
  assert.throws(() => verifyRepositoryEvidence(rows), /Missing pinned source/);
  chess.details.checked = '2026-02-30';
  assert.throws(() => validateRegistry(rows), /invalid review date/);
});

test('source inventory includes every existing fixture product and registry module', () => {
  const ids = new Map(source.records.map((record) => [record.id, record]));
  const moduleIndex = JSON.parse(git('show', `${baseline}:registries/modules/index.json`));
  for (const id of moduleIndex.modules) assert.ok(ids.has('capability:' + id), id);
  for (const [file, prefix] of [['seed.sql', 'fixture-'],['marketplace-preview-seed.sql','']]) {
    const sql = git('show', `${baseline}:apps/worker/d1/${file}`);
    const statements = [...sql.matchAll(/INSERT OR IGNORE INTO products\s*\([^)]*\) VALUES\s*([^;]+);/g)];
    assert.ok(statements.length > 0);
    for (const [, values] of statements) {
      const tuples = [...values.matchAll(/\('([a-z0-9-]+)','/g)];
      assert.ok(tuples.length > 0);
      for (const [, key] of tuples) assert.equal(ids.get('product:' + prefix + key)?.status, 'synthetic', key);
    }
  }
});

test('UN coverage preserves distinct alpha and numeric codes and does not infer eligibility', () => {
  assert.equal(source.records.filter((row) => row.id.startsWith('market:country-')).length, 248);
  const canada = find(source.records, 'market:country-ca');
  assert.ok(canada.links.includes('market:profile-ca'));
  assert.match(canada.details.channelEligibility, /^Unqualified/);
  assert.equal(find(source.records, 'market:country-bt').details.payments, 'Unqualified');
  const row = { name: 'Canada', alpha2: 'CA', alpha3: 'CAN', m49: '124', region: 'Americas', subregion: 'Northern America' };
  assert.throws(() => expandGeographies([row, { ...row, alpha2: 'ZZ' }], new Map()), /Duplicate UN M49/);
  assert.throws(() => expandGeographies([{ ...row, region: 'Unknown' }], new Map()), /Invalid UN M49/);
});

test('local preview only serves the allowlisted read-only assets', { timeout: 10_000 }, async (t) => {
  const child = spawn(process.execPath, ['tools/catalogue/serve.mjs'], { cwd: root, env: { ...process.env, MAX_CATALOGUE_PORT: '0' }, stdio: ['ignore','pipe','inherit'] });
  t.after(() => child.kill());
  const [data] = await Promise.race([
    once(child.stdout, 'data'),
    once(child, 'exit').then(([status]) => { throw new Error(`Preview exited: ${status}`); }),
  ]);
  const url = data.toString().match(/http:\/\/localhost:\d+/)?.[0];
  assert.ok(url);
  const read = await fetch(url + '/catalogue.json');
  assert.equal(read.status, 200);
  assert.equal((await read.json()).baseline, baseline);
  assert.equal(read.headers.get('cache-control'), 'no-store');
  assert.equal((await fetch(url + '/catalogue.json', { method: 'POST' })).status, 405);
  const access = await fetch(url + '/access');
  assert.equal(access.status, 200);
  assert.match(access.headers.get('x-robots-tag'), /noindex/);
  assert.match(access.headers.get('content-security-policy'), /form-action 'none'/);
  assert.match(await access.text(), /Requirement rehearsal/);
  assert.equal((await fetch(url + '/access', { method: 'POST', body: 'fictional request' })).status, 405);
  const resources = await (await fetch(url + '/access-resources.json')).json();
  assert.deepEqual(resources.map(({ id }) => id), ['research-brief', 'simulation-scope']);
  assert.ok(resources.every((resource) => resource.references.length > 0 && !Object.hasOwn(resource, 'sourcePath')));
  for (const path of ['/.git/config','/apps/worker/src/private-inventory.ts','/portal-os/catalogue/registry.mjs']) {
    assert.equal((await fetch(url + path)).status, 404);
  }
});
