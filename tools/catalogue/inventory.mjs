import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

export const root = fileURLToPath(new URL('../../', import.meta.url));
export const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 });

export function classify(path) {
  if (path.endsWith('/.gitkeep')) return 'placeholder';
  if (/^MAX-(?:recovery|COGNITIVE-REPOSITORY-CHANGES|CHESS-(?:PUBLISH|REMEDIATION))|^PORTAL-OS1-RR-|\.(?:bundle|patch|zip)$/i.test(path)) return 'historical custody';
  if (/(^|\/)(tests?|__tests__|fixtures)(\/|$)|\.(?:spec|test)\.[^.]+$|(?:^|\/)[^/]*seed\.[^/]+$/i.test(path)) return 'verification or fixture';
  if (/\.(?:png|webp|svg|jpe?g|mp4|mp3|wav|glb)$/i.test(path)) return 'media or creative asset';
  if (/^registries\//.test(path)) return 'register';
  if (/^docs\/(?:audit|evidence|testing)\//.test(path)) return 'evidence or research';
  if (/\.md$/i.test(path)) return 'knowledge or specification';
  if (/^(?:apps|services|icvs|portal-os|max-core|uss|src|runtime|adapters|openapi|contracts|pps)\//.test(path)) return 'software or contract';
  return 'repository support';
}

/** Index every tracked path at a reproducible revision. Git objects are read as data, never executed. */
export function snapshot(ref = 'HEAD') {
  const revision = git('rev-parse', '--verify', '--end-of-options', `${ref}^{commit}`).trim();
  const artifacts = git('ls-tree', '-r', '-z', revision).split('\0').filter(Boolean).map((row) => {
    const tab = row.indexOf('\t');
    const [mode, kind, object] = row.slice(0, tab).split(' ');
    const path = row.slice(tab + 1);
    return {
      id: `artifact:${createHash('sha256').update(path).digest('hex')}`,
      path, mode, kind, object, category: classify(path),
      owner: 'not verified', rights: 'not cleared',
    };
  });
  const counts = new Map();
  for (const { object } of artifacts) counts.set(object, (counts.get(object) ?? 0) + 1);
  return { revision, artifacts: artifacts.map((artifact) => ({
    ...artifact, status: artifact.category === 'placeholder' ? 'placeholder' : 'tracked',
    identicalPaths: counts.get(artifact.object),
  })) };
}

export function verifyRepositoryEvidence(records) {
  const inventories = new Map();
  for (const record of records) {
    const details = record.details;
    if (record.module !== 'evidence' || details.sourceType !== 'repository') continue;
    const { revision, source } = details;
    if (!inventories.has(revision)) {
      const tree = snapshot(revision);
      if (tree.revision !== revision) throw new Error(`Evidence revision is not canonical: ${revision}`);
      inventories.set(revision, new Set(tree.artifacts.map(({ path }) => path)));
    }
    if (!inventories.get(revision).has(source)) throw new Error(`Missing pinned source: ${revision}:${source}`);
  }
}
