import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import type { Chess, Move, Square } from "chess.js";

type Props = {
  game: Chess;
  selected: Square | null;
  moves: Square[];
  flipped: boolean;
  last?: Move;
  onSquare: (square: Square) => void;
};

const CLICK_SLOP_PX = 6;
const YAW_EASING = 0.14;
const CAMERA_RADIUS = 11;
const CAMERA_HEIGHT = 16;

type PointerStart = { x: number; y: number; pointerId: number };

export default function ChessScene({ game, selected, moves, flipped, last, onSquare }: Props) {
  const hostRef = useRef<HTMLDivElement>(null);
  const callback = useRef(onSquare);
  const controlsRef = useRef<OrbitControls | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const targetYawRef = useRef<number | null>(null);
  const currentYawRef = useRef<number | null>(null);
  const updateBoard = useRef<((game: Chess, selection: Square | null, targets: Square[], last?: Move) => void) | null>(null);
  const invalidate = useRef<(() => void) | null>(null);
  const initialYawRef = useRef<number>(0);
  const [unavailable, setUnavailable] = useState(false);
  callback.current = onSquare;

  useEffect(() => {
    const host = hostRef.current;
    if (!host || unavailable) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    } catch {
      setUnavailable(true);
      return;
    }

    setUnavailable(false);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.domElement.style.touchAction = "none";
    renderer.domElement.style.userSelect = "none";
    renderer.domElement.style.display = "block";
    host.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x111e19);

    const camera = new THREE.PerspectiveCamera(34, 1, .1, 100);
    cameraRef.current = camera;
    const initialYaw = initialYawRef.current;
    currentYawRef.current = targetYawRef.current = initialYaw;
    camera.position.set(Math.sin(initialYaw) * CAMERA_RADIUS, CAMERA_HEIGHT, Math.cos(initialYaw) * CAMERA_RADIUS);
    camera.lookAt(0, 0, 0);

    scene.add(new THREE.HemisphereLight(0xfff7df, 0x344936, 1.45));
    const key = new THREE.DirectionalLight(0xffedc7, 2.45);
    key.position.set(-5, 15, 8);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.camera.left = -7;
    key.shadow.camera.right = 7;
    key.shadow.camera.top = 7;
    key.shadow.camera.bottom = -7;
    key.shadow.bias = -.00025;
    scene.add(key);

    const fill = new THREE.DirectionalLight(0xd6edff, 1.2);
    fill.position.set(8, 8, -8);
    scene.add(fill);

    const geometries: THREE.BufferGeometry[] = [];
    const materials: THREE.Material[] = [];

    const std = (color: number, roughness = .42, metalness = 0) => {
      const value = new THREE.MeshStandardMaterial({ color, roughness, metalness });
      materials.push(value);
      return value;
    };

    const ivory = std(0xf4ecd7, .30, .03);
    const ivoryEdge = std(0xded3b8, .34, .02);
    const ebony = std(0x233331, .22, .16);
    const ebonyEdge = std(0x162119, .30, .06);
    const maple = std(0xe9dfbd, .58);
    const walnut = std(0x8a6545, .62);
    const walnutEdge = std(0x674833, .55);
    const gold = std(0xdba955, .3, .55);
    const frame = std(0x303e33, .40, .18);
    const selectedTile = std(0xd4df8a, .48);
    const trailTile = std(0xd6a65a, .52);
    const moveTile = std(0x54bd99, .52);

    const addMesh = (
      geometry: THREE.BufferGeometry,
      material: THREE.Material,
      parent: THREE.Object3D,
      x = 0,
      y = 0,
      z = 0,
    ) => {
      geometries.push(geometry);
      const object = new THREE.Mesh(geometry, material);
      object.position.set(x, y, z);
      object.castShadow = true;
      object.receiveShadow = true;
      parent.add(object);
      return object;
    };

    addMesh(new THREE.BoxGeometry(8.82,.18,8.82), frame, scene, 0,-.35,0);
    addMesh(new THREE.BoxGeometry(8.58,.16,8.58), walnutEdge, scene, 0,-.23,0);

    addMesh(new THREE.BoxGeometry(8.66,.035,8.66), gold, scene, 0,-.29,0);
    addMesh(new THREE.BoxGeometry(8.10,.045,8.10), gold, scene, 0,-.13,0);
    const tiles = new Map<Square, THREE.Mesh>();
    const tileShape = new THREE.BoxGeometry(.995,.105,.995);
    for (let rank = 1; rank <= 8; rank++) {
      for (let file = 0; file < 8; file++) {
        const square = `${"abcdefgh"[file]}${rank}` as Square;
        const isLight = (file + rank - 1) % 2 === 1;
        const tile = addMesh(
          tileShape,
          isLight ? maple : walnut,
          scene,
          file - 3.5,
          -.105,
          4.5 - rank,
        );
        tile.userData.square = square;
        tile.userData.base = tile.material;
        tiles.set(square, tile);
      }
    }

    const profiles: Record<string, [number, number][]> = {
      p: [[0,0],[.29,0],[.34,.055],[.31,.12],[.23,.17],[.16,.38],[.20,.44],[.14,.49]],
      r: [[0,0],[.34,0],[.37,.055],[.31,.13],[.24,.18],[.22,.55],[.29,.61],[.29,.69],[.22,.74]],
      n: [[0,0],[.34,0],[.37,.055],[.31,.13],[.24,.18],[.23,.31],[.21,.49],[.17,.62]],
      b: [[0,0],[.34,0],[.37,.055],[.31,.13],[.24,.18],[.15,.55],[.23,.61],[.16,.67],[.12,.82],[.07,.88]],
      q: [[0,0],[.35,0],[.38,.055],[.32,.13],[.25,.18],[.15,.63],[.27,.69],[.31,.78],[.25,.84]],
      k: [[0,0],[.36,0],[.39,.055],[.33,.13],[.26,.18],[.16,.66],[.29,.74],[.25,.83],[.16,.87]],
    };

    const makePiece = (square: Square, piece: { color: "w" | "b"; type: "p" | "n" | "b" | "r" | "q" | "k" }) => {
      const file = "abcdefgh".indexOf(square[0]!);
      const rank = Number(square[1]);
      const group = new THREE.Group();
      group.position.set(file - 3.5, -.045, 4.5 - rank);
      group.userData.square = square;

      const main = piece.color === "w" ? ivory : ebony;
      const edge = piece.color === "w" ? ivoryEdge : ebonyEdge;

      addMesh(new THREE.CylinderGeometry(.31,.36,.10,40), edge, group, 0,.06,0);
      addMesh(new THREE.CylinderGeometry(.28,.31,.08,40), main, group, 0,.14,0);
      addMesh(new THREE.TorusGeometry(.31,.014,8,32), gold, group, 0,.112,0).rotation.x = Math.PI/2;
      const points = profiles[piece.type].map(([x,y]) => new THREE.Vector2(x,y));
      addMesh(new THREE.LatheGeometry(points, 48), main, group, 0,.18,0);

      if (piece.type === "p") {
        addMesh(new THREE.SphereGeometry(.18,28,18), main, group, 0,.72,0);
      }

      if (piece.type === "r") {
        addMesh(new THREE.CylinderGeometry(.30,.30,.10,32), main, group, 0,.82,0);
        for (let i = 0; i < 4; i++) {
          const angle = i * Math.PI / 2;
          addMesh(new THREE.BoxGeometry(.16,.18,.16), main, group, Math.cos(angle)*.23,.95,Math.sin(angle)*.23);
        }
        addMesh(new THREE.CylinderGeometry(.34,.32,.08,32), edge, group, 0,.84,0);
      }

      if (piece.type === "n") {
        const shape = new THREE.Shape();
        shape.moveTo(-.18,.28); shape.lineTo(-.21,.58); shape.lineTo(-.12,.84);
        shape.lineTo(-.04,1.04); shape.lineTo(.04,.94); shape.lineTo(.17,.80); shape.lineTo(.31,.65);
        shape.lineTo(.22,.53); shape.lineTo(.10,.56); shape.lineTo(-.05,.44);
        shape.lineTo(-.12,.30); shape.closePath();
        addMesh(new THREE.ExtrudeGeometry(shape,{depth:.20,bevelEnabled:true,bevelThickness:.035,bevelSize:.025,bevelSegments:3}), main, group, 0,.18,-.10);
        group.rotation.y = piece.color === "w" ? .38 : Math.PI + .38;
        addMesh(new THREE.SphereGeometry(.07,16,10), gold, group, .05,1.01,.14);
      }

      if (piece.type === "b") {
        addMesh(new THREE.SphereGeometry(.14,24,16), main, group, 0,.98,0);
        const slit = addMesh(new THREE.CapsuleGeometry(.035,.20,4,10), edge, group, .11,.82,0);
        slit.rotation.z = -.55;
        addMesh(new THREE.TorusGeometry(.17,.035,12,24), main, group, 0,.70,0).rotation.x = Math.PI/2;
      }

      if (piece.type === "q") {
        addMesh(new THREE.CylinderGeometry(.29,.24,.12,36), main, group, 0,.78,0);
        for (let i=0;i<8;i++) {
          const angle=i*Math.PI/4;
          addMesh(new THREE.SphereGeometry(.067,14,10), main, group, Math.cos(angle)*.25,.99,Math.sin(angle)*.25);
        }
        addMesh(new THREE.SphereGeometry(.10,18,12), gold, group, 0,1.04,0);
        addMesh(new THREE.TorusGeometry(.24,.025,10,32), gold, group, 0,.88,0).rotation.x = Math.PI/2;
      }

      if (piece.type === "k") {
        addMesh(new THREE.TorusGeometry(.24,.032,12,32), edge, group, 0,.82,0).rotation.x = Math.PI/2;
        addMesh(new THREE.BoxGeometry(.075,.34,.075), main, group, 0,1.16,0);
        addMesh(new THREE.BoxGeometry(.25,.075,.075), main, group, 0,1.23,0);
        addMesh(new THREE.SphereGeometry(.09,16,10), gold, group, 0,.92,0);
      }
      return group;
    };

    const models = new Map<string, THREE.Group>();
    const pieces = new THREE.Group();
    scene.add(pieces);
    let previousFen = "";
    const captured = new THREE.Group();
    scene.add(captured);
    let motion: { start: number; shifts: { piece: THREE.Object3D; from: THREE.Vector3; to: THREE.Vector3 }[] } | null = null;
    const draw = (game: Chess, last?: Move) => {
      const next = game.fen();
      if (previousFen !== next) {
        const forward = last && last.before === previousFen && last.after === next &&
          !window.matchMedia("(prefers-reduced-motion: reduce)").matches ? last : null;
        previousFen = next;
        motion = null;
        captured.clear();
        if (forward?.captured) {
          const square = forward.isEnPassant() ? forward.to[0] + forward.from[1] : forward.to;
          const victim = pieces.children.find(piece => piece.userData.square === square);
          if (victim) {
            const ghost = victim.clone();
            ghost.position.copy(tiles.get(square as Square)!.position);
            ghost.position.y = -.052;
            ghost.traverse(mesh => { delete mesh.userData.square; });
            captured.add(ghost);
          }
        }
        pieces.clear();
        const shifts: { piece: THREE.Object3D; from: THREE.Vector3; to: THREE.Vector3 }[] = [];
        for (const piece of game.board().flat()) {
          if (!piece) continue;
          const key = piece.color + piece.type;
          if (!models.has(key)) models.set(key, makePiece(piece.square, piece));
          const instance = models.get(key)!.clone();
          const tile = tiles.get(piece.square)!;
          instance.position.set(tile.position.x, -.052, tile.position.z);
          instance.userData.square = piece.square;
          const castle = forward?.isKingsideCastle() ? ["f", "h"] : forward?.isQueensideCastle() ? ["d", "a"] : null;
          const from = forward && piece.square === forward.to ? forward.from
            : forward && castle && piece.square === castle[0] + forward.from[1]
              ? (castle[1] + forward.from[1]) as Square : null;
          if (from) {
            const to = instance.position.clone();
            instance.position.copy(tiles.get(from)!.position);
            instance.position.y = to.y;
            shifts.push({ piece: instance, from: instance.position.clone(), to });
          }
          instance.children.forEach(mesh => { mesh.userData.square = piece.square; });
          pieces.add(instance);
        }
        if (shifts.length) motion = { start: performance.now(), shifts };
      }
      invalidate.current?.();
    };

    const controls = new OrbitControls(camera, renderer.domElement);
    controlsRef.current = controls;
    controls.target.set(0, 0.15, 0);
    controls.enableDamping = false;
    controls.enablePan = false;
    controls.enableZoom = true;
    controls.enableRotate = true;
    controls.mouseButtons = {
      LEFT: undefined,
      MIDDLE: THREE.MOUSE.DOLLY,
      RIGHT: THREE.MOUSE.ROTATE,
    };
    controls.minDistance = 10;
    controls.maxDistance = 24;
    controls.minPolarAngle = Math.PI * 0.15;
    controls.maxPolarAngle = Math.PI * 0.39;
    controls.saveState();

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let pointerStart: PointerStart | null = null;

    const down = (event: PointerEvent) => {
      if (!event.isPrimary) { pointerStart = null; return; }
      if (event.button !== 0) return;
      pointerStart = { x: event.clientX, y: event.clientY, pointerId: event.pointerId };
      try {
        renderer.domElement.setPointerCapture(event.pointerId);
      } catch {
        // Pointer capture may be unavailable in test environments or older browsers.
      }
    };

    const cancelPointer = (event: PointerEvent) => {
      if (pointerStart?.pointerId === event.pointerId) pointerStart = null;
    };

    const click = (event: PointerEvent) => {
      const start = pointerStart;
      if (event.button !== 0 || !start || start.pointerId !== event.pointerId) return;
      pointerStart = null;
      const distance = Math.hypot(event.clientX - start.x, event.clientY - start.y);
      if (distance > CLICK_SLOP_PX || motion) return;

      const rect = renderer.domElement.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      pointer.set(
        (event.clientX - rect.left) / rect.width * 2 - 1,
        -((event.clientY - rect.top) / rect.height) * 2 + 1,
      );
      raycaster.setFromCamera(pointer, camera);
      const hit = raycaster.intersectObjects(scene.children, true).find((item) => item.object.userData.square);
      if (hit?.object.userData.square) callback.current(hit.object.userData.square as Square);
    };

    renderer.domElement.addEventListener("pointerdown", down);
    renderer.domElement.addEventListener("pointerup", click);
    renderer.domElement.addEventListener("pointercancel", cancelPointer);
    renderer.domElement.addEventListener("lostpointercapture", cancelPointer);

    const resize = () => {
      const width = host.clientWidth;
      const height = host.clientHeight;
      if (!width || !height) return;
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      invalidate.current?.();
    };

    const observer = new ResizeObserver(resize);
    observer.observe(host);
    resize();

    let frameId = 0;
    const animate = (time: number) => {
      frameId = 0;
      if (motion) {
        const t = THREE.MathUtils.clamp((time - motion.start) / 240, 0, 1);
        const eased = t * t * (3 - 2 * t);
        for (const { piece, from, to } of motion.shifts) piece.position.lerpVectors(from, to, eased);
        for (const ghost of captured.children) {
          const scale = Math.max(.001, 1 - eased);
          ghost.scale.setScalar(scale);
        }
        if (t < 1) invalidate.current?.();
        else { motion = null; captured.clear(); }
      }
      const targetYaw = targetYawRef.current;
      const currentYaw = currentYawRef.current;
      if (targetYaw !== null && currentYaw !== null) {
        const deltaYaw = targetYaw - currentYaw;
        if (Math.abs(deltaYaw) > 0.0005) {
          const nextYaw = currentYaw + deltaYaw * YAW_EASING;
          invalidate.current?.();
          currentYawRef.current = nextYaw;
          const offset = camera.position.clone().sub(controls.target);
          const radius = Math.hypot(offset.x, offset.z);
          camera.position.x = controls.target.x + Math.sin(nextYaw) * radius;
          camera.position.z = controls.target.z + Math.cos(nextYaw) * radius;
        } else {
          currentYawRef.current = targetYaw;
        }
      }
      controls.update();
      try {
        renderer.render(scene, camera);
      } catch {
        setUnavailable(true);
      }
    };
    invalidate.current = () => {
      if (!frameId) frameId = requestAnimationFrame(animate);
    };
    const orbit = () => {
      currentYawRef.current = targetYawRef.current = controls.getAzimuthalAngle();
    };
    const lost = (event: Event) => {
      event.preventDefault();
      setUnavailable(true);
    };
    controls.addEventListener("change", invalidate.current);
    controls.addEventListener("end", orbit);
    renderer.domElement.addEventListener("webglcontextlost", lost);
    updateBoard.current = (position, selection, targets, last) => {
      for (const [square, tile] of tiles) {
        tile.material = square === selection ? selectedTile : targets.includes(square) ? moveTile : square === last?.from || square === last?.to ? trailTile : tile.userData.base;
      }
      draw(position, last);
    };

    return () => {
      cancelAnimationFrame(frameId);
      observer.disconnect();
      renderer.domElement.removeEventListener("pointerdown", down);
      renderer.domElement.removeEventListener("pointerup", click);
      renderer.domElement.removeEventListener("pointercancel", cancelPointer);
      renderer.domElement.removeEventListener("lostpointercapture", cancelPointer);
      renderer.domElement.removeEventListener("webglcontextlost", lost);
      controls.removeEventListener("change", invalidate.current!);
      controls.removeEventListener("end", orbit);
      invalidate.current = null;
      updateBoard.current = null;
      key.shadow.dispose();
      controls.dispose();
      controlsRef.current = null;
      cameraRef.current = null;
      new Set(geometries).forEach((geometry) => geometry.dispose());
      materials.forEach((material) => material.dispose());
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, [unavailable]);

  useEffect(() => {
    initialYawRef.current = flipped ? Math.PI : 0;
    targetYawRef.current = initialYawRef.current;
    invalidate.current?.();
  }, [flipped]);

  useEffect(() => { updateBoard.current?.(game, selected, moves, last); });

  function rotate(delta: number) {
    const targetYaw = targetYawRef.current;
    if (targetYaw === null) return;
    targetYawRef.current = targetYaw + delta;
    invalidate.current?.();
  }

  function zoom(delta: number) {
    const controls = controlsRef.current;
    const camera = cameraRef.current;
    if (!controls || !camera) return;
    const offset = camera.position.clone().sub(controls.target);
    offset.setLength(THREE.MathUtils.clamp(offset.length() + delta, 10, 24));
    camera.position.copy(controls.target).add(offset);
    camera.lookAt(controls.target);
    controls.update();
  }

  function resetView() {
    const controls = controlsRef.current;
    const camera = cameraRef.current;
    if (!controls || !camera) return;
    const target = controls.target;
    const currentYaw = currentYawRef.current ?? initialYawRef.current;
    camera.position.set(
      target.x + Math.sin(currentYaw) * CAMERA_RADIUS,
      CAMERA_HEIGHT,
      target.z + Math.cos(currentYaw) * CAMERA_RADIUS,
    );
    targetYawRef.current = initialYawRef.current;
    invalidate.current?.();
    controls.update();
  }

  const fallbackSymbols: Record<string, string> = {
    wk: "♔", wq: "♕", wr: "♖", wb: "♗", wn: "♘", wp: "♙",
    bk: "♚", bq: "♛", br: "♜", bb: "♝", bn: "♞", bp: "♟",
  };
  const ranks = flipped ? [1, 2, 3, 4, 5, 6, 7, 8] : [8, 7, 6, 5, 4, 3, 2, 1];
  const files = flipped ? "hgfedcba" : "abcdefgh";

  return (
    <div className="chess-scene-shell">
      <div className="chess-scene" ref={hostRef} aria-label="Interactive 3D tournament chess board">
        {unavailable && (
          <div className="chess-perspective">
            <div className="chess-perspective-board">
              {ranks.flatMap((rank) => [...files].map((file) => {
                const square = `${file}${rank}` as Square;
                const piece = game.get(square);
                const dark = ("abcdefgh".indexOf(file) + rank) % 2 === 1;
                return (
                  <button
                    key={square}
                    type="button"
                    aria-label={`${square}${piece ? ` ${piece.color === "w" ? "white" : "black"} ${piece.type}` : " empty"}`}
                    aria-pressed={selected === square}
                    className={`${dark ? "dark" : "light"}${selected === square || moves.includes(square) ? " selected" : ""}${square === last?.from || square === last?.to ? " trail" : ""}`}
                    onClick={() => callback.current(square)}
                  >
                    <span>{piece ? fallbackSymbols[piece.color + piece.type] : ""}</span>
                  </button>
                );
              }))}
            </div>
          </div>
        )}
      </div>
      {unavailable && <div role="status" className="chess-scene-controls">2D fallback · WebGL unavailable
        <button onClick={() => { setUnavailable(false); }}>Retry 3D</button>
      </div>}
      <fieldset disabled={unavailable} className="chess-scene-controls" aria-label="3D board controls">
        <button type="button" aria-label="Rotate board left" onClick={() => rotate(-Math.PI / 8)}>←</button>
        <button type="button" aria-label="Rotate board right" onClick={() => rotate(Math.PI / 8)}>→</button>
        <button type="button" aria-label="Zoom in" onClick={() => zoom(-1)}>+</button>
        <button type="button" aria-label="Zoom out" onClick={() => zoom(1)}>−</button>
        <button type="button" aria-label="Reset 3D board view" onClick={resetView}>Reset view</button>
      </fieldset>
    </div>
  );
}
