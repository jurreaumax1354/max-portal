import { NavLink, Route, Routes } from "react-router-dom";
import GameCenter from "./GameCenter";
import PredictionStudio from "./PredictionStudio";
import SimulationStudio from "./SimulationStudio";
import AccuracyCenter from "./AccuracyCenter";
import SportsOperations from "./SportsOperations";
import "./sports-portal.css";

const tabs = [
  { to: "games", label: "Game center" },
  { to: "predictions", label: "Predictions" },
  { to: "simulations", label: "Simulations" },
  { to: "accuracy", label: "Accuracy" },
  { to: "operations", label: "Mission control" },
];

export default function SportsPortalRouter() {
  return <section className="sports-portal" aria-label="MAX-SPORTS portal">
    <p><NavLink to="/portal/domains/max-sports">← MAX-SPORTS</NavLink></p>
    <nav className="sports-portal__nav" aria-label="Sports Suite">{tabs.map((tab) => <NavLink key={tab.to} to={`/portal/domains/max-sports/suite/${tab.to}`} end>{tab.label}</NavLink>)}</nav>
    <Routes>
      <Route index element={<GameCenter />} />
      <Route path="games" element={<GameCenter />} />
      <Route path="predictions" element={<PredictionStudio />} />
      <Route path="simulations" element={<SimulationStudio />} />
      <Route path="accuracy" element={<AccuracyCenter />} />
      <Route path="operations" element={<SportsOperations />} />
      <Route path="*" element={<GameCenter />} />
    </Routes>
  </section>;
}
