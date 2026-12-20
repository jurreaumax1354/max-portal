import { expect, test } from "../fixtures";

test("shared Chromium executes a synthetic match without writing the Arena draft", async ({ page, baseURL }) => {
  await page.goto(new URL("/max-chess", baseURL).href);
  await expect(page.getByRole("region", { name: "Chess game" })).toBeVisible();
  const outcome = await page.evaluate(async modulePath => {
    const { createLocalMatchAuthority } = (await import(modulePath)) as typeof import(
      "../../../apps/marketplace/src/chess/localMatchAuthority"
    );
    const { authority, players } = createLocalMatchAuthority(["white-fixture", "black-fixture"]);
    const white = players.get("white-fixture")!;
    const black = players.get("black-fixture")!;
    const draft = () => sessionStorage.getItem("max-draft-v1:marketplace-tab:chess-game-pgn");
    const before = draft();
    const match = authority.create(white);
    if (!match.ok) throw new Error(match.code);
    const matchId = match.value.matchId;
    const active = authority.join(matchId, black);
    if (!active.ok) throw new Error(active.code);
    const command = { commandId: "browser-white-1", expectedVersion: active.value.version,
      playerId: white.playerId, matchId, san: "e4" };
    const accepted = authority.move(white, command);
    authority.disconnect(matchId, black);
    return {
      accepted, recovered: authority.reconnect(matchId, black), duplicate: authority.move(white, command),
      sameDraft: before === draft(),
    };
  }, "/src/chess/localMatchAuthority.ts");
  expect(outcome.accepted).toMatchObject({ ok: true, value: { version: 2, turn: "b", history: [{ san: "e4" }] } });
  expect(outcome.recovered).toEqual(outcome.accepted);
  expect(outcome.duplicate).toEqual({ ok: false, code: "duplicate-command" });
  expect(outcome.sameDraft).toBe(true);
});
