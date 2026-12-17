import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { activeDistricts, type DistrictId, type WorldPose } from "./districts";

type Props = { initialPose: WorldPose; onPose(value: WorldPose): void; onOpen(id: DistrictId): void };
export default function WorldPlaza({ initialPose, onPose, onOpen }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const callbacks = useRef({ onPose, onOpen });
  callbacks.current = { onPose, onOpen };
  const movement = useRef<(x: number, z: number) => void>(() => {});
  const [unavailable, setUnavailable] = useState(false);

  useEffect(() => {
    const target = host.current;
    if (!target || unavailable) return;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true });
    } catch {
      setUnavailable(true);
      return;
    }
    setUnavailable(false);
    target.append(renderer.domElement);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xaac8be);
    scene.fog = new THREE.Fog(0xaac8be, 30, 75);
    const camera = new THREE.PerspectiveCamera(42, 1, .1, 100);
    camera.position.fromArray(initialPose.position);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.fromArray(initialPose.target);
    controls.minDistance = 8;
    controls.maxDistance = 36;
    controls.maxPolarAngle = Math.PI * .47;
    controls.enableDamping = false;
    controls.update();
    scene.add(new THREE.HemisphereLight(0xffffff, 0x465b4d, 2.2));
    const sun = new THREE.DirectionalLight(0xffedc9, 2.3);
    sun.position.set(-5, 15, 8);
    scene.add(sun);
    const geometries: THREE.BufferGeometry[] = [];
    const materials: THREE.Material[] = [];
    const material = (color: number) => { const value = new THREE.MeshStandardMaterial({ color, roughness: .7 }); materials.push(value); return value; };
    const add = (geometry: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, parent: THREE.Object3D = scene) => {
      geometries.push(geometry);
      const mesh = new THREE.Mesh(geometry, mat);
      mesh.position.set(x, y, z);
      parent.add(mesh);
      return mesh;
    };
    const grass = material(0x779d79), stone = material(0xe3dbc3), dark = material(0x344f45), gold = material(0xc5aa6e);
    add(new THREE.CylinderGeometry(12, 13, .7, 48), grass, 0, -.4, 0);
    add(new THREE.CylinderGeometry(3, 3.2, .25, 48), stone, 0, .06, 0);
    const center = add(new THREE.TorusGeometry(2.4, .05, 8, 64), gold, 0, .21, 0); center.rotation.x = Math.PI / 2;
    const targets: THREE.Group[] = [];
    for (const entry of activeDistricts) {
      const group = new THREE.Group();
      group.position.set(entry.hotspot.x, 0, entry.hotspot.z);
      group.userData.district = entry.id;
      scene.add(group);
      targets.push(group);
      add(new THREE.CylinderGeometry(2, 2.2, .35, 32), dark, 0, .15, 0, group);
      add(new THREE.CylinderGeometry(1.7, 1.8, .2, 32), stone, 0, .42, 0, group);
      const color = material(entry.hotspot.color);
      if (entry.hotspot.shape === "pawn") {
        add(new THREE.CylinderGeometry(.48, .8, 1.9, 24), color, 0, 1.5, 0, group);
        add(new THREE.SphereGeometry(.65, 24, 16), color, 0, 2.8, 0, group);
      } else if (entry.hotspot.shape === "pavilion") {
        for (const x of [-.85, .85]) add(new THREE.BoxGeometry(.35, 1.9, .45), color, x, 1.45, 0, group);
        add(new THREE.BoxGeometry(2.3, .38, 1.25), color, 0, 2.55, 0, group);
        add(new THREE.BoxGeometry(1.25, .32, 1.1), color, 0, .74, 0, group);
      } else {
        for (let i = 0; i < 3; i++) add(new THREE.ConeGeometry(.42, 1.4 + i * .35, 6), color, (i - 1) * .8, 1.3 + i * .18, 0, group);
      }
      const canvas = document.createElement("canvas");
      canvas.width = 512; canvas.height = 128;
      const ctx = canvas.getContext("2d");
      if (ctx) {
        ctx.fillStyle = "#183a32"; ctx.fillRect(0, 0, 512, 128);
        ctx.fillStyle = "#ffffff"; ctx.textAlign = "center"; ctx.font = "bold 42px sans-serif"; ctx.fillText(entry.title.toUpperCase(), 256, 79);
        const texture = new THREE.CanvasTexture(canvas);
        const label = new THREE.SpriteMaterial({ map: texture }); materials.push(label);
        const sprite = new THREE.Sprite(label); sprite.position.set(0, 4, 0); sprite.scale.set(4.8, 1.2, 1); group.add(sprite);
      }
    }
    let frame = 0;
    const draw = () => {
      frame = 0;
      renderer.render(scene, camera);
      const hotspots: Record<string, { x: number; y: number }> = {};
      for (const item of targets) {
        const point = item.position.clone().add(new THREE.Vector3(0, 1.5, 0)).project(camera);
        hotspots[item.userData.district as string] = { x: (point.x + 1) / 2, y: (1 - point.y) / 2 };
      }
      renderer.domElement.dataset.hotspots = JSON.stringify(hotspots);
    };
    const invalidate = () => { if (!frame) frame = requestAnimationFrame(draw); };
    const changed = () => {
      const value: WorldPose = { position: camera.position.toArray() as WorldPose["position"], target: controls.target.toArray() as WorldPose["target"] };
      callbacks.current.onPose(value);
      renderer.domElement.dataset.pose = JSON.stringify(value);
      invalidate();
    };
    controls.addEventListener("change", changed);
    const observer = new ResizeObserver(() => {
      if (!target.clientWidth || !target.clientHeight) return;
      renderer.setSize(target.clientWidth, target.clientHeight, false);
      camera.aspect = target.clientWidth / target.clientHeight;
      camera.updateProjectionMatrix();
      changed();
    });
    observer.observe(target);
    let down: { x: number; y: number } | null = null;
    const pointerDown = (event: PointerEvent) => { if (event.isPrimary && event.button === 0) down = { x: event.clientX, y: event.clientY }; };
    const pointerUp = (event: PointerEvent) => {
      if (!down || Math.hypot(event.clientX - down.x, event.clientY - down.y) > 6) { down = null; return; }
      down = null;
      const bounds = renderer.domElement.getBoundingClientRect();
      const pointer = new THREE.Vector2((event.clientX - bounds.left) / bounds.width * 2 - 1, -(event.clientY - bounds.top) / bounds.height * 2 + 1);
      const ray = new THREE.Raycaster(); ray.setFromCamera(pointer, camera);
      let hit: THREE.Object3D | null = ray.intersectObjects(targets, true)[0]?.object ?? null;
      while (hit && !hit.userData.district) hit = hit.parent;
      const id = hit?.userData.district;
      if (activeDistricts.some(entry => entry.id === id)) callbacks.current.onOpen(id as DistrictId);
    };
    const lost = (event: Event) => { event.preventDefault(); setUnavailable(true); };
    renderer.domElement.addEventListener("pointerdown", pointerDown);
    renderer.domElement.addEventListener("pointerup", pointerUp);
    renderer.domElement.addEventListener("webglcontextlost", lost);
    movement.current = (x, z) => {
      const forward = new THREE.Vector3(); camera.getWorldDirection(forward); forward.y = 0; forward.normalize();
      const right = new THREE.Vector3().crossVectors(forward, camera.up).normalize();
      const delta = forward.multiplyScalar(z).add(right.multiplyScalar(x));
      if (controls.target.clone().add(delta).length() > 9) return;
      camera.position.add(delta); controls.target.add(delta); controls.update(); changed();
    };
    changed();
    return () => {
      cancelAnimationFrame(frame); observer.disconnect();
      renderer.domElement.removeEventListener("pointerdown", pointerDown);
      renderer.domElement.removeEventListener("pointerup", pointerUp);
      renderer.domElement.removeEventListener("webglcontextlost", lost);
      controls.removeEventListener("change", changed);
      controls.dispose(); movement.current = () => {};
      geometries.forEach(value => value.dispose());
      materials.forEach(value => { if (value instanceof THREE.SpriteMaterial) value.map?.dispose(); value.dispose(); });
      renderer.dispose(); renderer.domElement.remove();
    };
  }, [initialPose, unavailable]);

  return <>
    {unavailable && <p role="status">3D is unavailable. Choose a destination from the list. <button type="button" onClick={() => setUnavailable(false)}>Retry 3D plaza</button></p>}
    <div className="world-scene" hidden={unavailable} ref={host} role="group" tabIndex={0} aria-label="3D world plaza. Drag to look around. Arrow keys move the viewpoint. Choose destinations from the list."
      onKeyDown={event => { const keys: Record<string, [number, number]> = { ArrowUp: [0, 1], w: [0, 1], ArrowDown: [0, -1], s: [0, -1], ArrowLeft: [-1, 0], a: [-1, 0], ArrowRight: [1, 0], d: [1, 0] }; const direction = keys[event.key]; if (direction) { event.preventDefault(); movement.current(...direction); } }} />
    {!unavailable && <div className="world-movement" aria-label="Move viewpoint">
      <button type="button" onClick={() => movement.current(0, 1)}>Forward</button>
      <button type="button" onClick={() => movement.current(-1, 0)}>Left</button>
      <button type="button" onClick={() => movement.current(0, -1)}>Back</button>
      <button type="button" onClick={() => movement.current(1, 0)}>Right</button>
    </div>}
  </>;
}
