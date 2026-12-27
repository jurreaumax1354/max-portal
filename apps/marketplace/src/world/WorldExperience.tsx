import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { activeDistricts, plannedDistricts, type DistrictId, type WorldPose } from "./districts";
import Globe from "./Globe";
import SceneBoundary from "./SceneBoundary";
import { readVisit, saveVisit } from "./worldVisit";
import "./world.css";

const Plaza = lazy(() => import("./WorldPlaza"));

export default function WorldExperience() {
  const location = useLocation();
  const navigate = useNavigate();
  const current = location.pathname.replace(/\/$/, "");
  const district = activeDistricts.find(item => current === item.path);
  const planned = plannedDistricts.find(item => current === item.path);
  const isPlaza = current === "/world";
  const [initialVisit] = useState(readVisit);
  const [show3D, setShow3D] = useState(initialVisit.show3D);
  const sessions = useRef(new Map<DistrictId, Map<string, unknown>>());
  const pose = useRef<WorldPose>(initialVisit.pose);
  const lastDestination = useRef<DistrictId | null>(initialVisit.last);
  const heading = useRef<HTMLHeadingElement>(null);
  const previousPath = useRef(current);
  const activeDistrict = useRef(district?.id);

  useEffect(() => {
    if (previousPath.current !== current) {
      const origin = activeDistrict.current ?? lastDestination.current;
      if (isPlaza && origin) {
        document.getElementById(`district-${origin}`)?.focus();
      } else {
        heading.current?.focus();
      }
      previousPath.current = current;
    }
    activeDistrict.current = district?.id;
    window.scrollTo(0, 0);
  }, [current, isPlaza, district]);

  useEffect(() => {
    const remember = () => saveVisit({ pose: pose.current, last: lastDestination.current, show3D });
    window.addEventListener("pagehide", remember);
    return () => window.removeEventListener("pagehide", remember);
  }, [show3D]);

  function changeMode(value: boolean) {
    setShow3D(value);
    saveVisit({ pose: pose.current, last: lastDestination.current, show3D: value });
  }

  function open(id: DistrictId) {
    const destination = activeDistricts.find(item => item.id === id);
    if (!destination) return;
    lastDestination.current = id;
    saveVisit({ pose: pose.current, last: id, show3D });
    navigate(destination.path);
  }
  function back() { navigate("/world"); }
  if (!isPlaza && !district) return <section className="immersive-world">
    <h1>{planned?.title ?? "Destination not found"}</h1>
    {planned && <p>{planned.loadFailure}</p>}
    <Link to="/world">Return to world</Link>
  </section>;

  const Experience = district?.experience;

  return <div className="immersive-world">
    {isPlaza ? <>
      <p className="immersive-eyebrow">MAX WORLD · EXPLORE</p>
      <h1 ref={heading} tabIndex={-1}>Choose your destination.</h1>
      <p>Explore the plaza or choose a place from the list. Your viewpoint is kept when you return.</p>
      <Globe onOpen={open} />
      {!show3D ? <button type="button" onClick={() => changeMode(true)}>Enter 3D plaza</button> : <button type="button" onClick={() => changeMode(false)}>Use destination list</button>}
      {show3D && <SceneBoundary message="The plaza could not load. Use the destination list."><Suspense fallback={<p role="status">Loading plaza…</p>}><Plaza initialPose={pose.current} onPose={value => { pose.current = value; }} onOpen={open} /></Suspense></SceneBoundary>}
      <nav aria-label="World destinations" className="district-list">
        {activeDistricts.map(item => <button id={`district-${item.id}`} type="button" key={item.id} onClick={() => open(item.id)}>
          <strong>{item.title}</strong><span>{item.description}</span><span aria-hidden="true">↗</span>
        </button>)}
      </nav>
      <section aria-labelledby="planned-destinations">
        <h2 id="planned-destinations">Planned destinations</h2>
        <ul>{plannedDistricts.map(item => <li key={item.id}><strong>{item.title}</strong> — {item.description}</li>)}</ul>
      </section>
      <Link to="/">Browse the Marketplace</Link>
    </> : <>
      <button className="return-plaza" type="button" onClick={back}>← Return to world</button>
      {district?.id !== "chess" && <p className="immersive-eyebrow">MAX WORLD · {district!.title}</p>}
      <h1 className={district?.id === "chess" ? "sr-only" : undefined} ref={heading} tabIndex={-1}>{district!.title}</h1>
      {Experience && district && <SceneBoundary key={district.id} message={district.loadFailure}>
        <Suspense fallback={<p role="status">Loading {district.title}…</p>}>
          <Experience show3D={show3D} enable3D={() => changeMode(true)}
            read={key => sessions.current.get(district.id)?.get(key)}
            write={(key, value) => {
              const session = sessions.current.get(district.id) ?? new Map<string, unknown>();
              session.set(key, value);
              sessions.current.set(district.id, session);
            }} />
        </Suspense>
      </SceneBoundary>}
    </>}
  </div>;
}
