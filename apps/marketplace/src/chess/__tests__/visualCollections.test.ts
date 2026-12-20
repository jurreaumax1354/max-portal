import { Chess, type PieceSymbol } from "chess.js";
import { Box3, Group, Mesh, Vector3 } from "three";
import { expect, it } from "vitest";
import { createBoardStage } from "../visuals/boardStage";
import { adjacentMove, applyMoveFrame, captureSquare, originFor } from "../visuals/moveAnimation";
import { createPieceModels } from "../visuals/pieceModels";
import { boardFinishes, collections, defaultAppearance, environments } from "../visuals/presets";

it("builds each original collection in both renderer budgets, with shared geometry and opposing finishes", () => {
  const kinds: PieceSymbol[] = ["p", "r", "n", "b", "q", "k"];
  const counts = [8, 2, 2, 2, 1, 1];
  for (const software of [true, false]) {
    const silhouettes = new Set<string>();
    for (const id of Object.keys(collections) as Array<keyof typeof collections>) {
      const kit = createPieceModels(id, software);
      let triangles = 0;
      const signatures = [];
      for (const [index, kind] of kinds.entries()) {
        const white = new Group();
        const black = new Group();
        kit.dress(white, kind, "w");
        kit.dress(black, kind, "b");
        const [a, b] = [white.children as Mesh[], black.children as Mesh[]];
        expect(a.length).toBeGreaterThanOrEqual(3);
        expect(a.map(mesh => mesh.geometry)).toEqual(b.map(mesh => mesh.geometry));
        expect(a[0].material).not.toBe(b[0].material);
        for (const piece of [white, black]) {
          const size = new Box3().setFromObject(piece).getSize(new Vector3());
          expect(size.x).toBeLessThan(.97);
          expect(size.z).toBeLessThan(.97);
          expect(size.y).toBeGreaterThan(.8);
          expect(size.y).toBeLessThan(1.46);
        }
        const geometryCounts = a.map(({ geometry }) => (geometry.index?.count ?? geometry.attributes.position.count) / 3);
        triangles += 2 * counts[index] * geometryCounts.reduce((sum, n) => sum + n, 0);
        signatures.push(geometryCounts.join(":"));
      }
      silhouettes.add(signatures.join("|"));
      expect(triangles).toBeLessThan(software ? 40_000 : 130_000);
      kit.dispose();
    }
    expect(silhouettes.size).toBe(5);
  }
});

it("applies an environment and independent finish without replacing tiles or target materials", () => {
  const stage = createBoardStage(false);
  const tile = stage.tiles.get("e4")!;
  tile.material = stage.materials.selected;
  const selection = tile.material.color.getHex();
  for (const environment of Object.keys(environments) as Array<keyof typeof environments>) {
    stage.apply({ ...defaultAppearance, environment });
    const entry = environments[environment];
    expect(stage.scene.background).toMatchObject({ isColor: true });
    expect(stage.materials.light.color.getHex()).toBe(boardFinishes[entry.board].light[0]);
    expect(stage.tiles.get("e4")).toBe(tile);
    expect(tile.material.color.getHex()).toBe(selection);
  }
  stage.apply({ ...defaultAppearance, environment: "simulation", finish: "marble" });
  expect(stage.materials.dark.color.getHex()).toBe(boardFinishes.marble.dark[0]);
  expect(stage.tiles.size).toBe(64);
  stage.dispose();
});

it("animates only consecutive authoritative moves, with both castling squares and the exact en passant victim", () => {
  const castle = new Chess("r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1");
  const move = castle.move("O-O");
  expect(adjacentMove(move.before, move.after, false, move)).toBe(move);
  expect(adjacentMove(move.after, move.before, false, move)).toBeUndefined();
  expect(adjacentMove(move.before, move.after, true, move)).toBeUndefined();
  expect([originFor(move, "g1"), originFor(move, "f1"), originFor(move, "a8")]).toEqual(["e1", "h1", undefined]);

  const game = new Chess("4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 2");
  expect(captureSquare(game.move("exd6"))).toBe("d5");
  const mover = new Group();
  const ghost = new Group();
  const layer = new Group().add(ghost);
  const from = new Vector3(0, 0, 0);
  const to = new Vector3(2, 0, 0);
  applyMoveFrame([{ piece: mover, from, to, lift: .5 }], layer, .5);
  expect(mover.position.toArray()).toEqual([1, .5, 0]);
  expect(ghost.scale.x).toBeLessThan(1);
  applyMoveFrame([{ piece: mover, from, to, lift: .5 }], layer, 1);
  expect(mover.position.toArray()).toEqual(to.toArray());
});
