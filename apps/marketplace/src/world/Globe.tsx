import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { chessSpaces, globe, type City, type PrivatePresence } from "../../../../contracts/globe";
import { ApiError, request } from "../api";
import { activeDistricts, type DistrictId } from "./districts";

function Persona({ city }: { city: City }) {
  const [visible, setVisible] = useState(false);
  const [message, setMessage] = useState("");
  useEffect(() => {
    if (!visible) return;
    const controller = new AbortController();
    const { signal } = controller;
    request<PrivatePresence>("/api/account/world?city=" + encodeURIComponent(city), { signal })
      .then(result => {
        if (signal.aborted) return;
        if (result.city !== city || result.visibility !== "self" || result.archetype !== globe.cities[city].archetype)
          throw new Error("Invalid representation");
        setMessage("Only you can see this badge: " + result.archetype);
      })
      .catch(error => {
        if (!signal.aborted) setMessage(error instanceof ApiError && error.status === 401
          ? "Sign in to view your badge." : "Badge unavailable.");
      });
    return () => controller.abort();
  }, [visible, city]);
  return <div>
    <label><input type="checkbox" checked={visible} onChange={event => {
      setVisible(event.target.checked);
      setMessage("");
    }} /> Show my private badge here</label>
    <div role="status">{visible ? message || "Checking account…" : "Presence hidden"}</div>
  </div>;
}

export default function Globe({ onOpen }: { onOpen(id: DistrictId): void }) {
  const [city, select] = useState<DistrictId>("chess");
  const current = activeDistricts.find(item => item.id === city)!;
  const { domain } = globe.cities[city];
  return <section className="living-globe" aria-label="MAX Living Digital Globe">
    <div className="globe-sphere" role="group" aria-label="Select a city">
      <svg viewBox="-100 -100 200 200" aria-hidden="true">
        {[32, 68, 99].map(radius => <g key={radius}>
          <ellipse rx={radius} ry="99" /><ellipse rx="99" ry={radius} />
        </g>)}
        {activeDistricts.map(({ id, hotspot: { x, z } }) =>
          <line key={id} x2={x * 11} y2={z * 10} stroke={id === city ? "#ffe6a6" : undefined} />)}
      </svg>
      {activeDistricts.map(({ id, title, hotspot: { x, z } }) =>
        <label key={id}
          style={{ left: (50 + x * 5.5) + "%", top: (50 + z * 5) + "%" }}
          ><input type="radio" name="globe-city" checked={city === id} onChange={() => select(id)} />{title}</label>)}
    </div>
    <div>
      <h2>MAX Living Digital Globe</h2>
      <div aria-live="polite">
        <p className="immersive-eyebrow">MAX / {domain} / {globe.platform}</p>
        <h3>{current.title}</h3>
        <p>{current.description} {current.accessibility}.</p>
      </div>
      <button type="button" onClick={() => onOpen(city)}>Enter {city === "chess" ? "arena" : "district"} →</button>
      {city === "chess" && <>
        <ul>{chessSpaces.map(([name, action, fragment]) =>
          <li key={fragment}><Link to={"/max-chess#" + fragment}>{name} · {action}</Link></li>)}</ul>
        <p>Planned · Clubs, player profiles, social spaces and live spectators</p>
      </>}
      <Persona key={city} city={city} />
      <small>Bundled destination · Live service status unknown</small>
    </div>
  </section>;
}
