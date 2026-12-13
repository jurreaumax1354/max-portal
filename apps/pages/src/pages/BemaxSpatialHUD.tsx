import { useState } from "react";
import { SpatialHUDPage } from "./SpatialHUDPage";
import { BemaxHud } from "../components/bemax/BemaxHud";

export function BemaxSpatialHUD() {
  const [panelOpen, setPanelOpen] = useState(location.hash !== "#max-chess");
  return (
    <>
      <SpatialHUDPage panelOpen={panelOpen} togglePanel={() => setPanelOpen((open) => !open)} />
      <aside id="spatial-bemax-panel" className="bemax-spatial-panel" aria-label="BEEMAX command panel" hidden={!panelOpen}>
        <BemaxHud />
      </aside>
    </>
  );
}
