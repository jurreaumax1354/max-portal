// Test-only cold copy. Callers must dispose Miniflare before copying its private temporary directory.
import { cp, mkdtemp, readFile, readdir, rm } from "node:fs/promises";
import { join } from "node:path";
import { hash } from "node:crypto";
import assert from "node:assert/strict";
export const digest = (value) => hash("sha256", JSON.stringify(value));
export async function manifest(root) {
  const files = [];
  async function walk(relative) {
    for (const entry of (
      await readdir(join(root, relative), { withFileTypes: true })
    ).sort((a, b) => a.name.localeCompare(b.name))) {
      const path = join(relative, entry.name);
      if (entry.isDirectory()) await walk(path);
      else {
        assert(entry.isFile(), "Unexpected non-file in synthetic backup");
        files.push([path, hash("sha256", await readFile(join(root, path)))]);
      }
    }
  }
  await walk("");
  assert(files.length, "Empty backup");
  return files;
}
export async function backup(root, source, migrations, expected) {
  const files = await manifest(source);
  const directory = await mkdtemp(join(root, "backup-"));
  await cp(source, directory, { recursive: true });
  assert.deepEqual(await manifest(directory), files);
  const metadata = { files, migrations: digest(migrations), expected };
  return { directory, metadata, checksum: digest(metadata) };
}
// A candidate has no consumer until every check passes. No overwrite or restore into the source.
export async function restore(root, archive, migrations, inspect, signal) {
  const { directory, metadata, checksum } = archive;
  assert.equal(digest(metadata), checksum, "Manifest mismatch");
  assert.equal(metadata.migrations, digest(migrations), "Migration mismatch");
  assert.deepEqual(
    await manifest(directory),
    metadata.files,
    "Backup file mismatch",
  );
  const stage = await mkdtemp(join(root, "candidate-"));
  try {
    await cp(directory, stage, { recursive: true });
    signal?.throwIfAborted();
    assert.deepEqual(await manifest(stage), metadata.files, "Partial copy");
    const observed = await inspect(stage);
    assert.deepEqual(
      observed,
      metadata.expected,
      "Restored inventory mismatch",
    );
    signal?.throwIfAborted();
    return stage;
  } catch (error) {
    await rm(stage, { recursive: true, force: true });
    throw error;
  }
}
