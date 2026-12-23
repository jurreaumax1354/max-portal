export const modules = Object.freeze({
  collection: 'Collection',
  architecture: 'Architecture',
  demand: 'Demand',
  capability: 'Capability',
  supply: 'Supply & gaps',
  company: 'Companies & competitors',
  product: 'Products & projects',
  rights: 'IP & rights',
  distribution: 'Distribution',
  market: 'Geographic markets',
  revenue: 'Revenue opportunities',
  evidence: 'Evidence & provenance',
  mii: 'MII execution',
});

const statuses = {
  collection: 'recorded proposed synthetic historical conflict superseded missing blocked',
  architecture: 'established emerging',
  demand: 'observed proxy hypothesis',
  capability: 'local partial planned unknown',
  supply: 'open partial blocked',
  company: 'reference',
  product: 'local proposed synthetic external',
  rights: 'unknown unverified excluded',
  distribution: 'candidate blocked',
  market: 'candidate',
  revenue: 'hypothesis blocked',
  evidence: 'observed unavailable',
  mii: 'proposed blocked',
};

const fields = {
  collection: 'category owner rights',
  architecture: 'pattern maturity tradeoff disposition priority nextGate',
  demand: 'segments geography problem solutions unmet procurement sizeGrowth competition regulation opportunity confidence',
  capability: 'operator coverage limit',
  supply: 'available missing nextGate',
  company: 'role',
  product: 'kind owner replaceability',
  rights: 'owner chainOfTitle uses clearance nextGate',
  distribution: 'eligibility payments legal',
  market: 'coverage languages payments legal nextGate',
  revenue: 'buyer model validationMetric nextGate',
  evidence: 'sourceType source locator checked claim',
  mii: 'disposition priority accountable nextGate approval',
};

const requiredLinks = {
  architecture: ['product'],
  demand: ['market', 'architecture'],
  supply: ['demand', 'capability'],
  product: [],
  rights: ['collection'],
  distribution: ['market'],
  market: [],
  revenue: ['demand', 'supply', 'distribution', 'rights'],
  mii: ['architecture', 'supply', 'revenue'],
};

const dispositions = new Set('INSTANTIATE INTEGRATE EXTEND PRODUCTIZE RESEARCH DEFER EXCLUDE'.split(' '));
const idPattern = /^[a-z]+:[a-z0-9]+(?:-[a-z0-9]+)*$/;
const nonBlank = (value) => typeof value === 'string' && value.trim() !== '';
const normalise = (value) => value.normalize('NFKC').replace(/[^\p{L}\p{N}]+/gu, '').toLowerCase();
const isDate = (value) => {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const timestamp = Date.parse(value);
  return Number.isFinite(timestamp) && new Date(timestamp).toISOString().startsWith(value);
};

/** Validate the editorial graph before using it in a local view or export. */
export function validateRegistry(records) {
  if (!Array.isArray(records) || records.length === 0) throw new Error('Registry must be a nonempty array.');
  const byId = new Map();
  const titles = new Set();
  const sources = new Set();
  const errors = [];
  const fail = (id, message) => errors.push(`${id}: ${message}`);

  for (const record of records) {
    if (!record || typeof record !== 'object') { fail('record', 'expected an object'); continue; }
    const { id, module, title, status, summary, details, links = [], evidence = [] } = record;
    if (!Object.hasOwn(modules, module)) { fail(id, 'unknown module'); continue; }
    if (typeof id !== 'string' || !idPattern.test(id) || !id.startsWith(`${module}:`)) fail(id, 'invalid module identifier');
    if (byId.has(id)) fail(id, 'duplicate identifier');
    byId.set(id, record);
    if (!nonBlank(title) || !nonBlank(summary)) fail(id, 'title and summary are required');
    if (nonBlank(title)) {
      const key = `${module}:${normalise(title)}`;
      if (titles.has(key)) fail(id, 'duplicate normalised title');
      titles.add(key);
    }
    if (!statuses[module].split(' ').includes(status)) fail(id, 'invalid status');
    for (const field of fields[module].split(' ')) {
      if (!nonBlank(details?.[field])) fail(id, `missing ${field}`);
    }
    for (const [label, ids] of Object.entries({ links, evidence })) {
      if (!Array.isArray(ids) || ids.some((target) => typeof target !== 'string')) {
        fail(id, `invalid ${label}`);
      } else if (new Set(ids).size !== ids.length) fail(id, `duplicate ${label}`);
    }
    if (module === 'evidence' && details) {
      if (!isDate(details.checked)) fail(id, 'invalid review date');
      if (details.sourceType === 'primary-web' && !/^https:\/\/[^/\s]+\/?\S*$/.test(details.source ?? '')) fail(id, 'invalid primary source');
      if (details.sourceType === 'task' && !/^\/code\/tasks\/[0-9a-f-]{36}$/.test(details.source ?? '')) fail(id, 'invalid task source');
      if (details.sourceType === 'repository' && (!/^[0-9a-f]{40}$/.test(details.revision ?? '') || !nonBlank(details.source))) fail(id, 'unpinned repository source');
      if (!['primary-web', 'task', 'repository', 'search-log'].includes(details.sourceType)) fail(id, 'invalid source type');
      const key = JSON.stringify([details.sourceType, details.source, details.revision, details.locator]);
      if (sources.has(key)) fail(id, 'duplicate evidence locator');
      sources.add(key);
    }
    if (module === 'mii' || module === 'architecture') {
      if (!dispositions.has(details?.disposition)) fail(id, 'invalid disposition');
      if (!['P0', 'P1', 'P2', 'P3'].includes(details?.priority)) fail(id, 'invalid priority');
    }
    if (module === 'demand' && !['high', 'medium', 'low'].includes(details?.confidence)) fail(id, 'invalid confidence');
  }

  for (const [id, record] of byId) {
    const { module, status, details, evidence = [], links = [] } = record;
    if (!Array.isArray(evidence) || !Array.isArray(links)) continue;
    if (module !== 'evidence' && evidence.length === 0) fail(id, 'no provenance');
    for (const target of evidence) {
      if (byId.get(target)?.module !== 'evidence') fail(id, `missing evidence ${target}`);
    }
    for (const target of links) {
      if (target === id || !byId.has(target) || byId.get(target)?.module === 'evidence') fail(id, `invalid relationship ${target}`);
    }
    const targets = links.map((link) => byId.get(link));
    for (const type of requiredLinks[module] ?? []) {
      if (!targets.some((target) => target?.module === type)) fail(id, `missing relationship to ${type}`);
    }
    if ((module === 'demand' && ['observed', 'proxy'].includes(status)) || status === 'external') {
      if (!evidence.some((ref) => byId.get(ref)?.status === 'observed' && byId.get(ref)?.details?.sourceType === 'primary-web')) {
        fail(id, 'verified primary web evidence required');
      }
    }
    if (module === 'product' && status === 'external' && !targets.some((target) => target?.module === 'company')) {
      fail(id, 'external product requires a vendor or steward');
    }
    if (module === 'architecture' && targets.some((target) => target?.module === 'company')) fail(id, 'link examples through product records');
    if (module === 'revenue' && targets.some((target) => target?.module === 'rights' && target.status === 'excluded') && status !== 'blocked') {
      fail(id, 'excluded rights require a blocked revenue opportunity');
    }
    if (module === 'mii') {
      if (details?.approval !== 'separate') fail(id, 'execution requires separate authority');
      const revenue = targets.find((target) => target?.module === 'revenue');
      const supply = targets.find((target) => target?.module === 'supply');
      const excludedRights = Array.isArray(revenue?.links) && revenue.links.some((link) => byId.get(link)?.module === 'rights' && byId.get(link).status === 'excluded');
      if (excludedRights && (details?.disposition !== 'EXCLUDE' || status !== 'blocked')) fail(id, 'excluded rights cannot enter execution');
      if (revenue && supply && (!Array.isArray(revenue.links) || !revenue.links.includes(supply.id))) fail(id, 'execution and revenue must use the same supply gap');
    }
  }
  for (const module of Object.keys(modules)) {
    if (!records.some((record) => record?.module === module)) fail(module, 'empty module');
  }
  if (errors.length) throw new Error(errors.join('\n'));
  return byId;
}
