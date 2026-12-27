import { expect, it } from "vitest";
import { playerSplit } from "../../services/sports-data/qualification/player-split";
it("audits sealed identities without labels and rejects late reports, correlated sequences and opponent leakage", () => {
  const time = (day: number) => new Date(Date.UTC(2020, 0, day)).toISOString();
  const row = (day: number) => ({
    kickoff: time(day),
    available: time(day + 1),
    game: "game" + day,
    sequences: ["drive" + day],
    opponent: "team" + day,
  });
  const protocol = { trained: time(3), frozen: time(6), unseenOpponents: true };
  const groups = { train: [row(1)], validation: [row(4)], sealed: [row(7)] };
  expect(playerSplit(groups, protocol).sealed).toEqual(["game7"]);
  for (const patch of [
    { kickoff: time(6) },
    { game: "game1" },
    { opponent: "team4" },
    { sequences: ["drive1"] },
  ]) {
    expect(() =>
      playerSplit({ ...groups, sealed: [{ ...row(7), ...patch }] }, protocol),
    ).toThrow();
  }
  expect(() =>
    playerSplit(
      { ...groups, validation: [{ ...row(4), available: time(7) }] },
      protocol,
    ),
  ).toThrow();
});
