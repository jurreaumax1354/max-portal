import { expect, it } from "vitest";
import modules from "../../registries/modules/index.json";
import icvs from "../../registries/icvs/index.json";
import { checkSpaceLinks } from "../../runtime/topology/space-links";

it("resolves legacy sports topology while keeping module and ICV identities separate", () => {
  const report = checkSpaceLinks([...modules.modules, "icv-sports"], [...icvs.icvs, "max-data"]);
  expect(report.links).toContainEqual({ source: "topology", relation: "node", target: "max-sports", indexed: true });
  expect(report.unresolved).toEqual([
    { source: "max-sports", relation: "depends_on", target: "max-data", indexed: false },
    { source: "max-sports", relation: "eligible_icv", target: "icv-sports", indexed: false },
  ]);
});

it("detects missing workflow members and recomputes after index recovery", () => {
  const extended = [...modules.modules, "max-data"];
  const agents = [...icvs.icvs, "icv-sports"];
  expect(checkSpaceLinks(extended, agents.filter(id => id !== "writer-icv")).unresolved)
    .toEqual([{ source: "report-generation", relation: "step", target: "writer-icv", indexed: false }]);
  expect(checkSpaceLinks(extended, agents).unresolved).toEqual([]);
  expect(() => checkSpaceLinks([...extended, "max-sport"], agents)).toThrow("ambiguous");
});
