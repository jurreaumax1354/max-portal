// @vitest-environment jsdom
import { renderToStaticMarkup } from "react-dom/server";
import { StaticRouter } from "react-router-dom";
import { expect, it } from "vitest";
import { ChessDetail, ChessListing, matchesChess } from "../chess/ChessProduct";

it("surfaces one bundled result in the appropriate searches and collections", () => {
  expect(matchesChess("games", " MAX-Chess ", 0)).toBe(true);
  expect(matchesChess("products", "chess 3D", 0)).toBe(true);
  expect(matchesChess("games", "chess", 1)).toBe(false);
  expect(matchesChess("games", "football", 0)).toBe(false);
  expect(matchesChess("sports", "", 0)).toBe(false);
});

it("routes discovery and details to the one arena without selling a release", () => {
  document.body.innerHTML = renderToStaticMarkup(
    <StaticRouter location="/games"><ChessListing /><ChessDetail /></StaticRouter>,
  );
  expect([...document.links].map(link => link.getAttribute("href"))).toEqual([
    "/max-chess", "/product/max-chess", "/games#catalog", "/max-chess",
    "/max-chess#3d-board", "/max-chess#position-analysis", "/max-chess#studio", "/max-chess#tournament",
  ]);
  expect(document.body.textContent).toContain("Local play only");
  expect(document.querySelector("form,button")).toBeNull();
});
