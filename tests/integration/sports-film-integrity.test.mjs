import { build } from "esbuild";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const temp = mkdtempSync(join(tmpdir(), "sports-film-test-"));
try {
  const rig = join(temp, "rig.mjs");
  await build({
    entryPoints: ["apps/pages/src/pages/sports/broadcast/rig.ts"],
    bundle: true, platform: "node", format: "esm", outfile: rig,
  });
  const { dribbleHeight } = await import(rig);
  for (const start of [0, 4000, 8000, 12000]) {
    assert.equal(dribbleHeight(start, 1, 0.12, 1), 1);
    assert.equal(dribbleHeight(start + 250, 1, 0.12, 1), 0.12);
    assert.equal(dribbleHeight(start + 500, 1, 0.12, 1), 1);
    assert.equal(dribbleHeight(start + 250, 1, 0.12, 0), 1);
  }
  const binary = join(temp, "render");
  execFileSync("g++", [
    "-O2",
    "-std=c++17",
    "-fopenmp",
    "scripts/sports-film/render.cpp",
    "-o",
    binary,
  ]);
  const run = (sport, input) =>
    spawnSync(binary, [sport], {
      input,
      env: { ...process.env, OMP_NUM_THREADS: "1" },
      maxBuffer: 1024 * 1024,
    });
  const header = (count, clock) => {
    const b = Buffer.alloc(8);
    b.writeInt32LE(count);
    b.writeFloatLE(clock, 4);
    return b;
  };
  const triangle = Buffer.alloc(84);
  const values = [
    -1, 0, 0, 1, 0, 0, 0, 2, 0, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0.3, 0.4, 0.5,
  ];
  values.forEach((value, index) => triangle.writeFloatLE(value, index * 4));
  const frame = Buffer.concat([header(1, 0.5), triangle]);
  for (const sport of ["nfl", "nba"]) {
    const first = run(sport, frame),
      replay = run(sport, frame);
    assert.equal(first.status, 0);
    assert.equal(first.stdout.length, 640 * 360 * 3);
    assert.deepEqual(
      first.stdout,
      replay.stdout,
      `${sport} replay should be deterministic`,
    );
    assert.notEqual(
      run(sport, Buffer.from([1, 0])).status,
      0,
      "partial frame header must fail",
    );
    assert.notEqual(
      run(sport, header(1, 0.5)).status,
      0,
      "partial frame payload must fail",
    );
    assert.notEqual(
      run(sport, Buffer.concat([header(1, NaN), triangle])).status,
      0,
    );
    assert.notEqual(
      run(sport, Buffer.concat([header(1, 1.1), triangle])).status,
      0,
    );
  }
  assert.notEqual(run("unknown", frame).status, 0);
  console.log(
    "Synthetic film frame integrity and deterministic replay: passed",
  );
} finally {
  rmSync(temp, { recursive: true, force: true });
}
