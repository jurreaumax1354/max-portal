import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { SVGRenderer } from "three/addons/renderers/SVGRenderer.js";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import type { ProofWorld } from "../../../../../max-core/world/proof";

const ids = ["player", "resident", "obstacle"] as const;
type Entity = (typeof ids)[number];
type Props = {
  world: ProofWorld;
  selected: Entity;
  onSelect: (id: Entity) => void;
};
const colors = { player: "#45ddff", resident: "#ffbe67", obstacle: "#9e91df" };
const position = (world: ProofWorld, id: Entity) =>
  id === "obstacle" ? { x: 3, y: 3 } : world[id].position;

function createView(host: HTMLElement, stats: HTMLElement, lost: () => void) {
  // Keep identical camera, math and geometry on clients without WebGL2.
  const surface = document.createElement("canvas");
  const context = surface.getContext("webgl2", { antialias: true });
  const renderer = context
    ? new THREE.WebGLRenderer({ canvas: surface, context })
    : new SVGRenderer();
  const canvas = renderer.domElement;
  canvas.style.cssText = "display:block;width:100%;height:100%;cursor:grab";
  canvas.addEventListener("webglcontextlost", lost);
  host.appendChild(canvas);
  if (renderer instanceof THREE.WebGLRenderer)
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));

  const scene = new THREE.Scene();
  const light = new THREE.DirectionalLight(0xffecda, 2.2);
  light.position.set(3, 8, 4);
  scene.add(light, new THREE.HemisphereLight(0xf8fbff, 0x6876cb, 1.65));
  const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 100);
  camera.position.set(5, 8, 10);
  const controls = new OrbitControls(camera, host);
  controls.minDistance = 2;
  controls.maxDistance = 40;
  controls.maxPolarAngle = Math.PI * 0.48;

  function add(shape: THREE.BufferGeometry, color: string, y: number) {
    const mesh = new THREE.Mesh(
      shape,
      new THREE.MeshStandardMaterial({ color }),
    );
    mesh.position.y = y;
    scene.add(mesh);
    return mesh;
  }
  add(new THREE.BoxGeometry(7, 0.16, 7), "#283853", -0.08).renderOrder = -2;
  const grid = new THREE.GridHelper(7, 7, 0x687ca5, 0x687ca5);
  grid.position.y = 0.01;
  grid.renderOrder = -1;
  scene.add(grid);
  const entities = {
    player: add(
      new THREE.CapsuleGeometry(0.25, 0.6, 6, 16),
      colors.player,
      0.55,
    ),
    resident: add(
      new THREE.CapsuleGeometry(0.25, 0.6, 6, 16),
      colors.resident,
      0.55,
    ),
    obstacle: add(new THREE.BoxGeometry(0.8, 1.2, 0.8), colors.obstacle, 0.6),
  };
  // A face marker makes inspection rotation visible without changing model state.
  for (const id of ids) {
    const marker = add(new THREE.BoxGeometry(0.22, 0.1, 0.08), "#16233a", 0.18);
    marker.position.z = id === "obstacle" ? 0.4 : 0.25;
    entities[id].add(marker);
  }
  const ring = add(new THREE.RingGeometry(0.55, 0.62, 48), "#ffffff", 0.025);
  ring.rotation.x = -Math.PI / 2;
  let selected: Entity = "player";
  let select: Props["onSelect"];
  let frame = 0;
  function draw() {
    if (frame) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      const start = performance.now();
      renderer.render(scene, camera);
      stats.textContent =
        (context ? "WebGL" : "3D · SVG fallback") +
        " · CPU render submission " +
        (performance.now() - start).toFixed(1) +
        " ms";
    });
  }
  const resize = new ResizeObserver(() => {
    if (!host.clientWidth || !host.clientHeight) return;
    camera.aspect = host.clientWidth / host.clientHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(host.clientWidth, host.clientHeight, false);
    draw();
  });
  resize.observe(host);
  controls.addEventListener("change", draw);
  const ray = new THREE.Raycaster();
  const start = new THREE.Vector2();
  host.onpointerdown = (e) => start.set(e.clientX, e.clientY);
  host.onpointerup = (e) => {
    if (start.distanceTo(new THREE.Vector2(e.clientX, e.clientY)) > 5) return;
    const rect = canvas.getBoundingClientRect();
    ray.setFromCamera(
      new THREE.Vector2(
        (2 * (e.clientX - rect.left)) / rect.width - 1,
        1 - (2 * (e.clientY - rect.top)) / rect.height,
      ),
      camera,
    );
    const hit = ray.intersectObjects(Object.values(entities), false)[0];
    const id = ids.find((key) => entities[key] === hit?.object);
    if (id) select(id);
  };

  return {
    update(props: Props) {
      const { world } = props;
      selected = props.selected;
      select = props.onSelect;
      scene.background = new THREE.Color(
        world.hour % 24 >= 6 && world.hour % 24 < 18 ? 0x172744 : 0x090d1b,
      );
      for (const id of ids) {
        const { x, y } = position(world, id);
        entities[id].position.set(x - 3, entities[id].position.y, y - 3);
      }
      ring.position.set(
        entities[selected].position.x,
        0.025,
        entities[selected].position.z,
      );
      draw();
    },
    actions: {
      "Orbit left": () => controls.rotateLeft(0.35),
      "Orbit right": () => controls.rotateLeft(-0.35),
      "Pan left": () => controls.pan(35, 0),
      "Pan right": () => controls.pan(-35, 0),
      "Zoom in": () => controls.dollyIn(0.8),
      "Zoom out": () => controls.dollyOut(0.8),
      "Rotate selection": () => {
        entities[selected].rotateY(Math.PI / 4);
        draw();
      },
      "Reset view": () => {
        for (const id of ids) entities[id].rotation.y = 0;
        controls.reset();
        draw();
      },
    },
    dispose() {
      cancelAnimationFrame(frame);
      resize.disconnect();
      controls.removeEventListener("change", draw);
      controls.dispose();
      host.onpointerdown = null;
      host.onpointerup = null;
      canvas.removeEventListener("webglcontextlost", lost);
      scene.traverse((item) => {
        if (item instanceof THREE.Mesh || item instanceof THREE.GridHelper) {
          item.geometry.dispose();
          const materials = Array.isArray(item.material)
            ? item.material
            : [item.material];
          materials.forEach((material) => material.dispose());
        }
      });
      if (renderer instanceof THREE.WebGLRenderer) renderer.dispose();
      canvas.remove();
    },
  };
}

export function RealityScene(props: Props) {
  return <SceneViewport key={props.world.id} {...props} />;
}

function SceneViewport(props: Props) {
  const { world, selected, onSelect } = props;
  const host = useRef<HTMLDivElement>(null);
  const stats = useRef<HTMLSpanElement>(null);
  const [view, setView] = useState<ReturnType<typeof createView>>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (failed || !host.current || !stats.current) return;
    try {
      const mounted = createView(host.current, stats.current, () =>
        setFailed(true),
      );
      setView(mounted);
      return () => {
        mounted.dispose();
        setView(undefined);
      };
    } catch {
      setFailed(true);
    }
  }, [failed]);
  useEffect(() => {
    view?.update({ world, selected, onSelect });
  }, [world, selected, onSelect, view]);

  return (
    <>
      <div
        hidden={failed}
        ref={host}
        style={{ height: "clamp(250px, 40vh, 600px)" }}
        aria-label="3D view of the fictional world"
      />
      {failed ? (
        <>
          <p role="status">
            3D is unavailable in this browser. The map remains available.
          </p>
          <div
            style={{
              width: "min(100%, 340px)",
              margin: "auto",
              display: "grid",
              gridTemplateColumns: "repeat(7,1fr)",
              aspectRatio: "1",
            }}
          >
            {Array.from({ length: 49 }, (_, index) => {
              const here = ids.filter((id) => {
                const { x, y } = position(world, id);
                return x + y * 7 === index;
              });
              return (
                <div
                  key={index}
                  style={{
                    background: "#15213a",
                    border: "1px solid #384969",
                    display: "flex",
                  }}
                >
                  {here.map((id) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => onSelect(id)}
                      aria-label={"Select " + id + " on map"}
                      aria-pressed={selected === id}
                      style={{
                        color: "#10152b",
                        background: colors[id],
                        flex: 1,
                        padding: 0,
                        minWidth: 0,
                        outline:
                          selected === id ? "2px solid white" : undefined,
                      }}
                    >
                      {id[0].toUpperCase()}
                    </button>
                  ))}
                </div>
              );
            })}
          </div>
          <button type="button" onClick={() => setFailed(false)}>
            Retry 3D
          </button>
        </>
      ) : (
        <small>
          <span ref={stats} /> · Drag to orbit, Shift-drag to pan, scroll to
          zoom.
        </small>
      )}
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          gap: ".4rem",
          marginBlock: ".5rem",
        }}
      >
        {ids.map((id) => (
          <button
            type="button"
            key={id}
            aria-pressed={selected === id}
            style={{ borderBottom: "3px solid " + colors[id] }}
            onClick={() => onSelect(id)}
          >
            {id[0].toUpperCase() + id.slice(1)}
          </button>
        ))}
        {!failed &&
          view &&
          Object.entries(view.actions).map(([name, run]) => (
            <button key={name} type="button" onClick={run}>
              {name}
            </button>
          ))}
      </div>
    </>
  );
}

export default function WorldScene({ world }: { world: ProofWorld }) {
  const [selected, setSelected] = useState<Entity>("player");
  return (
    <RealityScene world={world} selected={selected} onSelect={setSelected} />
  );
}
