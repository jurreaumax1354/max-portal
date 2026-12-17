import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import type { Item } from "../../api";

type Display = Pick<Item, "slug" | "title">;
const empty: readonly Display[] = [];

function dispose(root: THREE.Object3D) {
  const resources = new Set<{ dispose(): void }>();
  root.traverse(object => {
    const mesh = object as THREE.Mesh;
    if (mesh.geometry) resources.add(mesh.geometry);
    if (mesh.material) {
      for (const material of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
        resources.add(material);
        for (const value of Object.values(material)) if (value instanceof THREE.Texture) resources.add(value);
      }
    }
  });
  resources.forEach(resource => resource.dispose());
}

export default function ShowroomScene({ displays = empty, onInspect, model }: {
  displays?: readonly Display[];
  onInspect?: (slug: string) => void;
  model?: `/showroom-assets/${string}.glb`;
}) {
  const host = useRef<HTMLDivElement>(null);
  const inspect = useRef(onInspect);
  inspect.current = onInspect;
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [modelLoading, setModelLoading] = useState(false);
  // Use only projected IDs and labels so unrelated district state does not recreate WebGL.
  const displayKey = JSON.stringify(displays.map(({ slug, title }) => ({ slug, title })));

  useEffect(() => {
    const target = host.current;
    if (!target || error) return;
    let renderer: THREE.WebGLRenderer;
    try { renderer = new THREE.WebGLRenderer({ antialias: true }); }
    catch { setError("3D displays are unavailable. Use the product list and details."); return; }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    target.append(renderer.domElement);
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x213947);
    scene.add(new THREE.HemisphereLight(0xf4fbff, 0x7b8176, 2.6));
    const light = new THREE.DirectionalLight(0xffffff, 2);
    light.position.set(4, 8, 4);
    scene.add(light);
    const camera = new THREE.PerspectiveCamera(40, 1, .1, 100);
    camera.position.set(0, 10, 18);
    camera.lookAt(0, 1, 0);
    const controller = new AbortController();
    const add = (geometry: THREE.BufferGeometry, color: number, x: number, y: number, z: number) => {
      const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color }));
      mesh.position.set(x, y, z);
      scene.add(mesh);
      return mesh;
    };
    add(new THREE.BoxGeometry(13, .4, 10), 0x596d67, 0, -.4, 0);
    const targets: THREE.Object3D[] = [];
    (JSON.parse(displayKey) as Display[]).forEach((item, index) => {
      const x = (index % 3 - 1) * 3.6, z = Math.floor(index / 3) * -3.5 + 1;
      const plinth = add(new THREE.BoxGeometry(2.4, 1.2, 1.7), 0x9bb9ad, x, .4, z);
      plinth.userData.slug = item.slug;
      targets.push(plinth);
      const label = document.createElement("canvas");
      label.width = 512; label.height = 128;
      const ctx = label.getContext("2d");
      if (ctx) {
        ctx.fillStyle = "#172c38"; ctx.fillRect(0, 0, 512, 128);
        ctx.fillStyle = "#ffffff"; ctx.font = "bold 34px sans-serif"; ctx.textAlign = "center";
        ctx.fillText(item.title.slice(0, 54), 256, 78, 470);
        const sign = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(label) }));
        sign.scale.set(2.8, .7, 1); sign.position.set(x, 1.65, z);
        sign.userData.slug = item.slug;
        targets.push(sign);
        scene.add(sign);
      }
    });
    let frame = 0;
    const invalidate = () => {
      if (!frame) frame = requestAnimationFrame(() => {
        frame = 0;
        try { renderer.render(scene, camera); }
        catch { setError("3D rendering stopped. Use the product list and details."); }
      });
    };
    const size = () => {
      if (!target.clientWidth || !target.clientHeight) return;
      renderer.setSize(target.clientWidth, target.clientHeight, false);
      camera.aspect = target.clientWidth / target.clientHeight;
      camera.updateProjectionMatrix();
      invalidate();
    };
    const observer = new ResizeObserver(size);
    observer.observe(target);
    size();
    const activate = (event: MouseEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const ray = new THREE.Raycaster();
      ray.setFromCamera(new THREE.Vector2((event.clientX - rect.left) / rect.width * 2 - 1,
        1 - (event.clientY - rect.top) / rect.height * 2), camera);
      const slug = ray.intersectObjects(targets)[0]?.object.userData.slug;
      if (typeof slug === "string") inspect.current?.(slug);
    };
    const lost = (event: Event) => {
      event.preventDefault();
      setError("The 3D context was lost. Use the product list and details.");
    };
    renderer.domElement.addEventListener("click", activate);
    renderer.domElement.addEventListener("webglcontextlost", lost);
    if (model) {
      setModelLoading(true);
      void (async () => {
        const { GLTFLoader } = await import("three/examples/jsm/loaders/GLTFLoader.js");
        const response = await fetch(model, { signal: controller.signal, redirect: "error" });
        if (!response.ok) throw new Error("Preview is unavailable");
        const data = await response.arrayBuffer();
        if (data.byteLength < 12 || data.byteLength > 2 * 1024 * 1024 ||
            new DataView(data).getUint32(0, true) !== 0x46546c67) throw new Error("Invalid GLB preview");
        const manager = new THREE.LoadingManager().setURLModifier(url => {
          if (/^(blob:|data:)/.test(url)) return url;
          throw new Error("External resources are not allowed in product previews");
        });
        const loaded = await new GLTFLoader(manager).parseAsync(data, "");
        if (controller.signal.aborted) { loaded.scenes.forEach(dispose); return; }
        if (loaded.scenes.length !== 1) {
          loaded.scenes.forEach(dispose);
          throw new Error("A preview must contain one scene");
        }
        const bounds = new THREE.Box3().setFromObject(loaded.scene);
        const extent = bounds.getSize(new THREE.Vector3()).length();
        if (!Number.isFinite(extent) || extent <= 0) {
          dispose(loaded.scene);
          throw new Error("Empty model");
        }
        const display = new THREE.Group();
        const scale = 5 / extent;
        display.scale.setScalar(scale);
        display.add(loaded.scene);
        display.position.copy(bounds.getCenter(new THREE.Vector3()).multiplyScalar(-scale));
        display.position.y += 2.6;
        scene.add(display);
        setModelLoading(false);
        invalidate();
      })().catch(() => {
        if (!controller.signal.aborted) {
          setModelLoading(false);
          setError("The 3D product preview is unavailable. Product details are still available.");
        }
      });
    }
    return () => {
      controller.abort(); observer.disconnect(); cancelAnimationFrame(frame);
      renderer.domElement.removeEventListener("click", activate);
      renderer.domElement.removeEventListener("webglcontextlost", lost);
      dispose(scene); renderer.dispose(); renderer.domElement.remove();
    };
  }, [displayKey, model, attempt, error]);

  return <>
    {error && <p role="status">{error} <button type="button" onClick={() => { setError(""); setAttempt(n => n + 1); }}>Retry 3D displays</button></p>}
    {!error && modelLoading && <p role="status">Loading product model…</p>}
    {!error && !model && <p>Choose a labeled display or use the product list. Displays represent listings, not product models.</p>}
    <div className="world-scene" hidden={!!error} ref={host} aria-hidden="true" />
  </>;
}
