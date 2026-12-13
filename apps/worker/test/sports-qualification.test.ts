import { expect, it } from "vitest";
import {
  qualify,
  impact,
  type Frame,
} from "../../../services/sports-data/nfl-qualification";
const t = (day: number) => new Date(Date.UTC(2099, 0, day)).toISOString();
function game(n: number): Frame {
  const opponent = "club" + n;
  return {
    id: "d" + n,
    target: "target" + n,
    focus: "north",
    opponent,
    start: t(n * 3),
    cutoff: t(n * 3 + 2),
    version: "a",
    links: [0, 1, 2, 3].map((unit) => {
      const focal = unit === 0 || unit === 3,
        id = n + "-" + unit;
      return {
        unit,
        game: "prior" + id,
        team: focal ? "north" : opponent,
        rival: "rival" + id,
        date: t(3 * n),
        published: t(3 * n + 1),
        observed: t(3 * n + 1),
        ingested: t(3 * n + 1),
        play: "1",
        observation: "obs" + id,
        source: "fixture://" + id,
        hash: "play" + id,
        digest: "packet" + id,
        drive: "drive",
        possession: "series",
        pressure: unit < 2,
        reason: null,
        measures: ["pressure"],
      };
    }),
  };
}
const run = (...fs: Frame[]) => qualify(fs, t(1), t(15));
it("separates scoped IDs and reproduces fingerprints across frame order", async () => {
  const a = await run(game(1), game(2));
  expect(a.status).toBe("QUALIFIED_FOR_RESEARCH_COMPARISON");
  expect(a.counts.games).toHaveLength(8);
  expect(a.counts.games).toContain("prior2-3");
  expect(a.counts).toMatchObject({ drives: 8, possessions: 8, plays: 8 });
  expect((await run(game(2), game(1))).fingerprint).toBe(a.fingerprint);
});
it("flags shared opponents, windows and cross-measure reuse without adding plays", async () => {
  const b = game(2);
  b.opponent = "club1";
  b.start = t(4);
  for (const x of b.links) if (x.team === "club2") x.team = b.opponent;
  b.links[0].measures.push("sack");
  b.links[0].rival = game(1).links[0].rival;
  const q = await run(game(1), b);
  expect(q.status).toBe("QUALIFIED_WITH_DEPENDENCY_WARNING");
  expect(q.warnings).toEqual(
    expect.arrayContaining([
      "measurementReuse",
      "opponents",
      "overlaps",
      "rivals",
    ]),
  );
  expect(q.counts.plays).toBe(8);
});
it("links repeated packets, fingerprints and plays across dossier IDs", async () => {
  const q = await run(game(1), { ...game(1), id: "copy", target: "other" });
  expect(q.status).toBe("DEPENDENT_EVIDENCE");
  expect(q.warnings).toEqual(
    expect.arrayContaining([
      "games",
      "sources",
      "fingerprints",
      "observations",
      "exact",
      "plays",
      "playHashes",
    ]),
  );
  expect(q.removed).toHaveLength(4);
  expect(q.raw?.units[0].plays).toBe(2);
  expect(q.adjusted?.units[0].plays).toBe(1);
});
it("retains distinct plays from a reused game", async () => {
  const b = game(2);
  b.start = t(3);
  b.links[0] = {
    ...game(1).links[0],
    play: "2",
    hash: "other",
    source: "other",
    digest: "new",
    observation: "new",
  };
  const q = await run(game(1), b);
  expect(q.status).toBe("DEPENDENT_EVIDENCE");
  expect(q.removed).toEqual([]);
});
it("withholds unknown identity and independently reports missing cluster membership", async () => {
  const a = game(1);
  a.links[0].drive = null;
  a.links[1].possession = null;
  const q = await run(a, game(2));
  expect(q.counts.unknownDrive).toBe(1);
  expect(q.drive).toBeNull();
  expect(q.possession).toBeNull();
  a.links[0].play = "";
  expect((await run(a, game(2))).status).toBe("INSUFFICIENT_IDENTITY");
});
it("withholds conflicting repeated play outcomes", async () => {
  const b = game(1);
  b.id = "conflict";
  b.links[0].pressure = false;
  const q = await run(game(1), b);
  expect(q.status).toBe("UNASSESSABLE");
  expect(q.adjusted).toBeNull();
});
it("refuses version pooling", async () => {
  const q = await run(game(1), { ...game(2), version: "b" });
  expect(q.status).toBe("INCOMPATIBLE_EVIDENCE_VERSION");
  expect(q.raw).toBeNull();
});
it("bounds windows, excludes future publication, observation and ingestion", async () => {
  for (const k of ["published", "observed", "ingested"] as const) {
    const a = game(1);
    a.links[0][k] = t(6);
    const q = await qualify([a, game(2)], t(1), t(5));
    expect(q.excluded).toHaveLength(2);
    expect(q.status).toBe("INSUFFICIENT_COVERAGE");
    expect(q.included).toHaveLength(3);
    expect(q.adjusted).toBeNull();
  }
  expect(
    (await qualify([game(1), game(2)], t(6), t(8))).counts.targets,
  ).toEqual(["target2"]);
});
it("does not fill missing opportunities", async () => {
  const a = game(1);
  a.links[0].pressure = null;
  a.links[0].reason = "unknown opportunity";
  const q = await run(a, game(2));
  expect(q.excluded[0].reason).toBe("unknown opportunity");
  expect(q.raw).toBeNull();
});
for (const [events, expected] of [
  [4, "CONSISTENT"],
  [2, "WEAKENS"],
  [1, "DISAPPEARS"],
  [0, "REVERSES"],
] as const)
  it(`cluster adjustment ${expected}`, async () => {
    const fs = [game(1), game(2)];
    for (const f of fs) {
      const first = f.links[0];
      for (let i = 1; i <= 8; i++)
        f.links.push({
          ...first,
          hash: first.hash + i,
          play: String(i + 1),
          pressure: i <= 4 || i - 4 <= events,
          drive: i <= 4 ? "drive" : "d" + i,
          possession: i <= 4 ? "series" : "s" + i,
        });
      const other = f.links[2];
      for (let i = 1; i <= 4; i++)
        f.links.push({
          ...other,
          play: String(i + 1),
          hash: other.hash + i,
          pressure: i <= 2,
        });
    }
    const q = await run(...fs);
    expect(q.counts.drives).toBeLessThan(q.counts.raw);
    expect(q.drive).toEqual(q.possession);
    expect(impact(q.raw!.defense, q.drive!.defense)).toBe(expected);
    expect(impact(q.raw!.defense, null)).toBe("UNASSESSABLE");
  });
