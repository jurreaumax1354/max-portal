import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import "./marketplace-world.css";

export const worldDestinations = [
  { path: "/games", name: "Games", subtitle: "PLAY NEW WORLDS", color: 0xc7d895, x: -8, z: -6 },
  { path: "/apps", name: "Apps", subtitle: "MAKE MORE POSSIBLE", color: 0x92b8d1, x: 0, z: -10 },
  { path: "/art", name: "Art", subtitle: "CREATE FREELY", color: 0xe8b98f, x: 8, z: -6 },
  { path: "/media", name: "Media", subtitle: "FIND YOUR STORY", color: 0xcaa6c7, x: 9, z: 4 },
  { path: "/sports", name: "Sports", subtitle: "FOLLOW THE ACTION", color: 0xe4c878, x: 0, z: 9 },
  { path: "/institute", name: "Institute", subtitle: "KEEP EXPLORING", color: 0x86c7b6, x: -9, z: 4 },
];

type Props = { active: boolean; staticBackdrop: boolean; onOpen(path: string): void; onBrowse(): void };
export function MarketplaceWorld({ active, staticBackdrop, onOpen, onBrowse }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const open = useRef(onOpen);
  const move = useRef<(x: number, z: number) => void>(() => {});
  const [unavailable, setUnavailable] = useState(false);
  open.current = onOpen;

  useEffect(() => {
    const target = host.current;
    // The chess Arena owns the GPU while the world is just its backdrop.
    if (!target || staticBackdrop) return;
    let renderer: THREE.WebGLRenderer;
    try { renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" }); }
    catch { setUnavailable(true); return; }
    setUnavailable(false);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.25;
    target.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xb6c7aa);
    scene.fog = new THREE.Fog(0xb6c7aa, 36, 85);
    const camera = new THREE.PerspectiveCamera(42, 1, .1, 140);
    camera.position.set(19, 17, 25);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, 1, 0);
    controls.enableDamping = true; controls.dampingFactor = .08;
    controls.minDistance = 9; controls.maxDistance = 48;
    controls.maxPolarAngle = Math.PI * .46;
    controls.update();
    scene.add(new THREE.HemisphereLight(0xfff9e4, 0x536b58, 2.5));
    const sun = new THREE.DirectionalLight(0xffebc7, 2.9); sun.position.set(-12, 28, 15); scene.add(sun);
    const mats: THREE.Material[] = [];
    const geometries: THREE.BufferGeometry[] = [];
    const material = (color: number, roughness = .8, metalness = 0) => { const m = new THREE.MeshStandardMaterial({ color, roughness, metalness }); mats.push(m); return m; };
    const mesh = (geometry: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, parent: THREE.Object3D = scene) => { geometries.push(geometry); const object = new THREE.Mesh(geometry, mat); object.position.set(x,y,z); parent.add(object); return object; };
    const stone = material(0xe5e0ca), darkStone = material(0x80957a), grass = material(0x8ba575), gold = material(0xc7b77e, .35, .5), water = material(0x92b1a8, .8);
    mesh(new THREE.CylinderGeometry(20, 22, 1.3, 80), grass, 0,-.8,0);
    mesh(new THREE.CylinderGeometry(19.4, 19.8, .16, 80), material(0xb9c9a2), 0,-.08,0);
    mesh(new THREE.PlaneGeometry(180,180), water, 0,-1.7,0).rotation.x = -Math.PI/2;
    mesh(new THREE.CylinderGeometry(4.3,4.6,.34,64), darkStone, 0,.05,0);
    mesh(new THREE.CylinderGeometry(3.9,4.1,.3,64), stone, 0,.3,0);
    const ring = mesh(new THREE.TorusGeometry(3.4,.045,8,96), gold, 0,.48,0); ring.rotation.x = Math.PI/2;
    mesh(new THREE.CylinderGeometry(.52,.8,2.8,32), stone, 0,1.8,0);
    mesh(new THREE.IcosahedronGeometry(.8,1), gold, 0,3.75,0);
    const halo = mesh(new THREE.TorusGeometry(1.1,.06,8,64), gold, 0,3.75,0); halo.rotation.x = .5; halo.rotation.y = .35;
    const targets: THREE.Object3D[] = [];
    for (const dest of worldDestinations) {
      const direction = new THREE.Vector3(dest.x,0,dest.z); const len = direction.length();
      const walkway = mesh(new THREE.BoxGeometry(1.45,.07,len-3.8), stone, dest.x/2,.02,dest.z/2);
      walkway.rotation.y = Math.atan2(dest.x,dest.z);
      const group = new THREE.Group(); group.position.set(dest.x,0,dest.z); group.userData.path = dest.path; scene.add(group); targets.push(group);
      const color = material(dest.color, .55);
      mesh(new THREE.CylinderGeometry(2.5,2.8,.45,32), darkStone,0,.18,0,group);
      mesh(new THREE.CylinderGeometry(2.25,2.45,.22,32), stone,0,.5,0,group);
      mesh(new THREE.CylinderGeometry(1.45,1.55,2.3,6), color,0,1.75,0,group);
      mesh(new THREE.CylinderGeometry(1.8,1.8,.18,6), stone,0,3,0,group);
      mesh(new THREE.ConeGeometry(1.85,.8,6), color,0,3.47,0,group);
      mesh(new THREE.SphereGeometry(.16,12,8), gold,0,4.05,0,group);
      const canvas = document.createElement("canvas"); canvas.width=512; canvas.height=128;
      const ctx=canvas.getContext("2d");
      if (ctx) {
        ctx.fillStyle="#1f352b"; ctx.beginPath(); ctx.roundRect(8,8,496,112,30); ctx.fill();
        ctx.strokeStyle="#d9e8c2"; ctx.lineWidth=3; ctx.stroke(); ctx.fillStyle="#f7f7e9"; ctx.textAlign="center"; ctx.font="700 47px sans-serif"; ctx.fillText(dest.name.toUpperCase(),256,72);
        const texture = new THREE.CanvasTexture(canvas); const label = new THREE.SpriteMaterial({ map:texture, transparent:true }); mats.push(label);
        const sprite = new THREE.Sprite(label); sprite.position.set(0,4.75,0); sprite.scale.set(4.4,1.1,1); group.add(sprite);
      }
    }
    const trunk = material(0x765f49), leaves = material(0x597c5e);
    for (let i=0; i<34; i++) {
      const angle = i * 2.39996; const radius = 14.2 + (i % 4) * 1.1;
      const x=Math.sin(angle)*radius, z=Math.cos(angle)*radius;
      mesh(new THREE.CylinderGeometry(.09,.17,1.05,7),trunk,x,.55,z);
      mesh(new THREE.ConeGeometry(.62+(i%3)*.1,1.8,7),leaves,x,1.75,z);
    }
    for (let i=0; i<16; i++) {
      const angle=i*Math.PI/8, radius=24+(i%3)*4;
      mesh(new THREE.ConeGeometry(3+(i%3),3+(i%4),5),material(i%2 ? 0x9eaf99 : 0xaabca8),Math.sin(angle)*radius,-.15,Math.cos(angle)*radius);
    }
    const resize = () => { const w=target.clientWidth, h=target.clientHeight; if (!w || !h) return; renderer.setSize(w,h); camera.aspect=w/h; camera.updateProjectionMatrix(); };
    const observer = new ResizeObserver(resize); observer.observe(target); resize();
    let down: { x:number; y:number } | null = null;
    const pointerDown = (event: PointerEvent) => { down={ x:event.clientX, y:event.clientY }; };
    const pointerUp = (event: PointerEvent) => {
      if (!down || Math.hypot(event.clientX-down.x,event.clientY-down.y)>6) { down=null; return; }
      down=null; const bounds=renderer.domElement.getBoundingClientRect();
      const pointer=new THREE.Vector2((event.clientX-bounds.left)/bounds.width*2-1,-((event.clientY-bounds.top)/bounds.height)*2+1);
      const ray=new THREE.Raycaster(); ray.setFromCamera(pointer,camera);
      let hit: THREE.Object3D | null = ray.intersectObjects(targets,true)[0]?.object ?? null;
      while (hit && !hit.userData.path) hit=hit.parent;
      if (hit?.userData.path) open.current(hit.userData.path as string);
    };
    renderer.domElement.addEventListener("pointerdown",pointerDown); renderer.domElement.addEventListener("pointerup",pointerUp);
    move.current = (x,z) => {
      const forward = new THREE.Vector3(); camera.getWorldDirection(forward); forward.y=0; forward.normalize();
      const right = new THREE.Vector3().crossVectors(forward,camera.up).normalize();
      const delta = forward.multiplyScalar(z).add(right.multiplyScalar(x));
      const next=controls.target.clone().add(delta); if (next.length() > 18) return;
      camera.position.add(delta); controls.target.add(delta); controls.update();
    };
    const contextLost = (event: Event) => { event.preventDefault(); setUnavailable(true); };
    const contextRestored = () => setUnavailable(false);
    renderer.domElement.addEventListener("webglcontextlost", contextLost);
    renderer.domElement.addEventListener("webglcontextrestored", contextRestored);
    let frame=0; const render=() => { controls.update(); renderer.render(scene,camera); frame=requestAnimationFrame(render); }; render();
    return () => {
      cancelAnimationFrame(frame); observer.disconnect(); move.current=()=>{};
      renderer.domElement.removeEventListener("pointerdown",pointerDown); renderer.domElement.removeEventListener("pointerup",pointerUp);
      renderer.domElement.removeEventListener("webglcontextlost",contextLost); renderer.domElement.removeEventListener("webglcontextrestored",contextRestored);
      controls.dispose(); geometries.forEach(g=>g.dispose()); mats.forEach(m=> { if (m instanceof THREE.SpriteMaterial) m.map?.dispose(); m.dispose(); }); renderer.dispose(); renderer.domElement.remove();
    };
  }, [staticBackdrop]);

  return <div className={`marketplace-world ${active ? "is-active" : ""}`}>
    <div ref={host} className="world-canvas" inert={staticBackdrop} tabIndex={staticBackdrop ? -1 : 0} aria-label="3D Marketplace world. Drag to look around, scroll to zoom, or use the movement buttons. Choose a destination from the list." onKeyDown={event => {
      const directions: Record<string,[number,number]> = { w:[0,1], ArrowUp:[0,1], s:[0,-1], ArrowDown:[0,-1], a:[-1,0], ArrowLeft:[-1,0], d:[1,0], ArrowRight:[1,0] };
      const direction=directions[event.key]; if (direction) { event.preventDefault(); move.current(...direction); }
    }} />
    {(unavailable || staticBackdrop) && <svg className="world-fallback" viewBox="0 0 1440 820" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs><linearGradient id="fallback-sky" x2="0" y2="1"><stop stopColor="#cbd7bf"/><stop offset="1" stopColor="#94b2a4"/></linearGradient><linearGradient id="fallback-land" x2="0" y2="1"><stop stopColor="#bfcea8"/><stop offset="1" stopColor="#77947a"/></linearGradient></defs>
      <rect width="1440" height="820" fill="url(#fallback-sky)"/><circle cx="1130" cy="142" r="86" fill="#f5eac2" opacity=".7"/>
      <path d="M0 520L205 320 370 460 560 290 805 515 1010 350 1190 505 1340 380 1440 470V820H0Z" fill="#a4b9a6" opacity=".55"/>
      <ellipse cx="840" cy="620" rx="566" ry="148" fill="#638d80" opacity=".32"/>
      <path d="M327 482L805 246 1315 484 840 727Z" fill="#728e79"/><path d="M327 454L805 218 1315 456 840 699Z" fill="url(#fallback-land)"/>
      <path d="M564 380L840 507 1106 376M556 530L840 390 1117 537" fill="none" stroke="#e6e7d1" strokeWidth="18" opacity=".75"/>
      <ellipse cx="840" cy="455" rx="105" ry="51" fill="#e3e4cf"/><ellipse cx="840" cy="450" rx="79" ry="38" fill="#adbea2"/><path d="M826 445V355L840 325 854 355V445Z" fill="#f4f1db"/><circle cx="840" cy="319" r="19" fill="#d9c58b"/>
      {[{x:550,y:365,c:"#c4d494",name:"GAMES"},{x:802,y:270,c:"#9dc3d4",name:"APPS"},{x:1050,y:364,c:"#e7b893",name:"ART"},{x:1110,y:495,c:"#caa6c7",name:"MEDIA"},{x:835,y:600,c:"#e4c878",name:"SPORTS"},{x:552,y:515,c:"#88c5b4",name:"INSTITUTE"}].map(item => <g key={item.name} transform={`translate(${item.x} ${item.y})`}><ellipse cy="32" rx="89" ry="35" fill="#718e79"/><path d="M-70 10L0 -26 70 10 0 45Z" fill="#ece8d3"/><path d="M-42 -66L0 -88 42 -66 42 6 0 28 -42 6Z" fill={item.c}/><path d="M-50 -66L0 -100 50 -66 0 -42Z" fill="#f3eedb"/><rect x="-58" y="-130" width="116" height="30" rx="12" fill="#254437"/><text y="-110" textAnchor="middle" fill="#f7f7e9" fontSize="13" fontWeight="700" fontFamily="sans-serif">{item.name}</text></g>)}
    </svg>}
    {active && <>
      <div className="world-intro"><span>THE MAX ECOSYSTEM / WORLD 01</span><h1>Discover your <em>next.</em></h1><p>A world of ideas, experiences and possibilities. Choose a place to begin.</p><small>{unavailable ? "3D is unavailable in this browser. Choose a destination below." : "DRAG TO LOOK AROUND · SCROLL TO ZOOM · SELECT A PLACE"}</small><button type="button" onClick={onBrowse}>Browse marketplace ↗</button></div>
      {!unavailable && <div className="world-controls" aria-label="Move around the world"><button type="button" onClick={() => move.current(0,1)} aria-label="Move forward">↑</button><button type="button" onClick={() => move.current(-1,0)} aria-label="Move left">←</button><button type="button" onClick={() => move.current(0,-1)} aria-label="Move back">↓</button><button type="button" onClick={() => move.current(1,0)} aria-label="Move right">→</button></div>}
      <nav className="world-destinations" aria-label="Explore world destinations">{worldDestinations.map((item,index) => <button type="button" key={item.path} onClick={() => open.current(item.path)}><span>0{index+1}</span><strong>{item.name}</strong><small>{item.subtitle}</small><b>↗</b></button>)}</nav>
    </>}
  </div>;
}
