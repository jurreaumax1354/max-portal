import {
  lazy,
  Suspense,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  gridDirections,
  type GridDirection,
} from "../bemax/routing/reality-command";
import { useLocation } from "react-router-dom";
import {
  createProofWorld,
  applyWorldAction,
} from "../../../../max-core/world/proof";
import { ImmersiveVideo } from "../stream/ImmersiveVideo";
import { useGovernor } from "../layouts/GovernorLayout";
import Saved from "../components/proof-world/ProofWorldPanel";
import MaxSim from "../pages/MaxSim";
import { ComponentSources } from "./ComponentSources";
import { PeerView } from "./PeerView";
import "./reality.css";

const RealityScene = lazy(() =>
  import("../components/proof-world/WorldScene").then((m) => ({
    default: m.RealityScene,
  })),
);

const Chess = lazy(() =>
  import("./ChessPosition").then((m) => ({ default: m.ChessPosition })),
);

const views = {
  grid: "MAX PHYSICS",
  scenario: "MAX-SIM",
  saved: "MAX-VIRTUAL",
  peers: "PATH-B Sector",
  chess: "MAX Chess",
  sources: "Sources",
};
type View = keyof typeof views;
type Entity = "player" | "resident" | "obstacle";
function initial() {
  return createProofWorld("local-grid", "Grid lab", "Player");
}

function Surface({ title, children }: { title: string; children: ReactNode }) {
  const host = useRef<HTMLElement>(null);
  const [expanded, setExpanded] = useState(false);
  const [error, setError] = useState(false);
  useEffect(() => {
    function update() {
      setExpanded(document.fullscreenElement === host.current);
    }
    document.addEventListener("fullscreenchange", update);
    return () => document.removeEventListener("fullscreenchange", update);
  }, []);
  async function toggle() {
    setError(false);
    try {
      if (expanded) await document.exitFullscreen();
      else await host.current?.requestFullscreen();
    } catch {
      setError(true);
    }
  }
  return (
    <section className="reality-pane" aria-label={title} ref={host}>
      <header>
        <strong>{title}</strong>
        <button
          type="button"
          onClick={toggle}
          aria-label={(expanded ? "Exit fullscreen " : "Fullscreen ") + title}
        >
          {expanded ? "Restore" : "Fullscreen ↗"}
        </button>
      </header>
      {error && <p role="alert">Fullscreen unavailable in this browser.</p>}
      {children}
    </section>
  );
}

export function ImmersiveWorkspace({ ask }: { ask: () => void }) {
  const { actorId, role, token } = useGovernor();
  const { hash, key, state } = useLocation();
  const [preview, setPreview] = useState<GridDirection>();
  const [split, setSplit] = useState(50);
  const [world, setWorld] = useState(initial);
  const [view, setView] = useState<View>("grid");
  const [selected, select] = useState<Entity>("player");
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const id = hash.slice(1);
    setPreview(
      id === "player" && role === "Governor"
        ? gridDirections.find((d) => d === state?.gridPreview)
        : undefined,
    );
    if (id === "max-chess") setView("chess");
    else if (
      id === "scenario" ||
      id === "saved" ||
      id === "peers" ||
      id === "sources"
    )
      setView(id);
    else if (id === "player" || id === "resident" || id === "obstacle") {
      setView("grid");
      select(id);
    } else return;
    panel.current?.scrollIntoView({ block: "nearest" });
  }, [hash, key, state, role]);
  function resize(value: number) {
    setSplit(Math.max(30, Math.min(70, Math.round(value))));
  }
  const point =
    selected === "obstacle" ? { x: 3, y: 3 } : world[selected].position;
  return (
    <section
      id="max-reality"
      className="reality"
      aria-label="BEEMAX immersive workspace"
    >
      <div className="reality-heading">
        <h1>
          BEEMAX <span>/</span> MAX Reality
        </h1>
        <button onClick={ask}>Ask BEEMAX ↓</button>
      </div>
      <div
        className="reality-split"
        style={{
          gridTemplateColumns: split + "fr 18px " + (100 - split) + "fr",
        }}
      >
        <Surface title="01  /  Video">
          <ImmersiveVideo />
        </Surface>
        <div
          className="reality-divider"
          role="separator"
          aria-label="Resize video"
          aria-orientation="vertical"
          aria-valuemin={30}
          aria-valuemax={70}
          aria-valuenow={split}
          tabIndex={0}
          onPointerDown={(e) => e.currentTarget.setPointerCapture(e.pointerId)}
          onPointerMove={(e) => {
            if (e.currentTarget.hasPointerCapture(e.pointerId)) {
              const rect =
                e.currentTarget.parentElement!.getBoundingClientRect();
              resize(((e.clientX - rect.left - 9) * 100) / (rect.width - 18));
            }
          }}
          onDoubleClick={() => resize(50)}
          onKeyDown={(e) => {
            const next = (
              {
                ArrowLeft: split - 5,
                ArrowRight: split + 5,
                Home: 30,
                End: 70,
                Enter: 50,
              } as Record<string, number>
            )[e.key];
            if (typeof next === "number") {
              e.preventDefault();
              resize(next);
            }
          }}
        />
        <Surface title="02  /  MAX Reality">
          <div className="reality-tools">
            {(Object.keys(views) as View[]).map((id) => (
              <button
                key={id}
                aria-pressed={id === view}
                onClick={() => {
                  setPreview(undefined);
                  setView(id);
                }}
              >
                {views[id]}
              </button>
            ))}
          </div>
          <div className="reality-inspector" ref={panel} key={view}>
            <Suspense fallback={<p role="status">Opening scene…</p>}>
              {view === "grid" && (
                <>
                  <p className="reality-state">
                    SIMULATED · MAX-CORE / Grid v{world.modelVersion} · Hour{" "}
                    {world.hour}
                  </p>
                  {preview && role === "Governor" && (
                    <div className="reality-tools">
                      <strong>
                        BEEMAX · Move player {preview} one cell in the local
                        simulation?
                      </strong>
                      <button
                        onClick={() => {
                          setWorld((w) =>
                            applyWorldAction(w, {
                              type: "move",
                              direction: preview,
                            }),
                          );
                          setPreview(undefined);
                          select("player");
                        }}
                      >
                        Confirm local move
                      </button>
                      <button onClick={() => setPreview(undefined)}>
                        Cancel
                      </button>
                    </div>
                  )}
                  <RealityScene
                    world={world}
                    selected={selected}
                    onSelect={select}
                  />
                  <output>
                    {selected} · ({point.x}, {point.y}){" "}
                    {selected === "player"
                      ? "· velocity " +
                        world.player.velocity.x +
                        ", " +
                        world.player.velocity.y +
                        " cells/step"
                      : selected === "obstacle"
                        ? "· fixed collision boundary"
                        : "· " + world.resident.name}
                  </output>
                  <div className="reality-tools" inert={!!preview}>
                    {gridDirections.map((direction) => (
                      <button
                        key={direction}
                        onClick={() => {
                          select("player");
                          setWorld((w) =>
                            applyWorldAction(w, { type: "move", direction }),
                          );
                        }}
                      >
                        Move {direction}
                      </button>
                    ))}
                    <button
                      onClick={() =>
                        setWorld((w) =>
                          applyWorldAction(w, { type: "advance" }),
                        )
                      }
                    >
                      Advance hour
                    </button>
                    <button
                      onClick={() => {
                        setWorld(initial());
                        select("player");
                      }}
                    >
                      Reset grid
                    </button>
                  </div>
                  <p role="status">
                    {world.events.at(-1)} · Local only. Motion stops at walls
                    and the centre block.
                  </p>
                </>
              )}
              {view === "scenario" && (
                <>
                  <p>SIMULATED · Seeded comparison and recorded scenarios</p>
                  <MaxSim embedded />
                </>
              )}
              {view === "saved" && (
                <>
                  <p>MAX-VIRTUAL · SIMULATED worlds · Staff access</p>
                  <Saved canWrite={role === "Governor"} />
                </>
              )}
              {view === "sources" && <ComponentSources />}
              {view === "peers" && <PeerView />}
              {view === "chess" && (
                <div className="with-position">
                  <p>MAX Chess · Shared position inspection</p>
                  {actorId &&
                  token &&
                  (import.meta.env.DEV || token !== "dev-bypass") ? (
                    <Chess />
                  ) : (
                    <p>UNAVAILABLE · Staff sign-in required.</p>
                  )}
                </div>
              )}
            </Suspense>
          </div>
        </Surface>
      </div>
      <details>
        <summary>BEEMAX commands and source limits</summary>
        <p>
          Try “inspect obstacle”, “show MAX PHYSICS”, “show MAX-SIM” or “show
          MAX-VIRTUAL”. Use “inspect MVE” to check the module catalog. Governors
          can preview “move player east” on the local grid. Select a control to
          run a comparison or change a world.
        </p>
        <p>
          MAX RENDER · Portal rendering only. CONCEPTUAL · continuous force and
          material models. UNAVAILABLE · MVE source and verified industrial
          telemetry.
        </p>
      </details>
    </section>
  );
}
