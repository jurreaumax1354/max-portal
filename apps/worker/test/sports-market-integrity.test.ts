import { describe, expect, it } from "vitest";
import type { Trial } from "../../../services/sports-accuracy/holdout";
import { gradeLine } from "../../../services/sports-data/twins/validation";

const trial: Trial = {
  game: "synthetic-game",
  sport: "NFL",
  teams: ["home", "away"],
  model: "synthetic-model",
  trainingEnd: "2099-01-01T00:00:00.000Z",
  inputAsOf: "2099-01-02T00:00:00.000Z",
  issued: "2099-01-02T01:00:00.000Z",
  start: "2099-01-03T00:00:00.000Z",
  forecastId: "forecast",
  resultId: "result",
  settled: "2099-01-03T04:00:00.000Z",
  home: 24,
  away: 21,
  p: 0.6,
};
const quote = {
  game: trial.game,
  source: "fixture://line",
  published: "2099-01-02T00:30:00.000Z",
  observed: "2099-01-02T00:45:00.000Z",
  homeSpread: -3,
  total: 44,
};

describe("synthetic market grading integrity", () => {
  it("preserves valid spread, total, push and abstention outcomes", () => {
    expect(gradeLine(trial, quote, "home")).toBe("PUSH");
    expect(gradeLine(trial, quote, "over")).toBe("WIN");
    expect(gradeLine(trial, quote, "under")).toBe("LOSS");
    expect(gradeLine({ ...trial, p: null }, quote, "away")).toBe("ABSTAIN");
  });

  it.each([
    ["future evidence", { inputAsOf: "2099-01-02T02:00:00.000Z" }],
    ["future training", { trainingEnd: "2099-01-02T02:00:00.000Z" }],
    ["malformed evidence time", { inputAsOf: "invalid" }],
    ["invalid probability", { p: NaN }],
    ["probability over one", { p: 1.1 }],
    ["negative score", { home: -1 }],
    ["fractional score", { away: 1.5 }],
  ])("rejects %s before grading", (_name, change) => {
    expect(() => gradeLine({ ...trial, ...change }, quote, "home")).toThrow();
  });

  it("rejects an unsupported market selection", () => {
    expect(() => gradeLine(trial, quote, "other" as "home")).toThrow();
  });
});
