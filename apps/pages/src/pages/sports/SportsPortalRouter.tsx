import { NavLink, Route, Routes, useLocation } from "react-router-dom";
import { lazy, Suspense } from "react";
import { useGovernor } from "../../layouts/GovernorLayout";
import Research from "./Research";
import GameCenter from "./GameCenter";
import PredictionStudio from "./PredictionStudio";
import SimulationStudio from "./SimulationStudio";
import AccuracyCenter from "./AccuracyCenter";
import SportsOperations from "./SportsOperations";
import CatalogFreshness from "./CatalogFreshness";
import "./sports-portal.css";

const Platform = lazy(() => import("./Platform"));
const OfflineDesk = lazy(() => import("./OfflineDesk"));
const tabs = [
  { to: "desk", label: "Intelligence Desk" },
  { to: "games", label: "Game center" },
  { to: "predictions", label: "Predictions" },
  { to: "simulations", label: "Simulations" },
  { to: "accuracy", label: "Accuracy" },
  { to: "operations", label: "Mission control" },
];

export default function SportsPortalRouter() {
  const governor = useGovernor().role === "Governor";
  const path = useLocation().pathname.replace(/\/$/, "");
  const showCatalog = /\/suite(?:\/(?:games|predictions|simulations|accuracy|operations))?$/.test(path);
  return <section className="sports-portal" aria-label="MAX-SPORTS portal">
    <p><NavLink to="/portal/domains/max-sports">← MAX-SPORTS</NavLink></p>
    <nav className="sports-portal__nav" aria-label="Sports Suite">{tabs.map((tab) => <NavLink key={tab.to} to={`/portal/domains/max-sports/suite/${tab.to}`} end>{tab.label}</NavLink>)}
      {governor && <NavLink to="/portal/domains/max-sports/suite/platform">Sports command centre</NavLink>}
      {governor && <NavLink to="/portal/domains/max-sports/suite/review">Granted investigations</NavLink>}
    </nav>
    {showCatalog && <CatalogFreshness />}
    <Routes>
      <Route path="desk" element={<Suspense fallback={<p>Loading offline desk…</p>}><OfflineDesk /></Suspense>} />
      <Route path="platform" element={governor ? <Suspense fallback={<p>Opening sports command centre…</p>}><Platform /></Suspense> : <p role="alert">Governor access required.</p>} />
      <Route path="review" element={governor ? <Research /> : <p role="alert">Governor access required.</p>} />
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
