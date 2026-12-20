import { it, expect, vi, afterEach } from "vitest";
import {
  officeIntent,
  readWork,
  stepState,
  yesterday,
} from "../../bemax/routing/office";
import type { ProjectStep } from "../projects";
afterEach(() => {
  vi.unstubAllGlobals();
});
it.each([
  [
    "BEEMAX, investigate the current MAX-SPORTS commercial readiness.",
    "investigate",
  ],
  ["What is the current MAX-SPORTS commercial readiness?", "assessment"],
  ["I approve", "approval"],
  ["Activate payments", "restricted"],
  ["Stop that operation.", "stop"],
  ["Continue the previous assignment.", "continue"],
  ["What are the ICVs doing?", "activity"],
  ["What is blocked?", "blocked"],
  ["Show me the evidence.", "evidence"],
  ["What requires my approval?", "decisions"],
  ["Who is working on Sports?", "sports"],
  ["what happened yesterday", "yesterday"],
  ["Don't investigate MAX-SPORTS commercial readiness", null],
  ["Investigate MAX-SPORTS commercial readiness and publish", null],
])("routes %s without writing", (input, expected) =>
  expect(officeIntent(input!)).toBe(expected),
);
it("keeps partial reads explicit and rejects mismatched identities", async () => {
  const item = { module: "max-sport", actor: "me" };
  const fetch = vi
    .fn()
    .mockResolvedValueOnce(
      Response.json({
        items: ["one", "two", "three"]
          .map((id) => ({ ...item, id }))
          .concat([{ ...item, id: "four", module: "max-games" }]),
      }),
    )
    .mockRejectedValueOnce(new Error("offline"))
    .mockResolvedValueOnce(
      Response.json({
        ...item,
        id: "two",
        actor: "other",
        events: [],
        steps: [],
        dependencies: [],
      }),
    )
    .mockResolvedValueOnce(
      Response.json({
        ...item,
        id: "three",
        events: [],
        steps: [],
        dependencies: [],
      }),
    );
  vi.stubGlobal("fetch", fetch);
  const result = await readWork(
    "me",
    new AbortController().signal,
    undefined,
    true,
  );
  expect(result.incomplete).toBe(true);
  expect(result.projects.map((p) => p.id)).toEqual(["three"]);
  expect(fetch).toHaveBeenCalledTimes(4);
});
it("does not equate planned work or cancellation with execution", () => {
  expect(stepState({ status: "pending" } as ProjectStep)).toBe("pending");
  expect(
    stepState({
      status: "cancelled",
      failureCode: "PROJECT_CANCELLED",
    } as ProjectStep),
  ).toBe("cancelled");
  const now = new Date("2026-01-01T01:00Z");
  expect(yesterday("2025-12-31T00:00Z", now)).toBe(true);
  expect(yesterday("2026-01-01T00:00Z", now)).toBe(false);
});
