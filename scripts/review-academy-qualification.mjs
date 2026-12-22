// Private preflight for an exact Academy draft. It does not create a WP003
// approval packet or mark gates verified from repository or local QA evidence.
import { createHash } from "node:crypto";
import { closeSync, openSync, readSync } from "node:fs";
import { lessons } from "../apps/marketplace/src/chess/academyLessons.ts";
import { academyEvidenceRequests, academyQualification } from "../icvs/mii-readiness.ts";
import { studySheet } from "./marketplace-study.mjs";

const [path, ...extra] = process.argv.slice(2);
if (!path || extra.length) {
  process.stderr.write("Usage: node scripts/review-academy-qualification.mjs PRIVATE-DRAFT.txt\n");
  process.exitCode = 1;
} else {
  const regenerated = Buffer.from(studySheet(), "utf8");
  const supplied = Buffer.alloc(regenerated.length + 1);
  const fd = openSync(path, "r");
  let size = 0;
  try {
    while (size < supplied.length) {
      const read = readSync(fd, supplied, size, supplied.length - size, null);
      if (!read) break;
      size += read;
    }
  } finally {
    closeSync(fd);
  }
  const matchesDraft = regenerated.equals(supplied.subarray(0, size));
  process.stdout.write(JSON.stringify({
    candidate: academyQualification.title,
    candidateId: academyQualification.candidateId,
    designation: academyQualification.designation,
    scope: "Private draft preflight; no independent WP003 evidence assessed",
    draft: {
      matchesCurrentLessons: matchesDraft,
      expectedSha256: createHash("sha256").update(regenerated).digest("hex"),
      bytes: regenerated.length,
      replayedLessons: lessons.map(lesson => lesson.id),
      sources: ["apps/marketplace/src/chess/academyLessons.ts", "scripts/marketplace-study.mjs"],
    },
    gates: academyEvidenceRequests.map(gate => ({ ...gate, disposition: "NOT_ASSESSED" })),
    next: matchesDraft
      ? "Collect independent review records, then assess the authorised evidence packet with scripts/inspect-marketplace.mjs."
      : "Regenerate and review the exact private draft before associating release evidence.",
  }, null, 2) + "\n");
  if (!matchesDraft) process.exitCode = 2;
}
