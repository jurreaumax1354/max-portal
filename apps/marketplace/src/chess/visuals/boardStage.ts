import * as THREE from "three";
import type { Square } from "chess.js";
import { surface } from "./materials";
import { boardFinishes, environments, type BoardAppearance } from "./presets";

const halfBoard = 3.5;
const tileHeight = -.105;

// A tiny horizontal offset preserves a stable up direction at the orbit pole.
// The board stays on the XZ plane; players can orbit away from this plan view.
export const boardCamera = { radius: .002, height: 17, near: .1, far: 100, fov: 34, minZoom: 10, maxZoom: 24 };

export function createBoardCamera(yaw: number) {
  const { radius, height, near, far, fov } = boardCamera;
  const camera = new THREE.PerspectiveCamera(fov, 1, near, far);
  camera.position.set(Math.sin(yaw) * radius, height, Math.cos(yaw) * radius);
  camera.lookAt(0, 0, 0);
  return camera;
}

export function createBoardStage(native: boolean) {
  const scene = new THREE.Scene();
  const background = new THREE.Color();
  scene.background = background;

  const ambient = new THREE.HemisphereLight(0xffffff, 0x36413a, 1.45);
  const key = new THREE.DirectionalLight(0xffffff, 2.45);
  key.position.set(-5, 15, 8);
  key.castShadow = native;
  key.shadow.mapSize.set(1024, 1024);
  Object.assign(key.shadow.camera, { left: -7, right: 7, top: 7, bottom: -7 });
  key.shadow.camera.updateProjectionMatrix();
  key.shadow.bias = -.00025;
  const fill = new THREE.DirectionalLight(0xffffff, 1.2);
  fill.position.set(8, 8, -8);
  const rim = new THREE.DirectionalLight(0xffffff, 1.6);
  rim.position.set(1, 3, -9);
  scene.add(ambient, key, fill, rim);

  // Procedural studio softboxes for native material reflections. No image requests.
  const reflections = native ? studioReflection() : null;
  if (reflections) scene.environment = reflections;

  const materials = {
    light: surface([0xffffff, .58, 0]), dark: surface([0xffffff, .62, 0]), inlay: surface([0xffffff, .55, 0]),
    floor: surface([0xffffff, .94, 0]), frame: surface([0xffffff, .40, .18]), accent: surface([0xffffff, .3, .55]),
    selected: surface([0xd4df8a, .48, 0]), trail: surface([0xd6a65a, .52, 0]),
    move: surface([0x54bd99, .52, 0]), capture: surface([0xde8265, .48, 0]),
    hint: new THREE.MeshBasicMaterial({ color: 0x143732 }),
    focus: new THREE.MeshBasicMaterial({ color: 0xffffff }),
    grainLight: surface([0xffffff, .48, 0]), grainDark: surface([0xffffff, .48, 0]),
  };
  const geometries = new Set<THREE.BufferGeometry>();
  const ground = mesh(new THREE.PlaneGeometry(80,80), materials.floor, scene, 0,-.58,0);
  ground.rotation.x = -Math.PI / 2;
  ground.castShadow = false;
  mesh(new THREE.BoxGeometry(8.82,.18,8.82), materials.frame, scene, 0,-.35,0);
  mesh(new THREE.BoxGeometry(8.58,.16,8.58), materials.inlay, scene, 0,-.23,0);
  mesh(new THREE.BoxGeometry(8.66,.035,8.66), materials.accent, scene, 0,-.29,0);
  mesh(new THREE.BoxGeometry(8.10,.045,8.10), materials.accent, scene, 0,-.13,0);
  const stud = new THREE.CylinderGeometry(.078,.078,.018,12);
  for (const x of [-4.16, 4.16]) for (const z of [-4.16, 4.16]) {
    mesh(stud, materials.accent, scene, x, -.146, z);
  }

  const stages = {
    dark: new THREE.Group(), chamber: new THREE.Group(), infinity: new THREE.Group(), simulation: new THREE.Group(),
  };
  scene.add(...Object.values(stages));
  // A brass compass echoes the knight crest without adding textures or lights.
  for (const radius of [5.45, 5.6, 6.25]) {
    const orbit = mesh(new THREE.RingGeometry(radius, radius + .025, 96), materials.accent, stages.dark, 0, -.56, 0);
    orbit.rotation.x = -Math.PI / 2;
    orbit.castShadow = false;
  }
  const marker = new THREE.BoxGeometry(.06, .012, .24);
  for (let i = 0; i < 32; i++) {
    const angle = i * Math.PI / 16;
    const tick = mesh(marker, materials.accent, stages.dark, Math.sin(angle) * 5.94, -.55, Math.cos(angle) * 5.94);
    tick.rotation.y = angle;
    tick.castShadow = false;
  }
  mesh(new THREE.CylinderGeometry(6.35, 6.48, .15, native ? 72 : 40), materials.frame, stages.chamber, 0,-.5,0);
  const brass = mesh(new THREE.RingGeometry(6.06,6.16,56), materials.accent, stages.chamber, 0,-.423,0);
  brass.rotation.x = -Math.PI / 2;
  mesh(new THREE.BoxGeometry(10.05,.09,10.05), materials.floor, stages.infinity, 0,-.5,0);
  mesh(new THREE.BoxGeometry(10.24,.025,10.24), materials.accent, stages.infinity, 0,-.524,0);
  mesh(new THREE.BoxGeometry(11,.075,11), materials.frame, stages.simulation, 0,-.51,0);
  const strips = new THREE.BoxGeometry(.028,.004,10.7);
  for (let i = -5; i <= 5; i++) {
    mesh(strips, materials.accent, stages.simulation, i, -.47, 0);
    mesh(strips, materials.accent, stages.simulation, 0, -.47, i).rotation.y = Math.PI/2;
  }

  const tiles = new Map<Square, THREE.Mesh<THREE.BoxGeometry, THREE.MeshStandardMaterial>>();
  const grains = new Map<Square, THREE.Group>();
  const tileShape = new THREE.BoxGeometry(.995,.105,.995);
  const grainShape = new THREE.BoxGeometry(.62,.001,.017);
  for (let rank = 1; rank <= 8; rank++) for (let file = 0; file < 8; file++) {
    const square = `${"abcdefgh"[file]}${rank}` as Square;
    const light = (file + rank - 1) % 2 === 1;
    const tile = mesh(tileShape, light ? materials.light : materials.dark, scene, file - halfBoard, tileHeight, 4.5 - rank);
    tile.userData.square = square;
    tile.userData.base = tile.material;
    tiles.set(square, tile);
    const grain = new THREE.Group();
    const seed = file * 7 + rank * 11;
    tile.add(grain);
    for (let stripe = 0; stripe < 2; stripe++) {
      const offset = stripe ? -.13 : .10;
      const detail = mesh(grainShape, light ? materials.grainLight : materials.grainDark, grain,
        (seed % 7 - 3) * .032, .0535, offset + (seed % 5 - 2) * .048);
      detail.scale.x = .37 + ((seed + stripe * 3) % 7) * .068;
      detail.rotation.y = (seed % 5 - 2) * .055;
      detail.castShadow = false;
      detail.raycast = () => {};
    }
    grains.set(square, grain);
  }

  const dot = new THREE.CircleGeometry(.12,24);
  const ring = new THREE.RingGeometry(.395,.455,40);
  geometries.add(dot).add(ring);

  function mesh<G extends THREE.BufferGeometry, M extends THREE.Material>(
    geometry: G, material: M, parent: THREE.Object3D, x: number, y: number, z: number,
  ) {
    geometries.add(geometry);
    const item = new THREE.Mesh(geometry, material);
    item.position.set(x, y, z);
    item.castShadow = true;
    item.receiveShadow = true;
    parent.add(item);
    return item;
  }

  let showGrain = false;
  return {
    scene, tiles, materials, dot, ring,
    apply({ environment, finish }: BoardAppearance) {
      const look = environments[environment];
      const finishId = finish === "environment" ? look.board : finish;
      const board = boardFinishes[finishId];
      background.setHex(look.background);
      ambient.color.setHex(look.sky);
      ambient.groundColor.setHex(look.bounce);
      key.color.setHex(look.key);
      fill.color.setHex(look.fill);
      rim.color.setHex(look.rim);
      scene.environmentIntensity = look.intensity;
      materials.floor.color.setHex(look.floor);
      materials.frame.color.setHex(look.frame);
      materials.accent.color.setHex(look.accent);
      for (const name of ["light","dark","inlay"] as const) {
        const [color, roughness, metalness] = board[name];
        materials[name].color.setHex(color);
        materials[name].roughness = roughness;
        materials[name].metalness = metalness;
      }
      for (const id of Object.keys(stages) as Array<keyof typeof stages>) stages[id].visible = id === environment;
      showGrain = finishId === "wood" || finishId === "walnut" || finishId === "marble";
      materials.grainLight.color.copy(materials.light.color).multiplyScalar(finishId === "marble" ? .85 : .96);
      materials.grainDark.color.copy(materials.dark.color).lerp(materials.light.color, finishId === "marble" ? .10 : .035);
      for (const [square, grain] of grains) {
        grain.scale.z = finishId === "marble" ? .75 : 1;
        grain.rotation.y = (finishId === "marble" ? .60 : .12) * (Number(square[1]) % 3 - 1);
        grain.visible = showGrain && tiles.get(square)!.material === tiles.get(square)!.userData.base;
      }
    },
    showFinish(square: Square, visible: boolean) {
      grains.get(square)!.visible = showGrain && visible;
    },
    dispose() {
      reflections?.dispose();
      key.shadow.dispose();
      geometries.forEach(geometry => geometry.dispose());
      Object.values(materials).forEach(material => material.dispose());
    },
  };
}

function studioReflection() {
  const width = 64;
  const height = 32;
  const pixels = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const base = 37 + 41 * Math.cos(Math.PI * y / height) ** 2;
    const softbox = 175 * Math.exp(-((x - 15)**2 / 66 + (y - 8)**2 / 13));
    const rim = 141 * Math.exp(-((x - 46)**2 / 30 + (y - 12)**2 / 15));
    pixels.set([base + softbox + rim*.78, base + softbox*.92 + rim*.9, base + softbox*.8 + rim, 255], (y*width+x)*4);
  }
  const texture = new THREE.DataTexture(pixels, width, height);
  texture.mapping = THREE.EquirectangularReflectionMapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.minFilter = texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}
