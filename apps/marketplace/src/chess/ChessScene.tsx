import { useEffect, useId, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import type { Chess, Move, Square } from "chess.js";
import "./arena.css";

import SquareBoard, { type BoardProps } from "./SquareBoard";

const CLICK_SLOP_PX = 6;
const MOVE_DURATION_MS = 280;
const CAMERA_RADIUS = 11;
const CAMERA_HEIGHT = 16;

type PointerStart = { x: number; y: number; pointerId: number };

export default function ChessScene(props: BoardProps) {
  const { game, selected, moves, flipped, last, onSquare, readOnly } = props;
  const instructionsId = useId();
  const [cursor, setCursor] = useState<Square | null>(null);
  const [recovery, setRecovery] = useState("");
  const retrying = useRef(false);
  const focusSquare = useRef<((square: Square | null) => void) | null>(null);
  const retryButton = useRef<HTMLButtonElement>(null);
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

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    function fallback() {
      setCursor(null);
      setRecovery(retrying.current ? "3D is still unavailable. You can keep playing here." : "");
      retrying.current = false;
      setUnavailable(true);
    }
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    } catch {
      fallback();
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
    renderer.domElement.setAttribute("aria-hidden", "true");
    host.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0d191a);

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
    // A grazing highlight separates dark silhouettes from the back rank.
    const rim = new THREE.DirectionalLight(0xffd49e, 1.6);
    rim.position.set(1, 3, -9);
    scene.add(rim);

    const geometries: THREE.BufferGeometry[] = [];
    const materials: THREE.Material[] = [];

    const std = (color: number, roughness = .42, metalness = 0) => {
      const value = new THREE.MeshStandardMaterial({ color, roughness, metalness });
      materials.push(value);
      return value;
    };

    const ivory = std(0xeee4ce, .27, .06);
    const ivoryEdge = std(0xded3b8, .34, .02);
    const ebony = std(0x1d3338, .21, .23);
    const ebonyEdge = std(0x162119, .30, .06);
    const maple = std(0xe9dfbd, .58);
    const walnut = std(0x8a6545, .62);
    const walnutEdge = std(0x674833, .55);
    const gold = std(0xdba955, .3, .55);
    const frame = std(0x303e33, .40, .18);
    const selectedTile = std(0xd4df8a, .48);
    const trailTile = std(0xd6a65a, .52);
    const moveTile = std(0x54bd99, .52);
    const captureTile = std(0xde8265, .48);
    const accent = std(0xf3cf82, .32, .36);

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

    const ground = addMesh(new THREE.PlaneGeometry(80,80), std(0x101e1d, .94), scene, 0,-.48,0);
    ground.rotation.x = -Math.PI / 2;
    ground.castShadow = false;
    addMesh(new THREE.BoxGeometry(8.82,.18,8.82), frame, scene, 0,-.35,0);
    addMesh(new THREE.BoxGeometry(8.58,.16,8.58), walnutEdge, scene, 0,-.23,0);

    addMesh(new THREE.BoxGeometry(8.66,.035,8.66), gold, scene, 0,-.29,0);
    addMesh(new THREE.BoxGeometry(8.10,.045,8.10), gold, scene, 0,-.13,0);
    const stud = new THREE.CylinderGeometry(.078,.078,.018,16);
    for (const x of [-4.16, 4.16]) {
      for (const z of [-4.16, 4.16]) addMesh(stud, accent, scene, x, -.146, z);
    }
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

    // Raised rings distinguish occupied targets from quiet moves without relying on hue.
    const dot = new THREE.CircleGeometry(.12,24);
    const ring = new THREE.RingGeometry(.395,.455,40);
    geometries.push(dot, ring);
    const hint = new THREE.MeshBasicMaterial({ color: 0x143732 });
    const focus = new THREE.MeshBasicMaterial({ color: 0xffffff });
    materials.push(hint, focus);
    const targetsLayer = new THREE.Group();
    const focusRing = new THREE.Mesh(ring, focus);
    focusRing.rotation.x = -Math.PI / 2;
    focusRing.visible = false;
    scene.add(focusRing, targetsLayer);
    focusSquare.current = square => {
      focusRing.visible = !!square;
      if (square) {
        const { x, z } = tiles.get(square)!.position;
        focusRing.position.set(x, -.038, z);
      }
      invalidate.current?.();
    };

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
    type Shift = { piece: THREE.Object3D; from: THREE.Vector3; to: THREE.Vector3; lift: number };
    let motion: { start: number; shifts: Shift[] } | null = null;
    const draw = (game: Chess, last?: Move) => {
      const next = game.fen();
      if (previousFen !== next) {
        const forward = last && last.before === previousFen && last.after === next &&
          !reducedMotion.matches ? last : null;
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
        const shifts: Shift[] = [];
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
            const lift = piece.type === "n" ? 1.12 : forward?.captured ? .43 : .13;
            shifts.push({ piece: instance, from: instance.position.clone(), to, lift });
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

    // A drag that returns to its starting point is still a camera gesture.
    const trackDrag = (event: PointerEvent) => {
      if (pointerStart?.pointerId === event.pointerId &&
        Math.hypot(event.clientX - pointerStart.x, event.clientY - pointerStart.y) > CLICK_SLOP_PX) pointerStart = null;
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
    renderer.domElement.addEventListener("pointermove", trackDrag);
    renderer.domElement.addEventListener("pointerup", click);
    renderer.domElement.addEventListener("pointercancel", cancelPointer);
    renderer.domElement.addEventListener("lostpointercapture", cancelPointer);

    const resize = () => {
      const width = host.clientWidth;
      const height = host.clientHeight;
      if (!width || !height) return;
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      invalidate.current?.();
    };

    const observer = new ResizeObserver(resize);
    observer.observe(host);
    resize();

    let frameId = 0;
    let previousFrame = 0;
    const animate = (time: number) => {
      frameId = 0;
      if (motion) {
        const t = reducedMotion.matches ? 1 : THREE.MathUtils.clamp((time - motion.start) / MOVE_DURATION_MS, 0, 1);
        const eased = t * t * (3 - 2 * t);
        for (const { piece, from, to, lift } of motion.shifts) {
          piece.position.lerpVectors(from, to, eased);
          piece.position.y += 4 * lift * t * (1 - t);
        }
        // Expose the rendered move progress for browser verification and diagnostics.
        const moving = motion.shifts[0]?.piece;
        if (moving) renderer.domElement.dataset.moveFrame = JSON.stringify({
          progress: t, square: moving.userData.square, position: moving.position.toArray(),
        });
        for (const ghost of captured.children) {
          const scale = Math.max(.001, 1 - THREE.MathUtils.smoothstep(t, .15, .84));
          ghost.scale.setScalar(scale);
        }
        if (t < 1) invalidate.current?.();
        else { motion = null; captured.clear(); }
      }
      const targetYaw = targetYawRef.current;
      const currentYaw = currentYawRef.current;
      if (targetYaw !== null && currentYaw !== null) {
        const deltaYaw = targetYaw - currentYaw;
        if (deltaYaw !== 0) {
          const elapsed = Math.min(32, Math.max(1, time - previousFrame));
          const settle = reducedMotion.matches || Math.abs(deltaYaw) < .0005;
          const nextYaw = settle ? targetYaw : targetYaw - deltaYaw * Math.exp(-elapsed / 100);
          if (!settle) invalidate.current?.();
          currentYawRef.current = nextYaw;
          const offset = camera.position.clone().sub(controls.target);
          const radius = Math.hypot(offset.x, offset.z);
          camera.position.x = controls.target.x + Math.sin(nextYaw) * radius;
          camera.position.z = controls.target.z + Math.cos(nextYaw) * radius;
        }
      }
      previousFrame = time;
      controls.update();
      try {
        renderer.render(scene, camera);
        if (retrying.current && !renderer.getContext().isContextLost()) {
          retrying.current = false;
          setRecovery("3D view restored.");
          if (document.activeElement === document.body) hostRef.current?.focus({ preventScroll: true });
        }
      } catch {
        fallback();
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
      fallback();
    };
    controls.addEventListener("change", invalidate.current);
    controls.addEventListener("end", orbit);
    renderer.domElement.addEventListener("webglcontextlost", lost);
    updateBoard.current = (position, selection, targets, last) => {
      targetsLayer.clear();
      const pawnFile = selection && position.get(selection)?.type === "p" ? selection[0] : null;
      for (const [square, tile] of tiles) {
        const legal = targets.includes(square);
        const capture = legal && (position.get(square) || (pawnFile && square[0] !== pawnFile));
        tile.material = square === selection ? selectedTile : capture ? captureTile : legal ? moveTile
          : square === last?.from || square === last?.to ? trailTile : tile.userData.base;
        if (!legal) continue;
        const marker = new THREE.Mesh(capture ? ring : dot, hint);
        marker.position.set(tile.position.x, -.046, tile.position.z);
        marker.rotation.x = -Math.PI / 2;
        targetsLayer.add(marker);
      }
      draw(position, last);
    };

    return () => {
      cancelAnimationFrame(frameId);
      observer.disconnect();
      renderer.domElement.removeEventListener("pointerdown", down);
      renderer.domElement.removeEventListener("pointermove", trackDrag);
      renderer.domElement.removeEventListener("pointerup", click);
      renderer.domElement.removeEventListener("pointercancel", cancelPointer);
      renderer.domElement.removeEventListener("lostpointercapture", cancelPointer);
      renderer.domElement.removeEventListener("webglcontextlost", lost);
      controls.removeEventListener("change", invalidate.current!);
      controls.removeEventListener("end", orbit);
      invalidate.current = null;
      updateBoard.current = null;
      focusSquare.current = null;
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

  useEffect(() => { updateBoard.current?.(game, selected, moves, last); }, [game, selected, moves, last, unavailable]);

  useEffect(() => { focusSquare.current?.(cursor); }, [cursor, unavailable]);
  useEffect(() => {
    if (unavailable && recovery && document.activeElement === document.body) retryButton.current?.focus({ preventScroll: true });
  }, [unavailable, recovery]);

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

  const ranks = flipped ? [1, 2, 3, 4, 5, 6, 7, 8] : [8, 7, 6, 5, 4, 3, 2, 1];
  const files = flipped ? "hgfedcba" : "abcdefgh";

  const entry = selected ?? (game.turn() === "w" ? "e2" : "e7");
  const cursorPiece = cursor && game.get(cursor);
  const pieceNames = { p: "pawn", n: "knight", b: "bishop", r: "rook", q: "queen", k: "king" };
  const cursorDescription = cursorPiece ? `${cursorPiece.color === "w" ? "White" : "Black"} ${pieceNames[cursorPiece.type]}` : "empty";

  return (
    <div className="chess-scene-shell">
      <div className="chess-scene" ref={hostRef} role="group" aria-label={unavailable ? "2D fallback" : "Interactive 3D tournament chess board"}
        aria-describedby={unavailable ? undefined : instructionsId} tabIndex={unavailable ? undefined : 0}
        onFocus={event => { if (event.target === event.currentTarget && event.currentTarget.matches(":focus-visible")) setCursor(entry); }}
        onBlur={() => setCursor(null)}
        onPointerDown={() => setCursor(null)}
        onKeyDown={event => {
          if (unavailable || event.altKey || event.metaKey || event.ctrlKey) return;
          const active = cursor ?? entry;
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            if (!readOnly && !event.repeat) callback.current(active);
            setCursor(active);
            return;
          }
          const x = files.indexOf(active[0]);
          const y = ranks.indexOf(Number(active[1]));
          const dx = Number(event.key === "ArrowRight") - Number(event.key === "ArrowLeft");
          const dy = Number(event.key === "ArrowDown") - Number(event.key === "ArrowUp");
          if (!dx && !dy) return;
          event.preventDefault();
          setCursor(`${files[x + dx] ?? files[x]}${ranks[y + dy] ?? ranks[y]}` as Square);
        }}>
        {unavailable && (
          <div className="chess-perspective">
            <SquareBoard {...props} fallback />
          </div>
        )}
      </div>
      {unavailable ? <div role="status" className="chess-scene-controls">2D fallback · WebGL unavailable
        <button ref={retryButton} type="button" onClick={() => { retrying.current = true; setRecovery(""); setUnavailable(false); }}>Retry 3D</button>
      </div> : <p className="arena-guidance" id={instructionsId}>
        {cursor ? `${cursor} · ${cursorDescription}` : "Right-drag or swipe to orbit. Pinch to zoom."} Arrow keys to explore. {readOnly ? "Read-only position." : "Enter to play."}
      </p>}
      <span className="arena-announcement" role="status">{recovery}</span>
      <span className="arena-announcement" aria-live="polite" aria-atomic="true">
        {!unavailable && cursor && `${cursor}, ${cursorDescription}.`} {!unavailable && selected && `Selected ${selected}. Legal moves: ${moves.join(", ") || "none"}.`}
      </span>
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
