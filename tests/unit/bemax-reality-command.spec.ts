import { expect, it } from "vitest";
import { realityCommand } from "../../apps/pages/src/bemax/routing/reality-command";
import { declaredSource } from "../../apps/pages/src/spatial/source-contract";

it("shows the catalog without treating an MVE request as authorization", () => {
  expect(realityCommand("Inspect MVE")).toEqual({ target: "sources" });
  expect(realityCommand("activate MVE")).toBeNull();
  expect(realityCommand("inspect MVE and start execution")).toBeNull();
  expect(realityCommand("move player east")).toEqual({
    target: "player",
    direction: "east",
  });
  expect(realityCommand("move player east in saved world")).toBeNull();
});

it("rejects ambiguous identities, unsupported availability and malformed metadata", () => {
  const item = {
    id: "MVE",
    availability: "PLANNED",
    owners: [],
    dependencies: [],
    description: "Synthetic declaration",
  };
  expect(
    declaredSource([{ ...item, id: "MAX-VIEW", aliases: ["MVE"] }], "MVE"),
  ).toBeUndefined();
  expect(declaredSource([item, item], "MVE")).toBeUndefined();
  expect(
    declaredSource([{ ...item, availability: "LIVE" }], "MVE"),
  ).toBeUndefined();
  expect(declaredSource([{ ...item, owners: [null] }], "MVE")).toBeUndefined();
  expect(declaredSource([{ ...item, execute: true }], "MVE")).toEqual({
    availability: "PLANNED",
    owners: [],
    dependencies: [],
    description: "Synthetic declaration",
  });
});
