import { useEffect, useRef, useState } from "react";
import * as THREE from "three";

type Props = { beacons: boolean[]; viewpoint: number; onToggle(index: number): void };
const positions = [[-3.2, 0, 0], [0, 0, -2.5], [3.2, 0, 0]] as const;
const colors = [0xffbb55, 0x78dfc7, 0xb0a0ff];
const views = [[0, 9, 14], [-8, 5, 9], [8, 5, 9]] as const;

export default function SignalGarden({ beacons, viewpoint, onToggle }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const click = useRef(onToggle); click.current = onToggle;
  const update = useRef<(beacons: boolean[], view: number) => void>(() => {});
  const latest = useRef({ beacons, viewpoint }); latest.current = { beacons, viewpoint };
  const [unavailable, setUnavailable] = useState(false);

  useEffect(() => {
    const target = host.current;
    if (!target || unavailable) return;
    let renderer: THREE.WebGLRenderer;
    try { renderer = new THREE.WebGLRenderer({ antialias: true }); }
    catch { setUnavailable(true); return; }
    setUnavailable(false);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    target.append(renderer.domElement);
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x172c3b);
    scene.add(new THREE.HemisphereLight(0xcdefff, 0x293b38, 2.4));
    const camera = new THREE.PerspectiveCamera(40, 1, .1, 100);
    const geometries: THREE.BufferGeometry[] = [];
    const materials: THREE.Material[] = [];
    const add = (geometry: THREE.BufferGeometry, color: number, x: number, y: number, z: number, parent: THREE.Object3D = scene) => {
      geometries.push(geometry);
      const material = new THREE.MeshStandardMaterial({ color, roughness: .65 });
      materials.push(material);
      const mesh = new THREE.Mesh(geometry, material); mesh.position.set(x, y, z); parent.add(mesh); return mesh;
    };
    add(new THREE.CylinderGeometry(8, 8.5, .7, 48), 0x365e53, 0, -.4, 0);
    const paths = add(new THREE.TorusGeometry(4.7, .08, 8, 64), 0x82a7a1, 0, .04, 0); paths.rotation.x = Math.PI / 2;
    const lamps: THREE.MeshStandardMaterial[] = [];
    const targets: THREE.Group[] = [];
    positions.forEach(([x, y, z], index) => {
      const group = new THREE.Group(); group.position.set(x, y, z); group.userData.beacon = index; scene.add(group); targets.push(group);
      add(new THREE.CylinderGeometry(.75, .9, .25, 20), 0x789087, 0, .1, 0, group);
      add(new THREE.CylinderGeometry(.18, .3, 1.7, 16), 0xa3b6a2, 0, 1, 0, group);
      const lamp = add(new THREE.IcosahedronGeometry(.55, 1), colors[index]!, 0, 2.15, 0, group);
      lamps.push(lamp.material as THREE.MeshStandardMaterial);
    });
    let frame = 0;
    const invalidate = () => { if (!frame) frame = requestAnimationFrame(() => {
      frame = 0;
      renderer.render(scene, camera);
      renderer.domElement.dataset.beacons = JSON.stringify(targets.map(item => {
        const point = item.position.clone().add(new THREE.Vector3(0, 2, 0)).project(camera);
        return { x: (point.x + 1) / 2, y: (1 - point.y) / 2 };
      }));
    }); };
    const observer = new ResizeObserver(() => {
      if (!target.clientWidth || !target.clientHeight) return;
      renderer.setSize(target.clientWidth, target.clientHeight, false);
      camera.aspect = target.clientWidth / target.clientHeight; camera.updateProjectionMatrix(); invalidate();
    });
    observer.observe(target);
    update.current = (values, view) => {
      camera.position.fromArray(views[view] ?? views[0]); camera.lookAt(0, 0, 0);
      lamps.forEach((lamp, i) => { lamp.emissive.set(values[i] ? colors[i]! : 0x000000); lamp.emissiveIntensity = values[i] ? .75 : 0; });
      invalidate();
    };
    update.current(latest.current.beacons, latest.current.viewpoint);
    let down: { x: number; y: number } | null = null;
    const pointerDown = (event: PointerEvent) => { if (event.isPrimary && event.button === 0) down = { x: event.clientX, y: event.clientY }; };
    const pointerUp = (event: PointerEvent) => {
      if (!down || Math.hypot(event.clientX - down.x, event.clientY - down.y) > 6) { down = null; return; }
      down = null;
      const rect = renderer.domElement.getBoundingClientRect();
      const pointer = new THREE.Vector2((event.clientX - rect.left) / rect.width * 2 - 1, -(event.clientY - rect.top) / rect.height * 2 + 1);
      const ray = new THREE.Raycaster(); ray.setFromCamera(pointer, camera);
      let hit: THREE.Object3D | null = ray.intersectObjects(targets, true)[0]?.object ?? null;
      while (hit && hit.userData.beacon === undefined) hit = hit.parent;
      if (typeof hit?.userData.beacon === "number") click.current(hit.userData.beacon);
    };
    const lost = (event: Event) => { event.preventDefault(); setUnavailable(true); };
    renderer.domElement.addEventListener("pointerdown", pointerDown);
    renderer.domElement.addEventListener("pointerup", pointerUp);
    renderer.domElement.addEventListener("webglcontextlost", lost);
    return () => {
      cancelAnimationFrame(frame); observer.disconnect(); update.current = () => {};
      renderer.domElement.removeEventListener("pointerdown", pointerDown);
      renderer.domElement.removeEventListener("pointerup", pointerUp);
      renderer.domElement.removeEventListener("webglcontextlost", lost);
      geometries.forEach(geometry => geometry.dispose()); materials.forEach(material => material.dispose());
      renderer.dispose(); renderer.domElement.remove();
    };
  }, [unavailable]);
  useEffect(() => update.current(beacons, viewpoint), [beacons, viewpoint]);
  return <>{unavailable && <p role="status">3D is unavailable. Use the garden controls below. <button type="button" onClick={() => setUnavailable(false)}>Retry 3D garden</button></p>}<div className="world-scene" hidden={unavailable} ref={host} role="img" aria-label="A garden with three colored beacons. Use the beacon controls to light them." /></>;
}
