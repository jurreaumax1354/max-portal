import { createBoardRenderer } from "./visuals/renderer";
import { useEffect, useId, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import type { Chess, Color, Move, PieceSymbol, Square } from "chess.js";
import { boardCamera, createBoardCamera, createBoardStage } from "./visuals/boardStage";
import { createPieceModels } from "./visuals/pieceModels";
import { type BoardAppearance } from "./visuals/presets";
import AppearanceControls from "./visuals/AppearanceControls";
import { adjacentMove, applyMoveFrame, captureSquare, moveDuration, originFor, type PieceShift } from "./visuals/moveAnimation";
import "./arena.css";

import SquareBoard, { type BoardProps } from "./SquareBoard";

const CLICK_SLOP_PX = 6;
const { radius: CAMERA_RADIUS, height: CAMERA_HEIGHT, minZoom, maxZoom } = boardCamera;

type PointerStart = { x: number; y: number; pointerId: number };

type Props = BoardProps & {
  appearance: BoardAppearance;
  onAppearanceChange: (appearance: BoardAppearance) => void;
  showCoordinates?: boolean;
};

export default function ChessScene(props: Props) {
  const { game, selected, moves, flipped, last, onSquare, readOnly } = props;
  const { appearance, onAppearanceChange } = props;
  const currentLook = useRef(appearance);
  currentLook.current = appearance;
  const updateAppearance = useRef<((next: BoardAppearance) => void) | null>(null);
  const instructionsId = useId();
  const [cursor, setCursor] = useState<Square | null>(null);
  const [recovery, setRecovery] = useState("");
  const retrying = useRef(false);
  const focusSquare = useRef<((square: Square | null) => void) | null>(null);
  const focusSoftware = useRef(false);
  const focusFallback = useRef(false);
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
  const [software, setSoftware] = useState(false);
  const [unavailable, setUnavailable] = useState(false);
  callback.current = onSquare;
  const input = useRef({ readOnly, cancel: props.onCancel });
  input.current = { readOnly, cancel: props.onCancel };

  useEffect(() => {
    const host = hostRef.current;
    if (!host || unavailable) return;

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    function fallback() {
      focusFallback.current = document.activeElement === host;
      setCursor(null);
      setRecovery(retrying.current ? "3D is still unavailable. You can keep playing here." : "");
      retrying.current = false;
      setSoftware(false);
      setUnavailable(true);
    }
    let renderer: ReturnType<typeof createBoardRenderer>;
    try {
      renderer = createBoardRenderer(software);
    } catch {
      fallback();
      return;
    }

    setUnavailable(false);
    renderer.domElement.style.touchAction = "none";
    renderer.domElement.style.userSelect = "none";
    renderer.domElement.style.display = "block";
    renderer.domElement.setAttribute("aria-hidden", "true");
    host.appendChild(renderer.domElement);

    const stage = createBoardStage(renderer.native);
    const { scene, tiles, dot, ring, materials } = stage;
    stage.apply(currentLook.current);
    const initialYaw = initialYawRef.current;
    const camera = createBoardCamera(initialYaw);
    cameraRef.current = camera;
    currentYawRef.current = targetYawRef.current = initialYaw;
    const { hint, focus, selected: selectedTile, trail: trailTile, move: moveTile, capture: captureTile } = materials;
    const targetsLayer = new THREE.Group();
    const focusRing = new THREE.Mesh(ring, focus);
    focusRing.rotation.x = -Math.PI / 2;
    focusRing.visible = false;
    scene.add(focusRing, targetsLayer);
    focusSquare.current = square => {
      renderer.invalidate();
      focusRing.visible = !!square;
      if (square) {
        const { x, z } = tiles.get(square)!.position;
        focusRing.position.set(x, -.038, z);
      }
      invalidate.current?.();
    };

    const pieces = new THREE.Group();
    const captured = new THREE.Group();
    scene.add(pieces, captured);
    let previousFen = "";
    let activeCollection = currentLook.current.collection;
    let kit = createPieceModels(activeCollection, software);

    updateAppearance.current = next => {
      stage.apply(next);
      if (next.collection !== activeCollection) {
        const old = kit;
        kit = createPieceModels(next.collection, software);
        activeCollection = next.collection;
        // Keep the moving/captured group itself so the active animation, cell
        // target and camera survive a visual change.
        for (const piece of [...pieces.children, ...captured.children]) {
          kit.dress(piece, piece.userData.kind as PieceSymbol, piece.userData.side as Color);
        }
        old.dispose();
      }
      renderer.invalidate();
      invalidate.current?.();
    };

    let motion: { start: number; shifts: PieceShift[] } | null = null;
    const draw = (game: Chess, last?: Move) => {
      const next = game.fen();
      if (previousFen !== next) {
        const forward = adjacentMove(previousFen, next, reducedMotion.matches, last);
        previousFen = next;
        motion = null;
        captured.clear();
        delete renderer.domElement.dataset.moveFrame;
        const taken = forward && captureSquare(forward);
        if (taken) {
          const victim = pieces.children.find(piece => piece.userData.square === taken);
          if (victim) {
            const ghost = victim.clone();
            ghost.position.copy(tiles.get(taken)!.position);
            ghost.position.y = -.052;
            ghost.traverse(mesh => { delete mesh.userData.square; });
            captured.add(ghost);
          }
        }
        pieces.clear();
        const shifts: PieceShift[] = [];
        for (const piece of game.board().flat()) {
          if (!piece) continue;
          const instance = new THREE.Group();
          const promotion = forward?.to === piece.square ? forward.promotion : undefined;
          const kind = promotion ? "p" : piece.type;
          instance.userData = { square: piece.square, kind, side: piece.color };
          kit.dress(instance, kind, piece.color);
          const tile = tiles.get(piece.square)!;
          instance.position.set(tile.position.x, -.052, tile.position.z);
          const from = forward && originFor(forward, piece.square);
          if (from) {
            const to = instance.position.clone();
            instance.position.copy(tiles.get(from)!.position);
            instance.position.y = to.y;
            const lift = kind === "n" ? 1.12 : forward?.captured ? .43 : .13;
            shifts.push({ piece: instance, from: instance.position.clone(), to, lift, promotion });
          }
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
    controls.minDistance = minZoom;
    controls.maxDistance = maxZoom;
    controls.minPolarAngle = Math.PI * 0.15;
    controls.maxPolarAngle = Math.PI * 0.39;
    controls.saveState();

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let pointerStart: PointerStart | null = null;

    const down = (event: PointerEvent) => {
      if (!event.isPrimary) { pointerStart = null; return; }
      if (event.button !== 0) return;
      // OrbitControls owns pointer capture for both taps and camera gestures.
      pointerStart = { x: event.clientX, y: event.clientY, pointerId: event.pointerId };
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
      if (distance > CLICK_SLOP_PX || input.current.readOnly) return;

      const rect = renderer.domElement.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      pointer.set(
        (event.clientX - rect.left) / rect.width * 2 - 1,
        -((event.clientY - rect.top) / rect.height) * 2 + 1,
      );
      // Pick against the live board during animation. The travelling model and
      // fading capture are decoration; their grid squares remain playable.
      camera.updateMatrixWorld();
      scene.updateMatrixWorld();
      raycaster.setFromCamera(pointer, camera);
      const moving = new Set(motion?.shifts.map(shift => shift.piece));
      const hit = raycaster.intersectObjects([
        ...tiles.values(), ...pieces.children.filter(piece => !moving.has(piece)),
      ], true)[0];
      if (hit?.object.userData.square) callback.current(hit.object.userData.square as Square);
      else input.current.cancel?.();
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
      renderer.resize(width, height);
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
        const t = reducedMotion.matches ? 1 : THREE.MathUtils.clamp((time - motion.start) / moveDuration, 0, 1);
        applyMoveFrame(motion.shifts, captured, t);
        // Expose the rendered move progress for browser verification and diagnostics.
        const moving = motion.shifts[0]?.piece;
        if (moving) renderer.domElement.dataset.moveFrame = JSON.stringify({
          progress: t, square: moving.userData.square, position: moving.position.toArray(),
          squares: motion.shifts.map(shift => shift.piece.userData.square),
        });
        if (t < 1) invalidate.current?.();
        else {
          for (const { piece, promotion } of motion.shifts) {
            if (promotion) {
              piece.userData.kind = promotion;
              kit.dress(piece, promotion, piece.userData.side as Color);
            }
          }
          motion = null;
          captured.clear();
        }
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
        renderer.draw(scene, camera, motion, motion ? [...motion.shifts.map(s => s.piece), captured] : []);
        if (retrying.current && renderer.nativeContextRestored()) {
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
      renderer.invalidate();
      targetsLayer.clear();
      const pawnFile = selection && position.get(selection)?.type === "p" ? selection[0] : null;
      for (const [square, tile] of tiles) {
        const legal = targets.includes(square);
        const capture = legal && (position.get(square) || (pawnFile && square[0] !== pawnFile));
        tile.material = square === selection ? selectedTile : capture ? captureTile : legal ? moveTile
          : square === last?.from || square === last?.to ? trailTile : tile.userData.base;
        stage.showFinish(square, tile.material === tile.userData.base);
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
      controls.dispose();
      controlsRef.current = null;
      cameraRef.current = null;
      updateAppearance.current = null;
      kit.dispose();
      stage.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, [unavailable, software]);

  useEffect(() => {
    initialYawRef.current = flipped ? Math.PI : 0;
    targetYawRef.current = initialYawRef.current;
    invalidate.current?.();
  }, [flipped]);

  useEffect(() => { updateBoard.current?.(game, selected, moves, last); }, [game, selected, moves, last, unavailable]);
  useEffect(() => { updateAppearance.current?.(appearance); }, [appearance]);

  useEffect(() => { focusSquare.current?.(cursor); }, [cursor, unavailable, software]);
  useEffect(() => {
    if (unavailable || !software || !focusSoftware.current) return;
    focusSoftware.current = false;
    if (document.activeElement === document.body) hostRef.current?.focus({ preventScroll: true });
  }, [software, unavailable]);
  useEffect(() => {
    if (!unavailable || !focusFallback.current) return;
    focusFallback.current = false;
    const host = hostRef.current;
    if (document.activeElement === host || document.activeElement === document.body)
      host?.querySelector<HTMLButtonElement>('button[tabindex="0"]')?.focus({ preventScroll: true });
  }, [unavailable]);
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
    offset.setLength(THREE.MathUtils.clamp(offset.length() + delta, minZoom, maxZoom));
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
          if (event.key === "Escape" && selected && !readOnly) {
            event.preventDefault();
            event.stopPropagation();
            props.onCancel?.();
            return;
          }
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
        <button type="button" onClick={() => { focusSoftware.current = true; setSoftware(true); setRecovery(""); setUnavailable(false); }}>Play in software 3D</button>
        <button ref={retryButton} type="button" onClick={() => { retrying.current = true; setRecovery(""); setUnavailable(false); }}>Retry 3D</button>
      </div> : <p className="arena-guidance" id={instructionsId}>
        {software && "Software 3D · "}{cursor ? `${cursor} · ${cursorDescription}` : "Right-drag or swipe to orbit. Pinch to zoom."} Arrow keys to explore. {readOnly ? "Read-only position." : "Enter to play · Esc to clear."}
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
      <AppearanceControls value={appearance} change={onAppearanceChange} />
    </div>
  );
}
