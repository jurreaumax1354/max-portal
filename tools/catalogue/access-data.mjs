import { readFileSync } from 'node:fs';
import { snapshot } from './inventory.mjs';

const root = new URL('../../', import.meta.url);
export function accessResources(catalogue) {
  const register = JSON.parse(readFileSync(new URL('registries/global-access/capabilities.json', root), 'utf8'));
  const records = new Map(catalogue.records.map((record) => [record.id, record]));
  const sourceTree = new Set(snapshot(register.baseline).artifacts.map((item) => item.path));
  const ids = new Set();
  const local = [];
  for (const row of register.capabilities) {
    const fields = ['id', 'title', 'responsible', 'inputs', 'outputs', 'authority', 'quality', 'verification', 'limitations', 'dependencies', 'costResources', 'sourcePath'];
    if (fields.some((key) => typeof row[key] !== 'string' || !row[key].trim()) || ids.has(row.id) ||
        !['human', 'ai', 'icv', 'software', 'hybrid'].includes(row.classification) ||
        !['local-demonstration', 'permission-required', 'unverified', 'conditional'].includes(row.availability) ||
        !Array.isArray(row.catalogueRefs) || !row.catalogueRefs.length) throw new Error('Invalid capability record: ' + row.id);
    ids.add(row.id);
    if (row.availability !== 'local-demonstration' && !sourceTree.has(row.sourcePath)) throw new Error('Capability source is missing: ' + row.sourcePath);
    const references = row.catalogueRefs.map((id) => {
      const ref = records.get(id);
      if (!ref?.evidence?.length) throw new Error('Missing catalogue evidence for ' + id);
      return { id, title: ref.title, evidence: [...ref.evidence] };
    });
    if (row.availability === 'local-demonstration') {
      const { id, title, responsible, limitations, availability } = row;
      local.push({ id, title, responsible, limitations, availability, references });
    }
  }
  return local;
}
