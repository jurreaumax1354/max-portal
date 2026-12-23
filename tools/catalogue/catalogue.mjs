import { readFileSync } from 'node:fs';
import { validateRegistry, modules } from '../../portal-os/catalogue/registry.mjs';
import { snapshot, verifyRepositoryEvidence } from './inventory.mjs';

export const baseline = 'ce6db3fe13bb40dea03a7717b33733520214f553';
const read = (file) => JSON.parse(readFileSync(new URL(`../../registries/global-catalogue/${file}`, import.meta.url), 'utf8'));

const regionIds = { Africa: 'africa', Americas: 'americas', Asia: 'asia', Europe: 'europe', Oceania: 'oceania', Other: 'other' };

export function expandGeographies(rows, profiles) {
  const alpha2 = new Set(), alpha3 = new Set(), m49 = new Set();
  return rows.map((row) => {
    if (!/^[A-Z]{2}$/.test(row.alpha2) || !/^[A-Z]{3}$/.test(row.alpha3) || !/^\d{3}$/.test(row.m49) ||
        !Object.hasOwn(regionIds, row.region) || !row.name?.trim() || !row.subregion?.trim()) {
      throw new Error(`Invalid UN M49 country or area: ${JSON.stringify(row)}`);
    }
    for (const [set, key] of [[alpha2,row.alpha2],[alpha3,row.alpha3],[m49,row.m49]]) {
      if (set.has(key)) throw new Error(`Duplicate UN M49 country or area code: ${key}`);
      set.add(key);
    }
    const profile = profiles.get(`market:profile-${row.alpha2.toLowerCase()}`);
    return {
      id: `market:country-${row.alpha2.toLowerCase()}`, module: 'market', title: row.name, status: 'candidate',
      summary: profile ? 'UN statistical entry with initial research profile; distribution remains unqualified.' : 'UN statistical entry. Language, payments, legal checks and channel eligibility await country-specific research.',
      details: {
        coverage: `${row.region} / ${row.subregion} · ${row.alpha2} / ${row.alpha3} / M49 ${row.m49}`,
        languages: profile?.details.languages ?? 'Unqualified',
        payments: profile?.details.payments ?? 'Unqualified',
        legal: profile?.details.legal ?? 'Unqualified',
        nextGate: profile?.details.nextGate ?? 'Identify local languages, payment availability, channel rules and legal requirements.',
        channelEligibility: 'Unqualified; regional channel links are discovery leads only.',
      },
      evidence: [...new Set(['evidence:m49', ...(profile?.evidence ?? [])])],
      links: [`market:${regionIds[row.region]}`, ...(profile ? [profile.id] : [])],
    };
  });
}

export function loadCatalogue(ref = baseline) {
  const baseRecords = read('records.json');
  const geography = read('geographies.json');
  const records = [...baseRecords, ...expandGeographies(geography, new Map(baseRecords.map((record) => [record.id, record])))];
  const byId = validateRegistry(records);
  verifyRepositoryEvidence(records);
  const inventory = snapshot(ref);

  const byPath = new Map();
  for (const record of records) {
    for (const evidence of record.evidence ?? []) {
      const source = byId.get(evidence).details;
      if (source.sourceType !== 'repository') continue;
      const links = byPath.get(source.source) ?? new Set();
      links.add(evidence);
      links.add(record.id);
      byPath.set(source.source, links);
    }
  }
  const artifacts = inventory.artifacts.map(({ category, path, ...artifact }) => ({
    ...artifact, path, category, links: [...(byPath.get(path) ?? [])],
  }));
  return {
    schemaVersion: 1, baseline: inventory.revision, modules, records, artifacts,
    counts: Object.fromEntries(Object.keys(modules).map((module) => [module, records.filter((record) => record.module === module).length])),
  };
}
