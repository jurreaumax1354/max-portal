import { lazy, Suspense, useState } from "react";
import type { DistrictProps } from "./districts";
import SceneBoundary from "./SceneBoundary";

const Garden = lazy(() => import("./SignalGarden"));
const names = ["Amber", "Mint", "Violet"];
const viewpoints = ["Overlook", "West path", "East path"];

export default function GardenDistrict({ show3D, enable3D, read, write }: DistrictProps) {
  const [beacons, setBeacons] = useState(() => {
    const saved = read("beacons");
    return Array.isArray(saved) && saved.length === names.length && saved.every(v => typeof v === "boolean")
      ? saved as boolean[] : names.map(() => false);
  });
  const [viewpoint, setViewpoint] = useState(() => {
    const saved = read("viewpoint");
    return typeof saved === "number" && Number.isInteger(saved) && saved >= 0 && saved < viewpoints.length ? saved : 0;
  });

  function toggle(index: number) {
    const next = beacons.map((value, i) => i === index ? !value : value);
    write("beacons", next);
    setBeacons(next);
  }

  return <section aria-label="Signal Garden experience">
    <p>Explore the garden and light all three beacons. Select a beacon in the scene or use the controls.</p>
    {show3D ? <SceneBoundary message="The garden scene could not load. Use the garden controls below.">
      <Suspense fallback={<p role="status">Loading Signal Garden…</p>}>
        <Garden beacons={beacons} viewpoint={viewpoint} onToggle={toggle} />
      </Suspense>
    </SceneBoundary> : <p>Use the controls to explore the garden. <button type="button" onClick={enable3D}>Show 3D garden</button></p>}
    <div className="garden-controls" role="group" aria-label="Garden viewpoints">
      {viewpoints.map((label, index) => <button type="button" key={label} aria-pressed={viewpoint === index} onClick={() => {
        write("viewpoint", index);
        setViewpoint(index);
      }}>{label}</button>)}
    </div>
    <div className="garden-controls" role="group" aria-label="Garden beacons">
      {names.map((label, index) => <button type="button" key={label} aria-pressed={beacons[index]} onClick={() => toggle(index)}>{label} beacon: {beacons[index] ? "on" : "off"}</button>)}
    </div>
    <p role="status">{beacons.every(Boolean) ? "The garden circuit is complete." : `${beacons.filter(Boolean).length} of 3 beacons lit.`}</p>
  </section>;
}
