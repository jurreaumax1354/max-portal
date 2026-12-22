import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { academyQualification } from "../../icvs/mii-readiness.ts";
import { studySheet } from "../../scripts/marketplace-study.mjs";

test("the private Academy draft preflight verifies release bytes without crediting any WP003 gate", () => {
  const folder = mkdtempSync(join(tmpdir(), "academy-preflight-"));
  try {
    const path = join(folder, "draft.txt");
    writeFileSync(path, studySheet());
    const result = spawnSync(process.execPath, ["scripts/review-academy-qualification.mjs", path], { encoding: "utf8" });
    assert.equal(result.status, 0, result.stderr);
    const data = JSON.parse(result.stdout);
    assert.equal(data.candidateId, "max-academy-endgame-study");
    assert.equal(data.designation.accountableOwner, "MAX Founder");
    assert.equal(data.designation.legalOwnershipVerified, false);
    assert.equal(data.draft.matchesCurrentLessons, true);
    assert.equal(data.draft.expectedSha256, academyQualification.provenance.draftSha256);
    assert.deepEqual(data.draft.replayedLessons, ["mate", "stalemate"]);
    assert.equal(data.gates.length, 9);
    assert.equal(new Set(data.gates.map(gate => gate.gate)).size, 9);
    assert.ok(data.gates.every(gate => gate.disposition === "NOT_ASSESSED" && gate.reviewer && gate.needed));
    writeFileSync(path, studySheet() + "unexpected addition");
    const altered = spawnSync(process.execPath, ["scripts/review-academy-qualification.mjs", path], { encoding: "utf8" });
    assert.equal(altered.status, 2, altered.stderr);
    assert.equal(JSON.parse(altered.stdout).draft.matchesCurrentLessons, false);
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
});
