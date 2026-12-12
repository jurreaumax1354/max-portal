import { Link } from "react-router-dom";
import { BemaxOperations } from "../components/bemax/BemaxOperations";
import { BemaxCommandOperations } from "../components/bemax/BemaxCommandOperations";

export default function BemaxConsole() {
  return (
    <section className="page-shell bemax-console">
      <div className="page-heading">
        <div>
          <div className="eyebrow">INTELLIGENCE WORKSPACE</div>
          <h1>BEEMAX Console<span className="title-dot">.</span></h1>
          <p>Review evidence and operational signals, or use BE-MAX to query and navigate the ecosystem.</p>
        </div>
        <Link className="button" to="/hud">Open Spatial HUD</Link>
      </div>
      <BemaxOperations />
      <BemaxCommandOperations />
    </section>
  );
}
