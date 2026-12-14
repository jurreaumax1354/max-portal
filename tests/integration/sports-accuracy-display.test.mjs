import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { build } from "esbuild";

const page = await build({
  entryPoints: ["apps/pages/src/pages/sports/AccuracyCenter.tsx"],
  platform: "node",
  bundle: true,
  write: false,
  format: "cjs",
  jsx: "automatic",
  packages: "external",
  define: { "import.meta.env.VITE_API_URL": '""' },
});
const mod = { exports: {} };
new Function("module", "exports", "require", page.outputFiles[0].text)(
  mod,
  mod.exports,
  createRequire(import.meta.url),
);
const report = {
  kind: "synthetic-reconciliation",
  status: "published",
  records: [
    {
      id: "one",
      gameId: "game",
      assessmentId: null,
      status: "review",
      evidence: "ABSENT",
      projection: "current",
      recovery: "none",
      findings: [],
      missing: [],
      conflicts: [],
      invalid: [],
      incomplete: [],
      revisions: [
        { resultId: "r1", winCorrect: 1 },
        { resultId: "r2", winCorrect: 0 },
        { resultId: "r3", winCorrect: "1" },
        { resultId: "r4", winCorrect: "0" },
        { resultId: "r5", winCorrect: null },
        { resultId: null, winCorrect: "unexpected" },
      ],
    },
  ],
};
const html = renderToStaticMarkup(
  createElement(mod.exports.default, { report }),
);
for (const expected of [
  "r1: correct",
  "r2: incorrect",
  "r3: correct",
  "r4: incorrect",
  "r5: unavailable",
  "Unknown result: unavailable",
])
  assert.ok(html.includes(expected), expected);
assert.ok(!html.includes("r5: incorrect"));
console.log("Synthetic reconciliation display: passed");
