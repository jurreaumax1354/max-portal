import { useEffect, useRef, useState } from "react";
import * as T from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { surface } from "../../pages/sports/broadcast/venue";
import type { Frame } from "../../../../../services/sports-data/twins/gridiron";

export default function GridironScene({
  frame,
  start,
}: {
  frame: Frame;
  start: number;
}) {
  const host = useRef<HTMLDivElement>(null);
  const update = useRef<(f: Frame) => void>(() => {});
  const [error, setError] = useState(false);
  useEffect(() => {
    const el = host.current!;
    let renderer: T.WebGLRenderer;
    try {
      renderer = new T.WebGLRenderer({ antialias: true });
    } catch {
      setError(true);
      return;
    }
    el.appendChild(renderer.domElement);
    const scene = new T.Scene(),
      camera = new T.PerspectiveCamera(48, 1, 0.1, 400);
    scene.background = new T.Color(0xb3d7eb);
    scene.add(new T.HemisphereLight(0xffffff, 0x9fbac6, 2.4));
    const light = new T.DirectionalLight(0xffffff, 2);
    light.position.set(-12, 30, 16);
    scene.add(light);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(start + 4, 0, 5);
    camera.position.set(start - 17, 23, 28);
    controls.maxPolarAngle = 1.54;
    controls.minDistance = 5;
    controls.maxDistance = 130;
    controls.update();
    function add(
      geometry: T.BufferGeometry,
      color: number,
      x = 0,
      y = 0,
      z = 0,
    ) {
      const m = new T.Mesh(geometry, new T.MeshStandardMaterial({ color }));
      m.position.set(x, y, z);
      scene.add(m);
      return m;
    }
    const field = surface(true);
    const texture = new T.DataTexture(
      new Uint8Array(field.pixels.buffer),
      field.width,
      field.pixels.length / field.width,
    );
    texture.colorSpace = T.SRGBColorSpace;
    texture.flipY = true;
    texture.minFilter = T.LinearFilter;
    texture.needsUpdate = true;
    const plane = add(new T.PlaneGeometry(120, 53.33), 0xffffff, 50);
    plane.rotation.x = -Math.PI / 2;
    plane.material.map = texture;
    function box(
      x: number,
      y: number,
      z: number,
      w: number,
      h: number,
      d: number,
      color: number,
    ) {
      add(new T.BoxGeometry(w, h, d), color, x, y, z);
    }
    for (const side of [-1, 1]) {
      const x = 50 + side * 60;
      box(x, 1.6, 0, 0.22, 3.2, 0.22, 0xffce24);
      box(x, 3.2, 0, 0.2, 0.2, 6.4, 0xffce24);
      for (const z of [-3.1, 3.1]) box(x, 6, z, 0.2, 5.6, 0.2, 0xffce24);
      for (let i = 0; i < 14; i++) {
        const color = i % 4 === 0 ? 0x547c94 : 0x183452;
        box(50, i * 0.7, side * (30 + i), 124, 1, 1.2, color);
        box(50 + side * (63 + i), i * 0.7, 0, 1.2, 1, 88, color);
      }
    }
    const markers = [0xffbd22, 0x30e0ff, 0xff5252, 0xff5252].map((c) =>
      add(new T.CapsuleGeometry(0.65, 1), c),
    );
    const ball = add(new T.SphereGeometry(0.44), 0x632911);
    ball.scale.x = 1.45;
    const render = () => renderer.render(scene, camera);
    update.current = (f) => {
      [f.qb, f.receiver, f.edge, f.safety].forEach(([x, z], i) =>
        markers[i].position.set(x, 1.15, z),
      );
      ball.position.set(f.ball[0], f.height + 0.5, f.ball[1]);
      render();
    };
    controls.addEventListener("change", render);
    const resize = new ResizeObserver(() => {
      const w = el.clientWidth;
      if (!w) return;
      camera.aspect = w / 360;
      camera.updateProjectionMatrix();
      renderer.setSize(w, 360);
      render();
    });
    resize.observe(el);
    return () => {
      resize.disconnect();
      controls.dispose();
      scene.traverse((m) => {
        if (m instanceof T.Mesh) {
          m.geometry.dispose();
          m.material.dispose();
        }
      });
      texture.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, [start]);
  useEffect(() => update.current(frame), [frame, start]);
  return (
    <div ref={host} style={{ width: "100%", overflow: "hidden" }}>
      {error && <p role="alert">WebGL unavailable. Use the frame log below.</p>}
    </div>
  );
}
