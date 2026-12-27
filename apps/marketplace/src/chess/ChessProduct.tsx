import { useEffect } from "react";
import { Link } from "react-router-dom";

// A bundled first-party experience, never a payable release or a customer entitlement.
export const chessProduct = {
  slug: "max-chess",
  arena: "/max-chess",
  detail: "/product/max-chess",
  title: "MAX-CHESS",
  summary: "Play on one device with a friend or face MAX Practice. Switch between 2D and 3D, replay your moves and explore Stockfish lines.",
  limits: "Local play only. Historical MAX-QGA scoring and online matchmaking are unavailable.",
} as const;

export function matchesChess(category: string, query: string, cursor: number) {
  if (cursor !== 0 || (category !== "products" && category !== "games")) return false;
  const terms = query.toLowerCase().trim().split(/[\s-]+/).filter(Boolean);
  const words = "max chess maxchess games practice 2d 3d replay stockfish analysis beemax qga research".split(" ");
  return terms.every(term => words.some(word => word.startsWith(term)));
}

const paths = [
  ["3d-board", "01", "Board room", "Play in 2D or 3D. Choose the pieces, rotate the board and explore variations. Software 3D is available on supported browsers."],
  ["position-analysis", "02", "Analysis lab", "Ask the local, rules-based BEEMAX guide about a position. Compare optional Stockfish lines and export the reconstructed MAX-QGA workbook."],
  ["studio", "03", "Match replay", "Review your moves in Battle Studio. Import a PGN or FEN from Play to study another game without replacing your match."],
  ["tournament", "04", "Competition", "Organise a four-player bracket on this device. Results are local and do not affect official ratings."],
] as const;

export function ChessListing() {
  return <article className="chess-feature" aria-label="MAX-CHESS">
    <div>
      <span>FEATURED EXPERIENCE / MAX-GAMES</span>
      <h2>MAX-<em>CHESS</em></h2>
      <p>{chessProduct.summary}</p>
      <div className="chess-entry-actions">
        <Link to={chessProduct.arena} aria-label="FEATURED EXPERIENCE / MAX-GAMES · Enter MAX-CHESS arena"><strong>Enter the arena ↗</strong></Link>
        <Link to={chessProduct.detail} data-catalog-slug={chessProduct.slug}>View details →</Link>
      </div>
      <small>{chessProduct.limits}</small>
    </div>
    <img src="/max-chess.svg" alt="" width="420" height="320" />
  </article>;
}

export function ChessDetail() {
  useEffect(() => { window.scrollTo(0, 0); }, []);
  return <article className="chess-product">
    <Link to="/games#catalog">← Marketplace games</Link>
    <div className="chess-feature">
      <div>
        <span>MAX-GAMES / BROWSER EXPERIENCE</span>
        <h1>MAX-<em>CHESS</em></h1>
        <p>{chessProduct.summary}</p>
        <Link to={chessProduct.arena}><strong>Enter the arena ↗</strong></Link>
        <small>{chessProduct.limits}</small>
      </div>
      <img src="/max-chess.svg" alt="" width="420" height="320" />
    </div>
    <nav aria-label="Explore MAX-CHESS">
      {paths.map(([fragment, number, name, description]) =>
        <Link key={fragment} to={chessProduct.arena + "#" + fragment}>
          <span>{number} /</span><h2>{name} ↗</h2><p>{description}</p>
        </Link>)}
    </nav>
    <p>Games stay in this browser tab. Export PGN before closing it. Saving a review to a Marketplace account requires sign-in and an explicit save.</p>
  </article>;
}
