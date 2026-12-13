import { at, enroll } from "./sports-matchup.fixture";
import {
  freezeMatchup,
  observe,
  type ObservationInput,
} from "../src/sports-matchup";
import { assessSicm } from "../src/sports-sicm";

export const request = (snapshotId: string, team = "h") => ({
  scope: "SYNTHETIC_RESEARCH" as const,
  snapshotId,
  team,
  version: "nfl-panel-v1" as const,
});
// Literal paired facts, independent of the executable rule catalog. No real teams or feeds.
const facts: [ObservationInput["category"], string, string][] = [
  ["form", "plannedPass", "1100"],
  ["form", "executedPass", "1101"],
  ["stat", "lateThirdDownConverted", "1110"],
  ["stat", "lateThirdDownTurnover", "0010"],
  ["lineup", "starterAbsent", "1100"],
  ["lineup", "replacementChanged", "0110"],
  ["stat", "generatedPressure", "1111"],
  ["stat", "allowedPressure", "1011"],
  ["form", "trailingDriveTurnover", "0100"],
  ["form", "forcedTurnoverWhileLeading", "1010"],
  ["stat", "improvedExplosivePlays", "1111"],
  ["stat", "allowedExplosivePlay", "1111"],
];
export function fact(
  o: ObservationInput,
  team: string,
  category: ObservationInput["category"],
  field: string,
  bits: string,
  hour = 6,
): ObservationInput {
  const value = {
    priorGame: `synthetic-earlier-${team}`,
    ended: at(-24),
    quarters: {
      first: bits[0] === "1",
      second: bits[1] === "1",
      third: bits[2] === "1",
      fourth: bits[3] === "1",
    },
  };
  return {
    ...o,
    team,
    category,
    field,
    value,
    reference: `fixture://panel/${team}/${field}/${hour}`,
    published: at(hour),
    observed: at(hour + 1),
    ingested: at(hour + 2),
    raw: { synthetic: true, team, field, value },
  };
}
export async function seedPanels(db: D1Database) {
  const o = await enroll(db);
  for (const team of ["h", "a"]) {
    await observe(db, {
      ...o,
      team,
      value: team,
      raw: { synthetic: true, team },
      reference: "fixture://team/" + team,
    });
    for (const [category, field, bits] of facts) {
      const delayed = team === "a" && field === "allowedExplosivePlay";
      const input = fact(
        o,
        team,
        category,
        field,
        team === "a" && field === "generatedPressure" ? "0000" : bits,
        delayed ? 12 : 6,
      );
      if (field === "replacementChanged") input.quality = "reported";
      await observe(db, input);
    }
  }
  return o;
}
export async function history(db: D1Database) {
  const records = [];
  for (const hour of [10, 16]) {
    const snap = await freezeMatchup(db, "research", at(hour));
    for (const team of ["h", "a"])
      records.push(await assessSicm(db, request(snap.id, team)));
  }
  return records;
}
