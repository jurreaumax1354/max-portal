import { Link } from "react-router-dom";
import { useGovernor } from "../layouts/GovernorLayout";
import "./max-games.css";
import ProofWorldPanel from "../components/proof-world/ProofWorldPanel";

export default function MaxGames() {
  const { role } = useGovernor();
  return (
    <section className="max-games" aria-label="MAX-GAMES workspace">
      <div className="max-games__backlinks">
        {role === "Governor" && <Link to="/portal/mission-control">← Mission Control</Link>}
        <Link to="/portal/domains/max-chess">MAX-CHESS · Battle Studio</Link>
        <Link to="/portal/bemax">Ask BEEMAX ↗</Link>
      </div>
      <header className="max-games__hero">
        <div>
          <span className="max-games__eyebrow">THE MAX ECOSYSTEM / MAX-GAMES</span>
          <h1>Create games.<br /><em>Build what’s next.</em></h1>
          <p>Use BEEMAX, specialist ICVs and Portal to plan games and apps, explore simulations and prepare work for the Marketplace.</p>
          <div className="max-games__actions">
            <Link to="/portal/factory">Open Product Factory <span aria-hidden="true">↗</span></Link>
            <Link to="/portal/bemax">Ask BEEMAX <span aria-hidden="true">↗</span></Link>
          </div>
        </div>
        <div className="max-games__mark" aria-hidden="true"><span>MAX</span><small>GAMES</small></div>
      </header>
      <section className="max-games__intro" aria-labelledby="games-now-title">
        <div>
          <span className="max-games__eyebrow">EXPLORE TODAY</span>
          <h2 id="games-now-title">Create and explore.</h2>
        </div>
        <p>Plan games and apps, then explore the tools available today. The first playable game is still to be built.</p>
      </section>
      <div className="max-games__grid">
        <article className="max-games__card">
          <span className="max-games__card-label">01 / BUILD</span>
          <h3>Product Factory</h3>
          <p>Track a game or app from idea through review. Build and QA need a connected executor.</p>
          <Link to="/portal/factory">Open Product Factory <span aria-hidden="true">↗</span></Link>
        </article>
        <article className="max-games__card">
          <span className="max-games__card-label">02 / SIMULATE</span>
          <h3>MAX-SIM</h3>
          <p>Compare hypothetical outcomes using assumptions you choose.</p>
          <Link to="/portal/max-sim">Open scenario lab <span aria-hidden="true">↗</span></Link>
        </article>
        <article className="max-games__card">
          <span className="max-games__card-label">03 / EXPLORE</span>
          <h3>MAX-SPORTS</h3>
          <p>Explore a fictional basketball replay and sports scenarios.</p>
          <Link to="/portal/domains/max-sports">Open sports workspace <span aria-hidden="true">↗</span></Link>
        </article>
        <article className="max-games__card">
          <span className="max-games__card-label">04 / DISCOVER</span>
          <h3>Marketplace</h3>
          <p>Visit the ecosystem storefront and its operations workspace.</p>
          <Link to="/portal/marketplace">Open Marketplace <span aria-hidden="true">↗</span></Link>
        </article>
      </div>
      <ProofWorldPanel canWrite={role === "Governor"} />
      <section className="max-games__next" aria-labelledby="games-icv-title">
        <div><span className="max-games__eyebrow">SPECIALIST COLLABORATION</span><h2 id="games-icv-title">Work with ICVs</h2></div>
        <p>BEEMAX can queue a supervised research, analysis, writing and review project. Starting work requires configured services and Governor review.</p>
        {role === "Governor" && <Link to="/portal/mission-control">Open Mission Control <span aria-hidden="true">↗</span></Link>}
      </section>
      <section className="max-games__next" aria-labelledby="games-next-title">
        <div><span className="max-games__eyebrow">IN DEVELOPMENT</span><h2 id="games-next-title">The first playable</h2></div>
        <p>Build an interactive game-engine experience with suitable assets and controls, connected to the MAX ecosystem.</p>
        <Link to="/portal/divisions/max-games">Open division centre <span aria-hidden="true">↗</span></Link>
      </section>
    </section>
  );
}
