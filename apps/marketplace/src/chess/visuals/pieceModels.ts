import * as THREE from "three";
import type { Color, PieceSymbol } from "chess.js";
import { collections, type BoardAppearance } from "./presets";
import { surface } from "./materials";

const profiles: Record<PieceSymbol, readonly [number, number][]> = {
  p: [[0,0],[.29,0],[.34,.055],[.31,.12],[.23,.17],[.16,.38],[.20,.44],[.14,.49]],
  r: [[0,0],[.34,0],[.37,.055],[.31,.13],[.24,.18],[.22,.55],[.29,.61],[.29,.69],[.22,.74]],
  n: [[0,0],[.34,0],[.37,.055],[.31,.13],[.24,.18],[.23,.31],[.21,.49],[.17,.62]],
  b: [[0,0],[.34,0],[.37,.055],[.31,.13],[.24,.18],[.15,.55],[.23,.61],[.16,.67],[.12,.82],[.07,.88]],
  q: [[0,0],[.35,0],[.38,.055],[.32,.13],[.25,.18],[.15,.63],[.27,.69],[.31,.78],[.25,.84]],
  k: [[0,0],[.36,0],[.39,.055],[.33,.13],[.26,.18],[.16,.66],[.29,.74],[.25,.83],[.16,.87]],
};

// Both sides share an authored geometry template. Instances borrow mesh resources;
// only this active collection owns them. The lower-detail path retains each silhouette.
export function createPieceModels(id: BoardAppearance["collection"], software: boolean) {
  const recipe = collections[id];
  const machined = recipe.form === "machined";
  const carved = recipe.form === "carved";
  const stepped = recipe.form === "stepped";
  const fluted = recipe.form === "fluted";
  const segments = software ? (machined ? 8 : 16) : recipe.segments;
  const geometries = new Set<THREE.BufferGeometry>();
  const sides = { w: recipe.white, b: recipe.black };
  const materials = { w: makeFinish("w"), b: makeFinish("b") };
  const templates = new Map<PieceSymbol, THREE.Group>();

  function makeFinish(side: Color) {
    const { body, trim, accent } = sides[side];
    return [surface(body), surface(trim), surface(accent)];
  }

  function template(type: PieceSymbol) {
    const group = new THREE.Group();
    function part(geometry: THREE.BufferGeometry, finish: number, x: number, y: number, z = 0) {
      geometries.add(geometry);
      const mesh = new THREE.Mesh(geometry, materials.w[finish]);
      mesh.userData.finish = finish;
      mesh.position.set(x,y,z);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      group.add(mesh);
      return mesh;
    }
    const cylinder = (top: number, bottom: number, h: number) => new THREE.CylinderGeometry(top, bottom, h, segments);
    const orb = (r: number) => machined ? new THREE.OctahedronGeometry(r, 0) : new THREE.SphereGeometry(r, segments, software ? 8 : 14);
    const torus = (r: number, tube: number) => new THREE.TorusGeometry(r, tube, software ? 4 : 8, segments);

    part(cylinder(stepped ? .34 : .31, .36, carved ? .12 : .10), 1, 0, .06);
    part(cylinder(.28, .31, .08), 0, 0, .14);
    for (let j = 0; j < recipe.bands; j++) {
      part(torus(.31 - j * .024, .014), j === 1 ? 1 : 2, 0, .112 + j * .029).rotation.x = Math.PI / 2;
    }
    const outline: THREE.Vector2[] = [];
    for (const [radius, height] of profiles[type]) {
      const r = height > .16 && height < .68 ? radius * recipe.waist : radius;
      const last = outline.at(-1);
      if (stepped && last && height > .18 && r > 0) outline.push(new THREE.Vector2(last.x, height - .035));
      if (fluted && last && height > .23 && height < .7) outline.push(new THREE.Vector2((r + last.x) * .53, (height + last.y) / 2));
      outline.push(new THREE.Vector2(r, height));
    }
    part(new THREE.LatheGeometry(outline, segments), 0, 0, .18);

    if (type === "p") {
      part(orb(carved ? .19 : .18), 0, 0, .72);
      if (fluted || stepped) part(torus(.19,.023), 1, 0, .59).rotation.x = Math.PI / 2;
    }
    if (type === "r") {
      part(cylinder(.31,.27,.10), 1, 0, .82);
      const merlons = fluted || carved ? 6 : 4;
      for (let i = 0; i < merlons; i++) {
        const angle = i * 2 * Math.PI / merlons;
        const top = machined ? new THREE.BoxGeometry(.16,.20,.17) : new THREE.BoxGeometry(.16,.16,.16);
        part(top, 0, Math.cos(angle)*.235, .95, Math.sin(angle)*.235).rotation.y = -angle;
      }
    }
    if (type === "n") {
      const shape = new THREE.Shape();
      shape.moveTo(-.18,.28);
      shape.lineTo(-.21,.58);
      if (carved || fluted) shape.quadraticCurveTo(-.24,.78,-.10,.89);
      else shape.lineTo(-.12,.84);
      shape.lineTo(-.04,1.04); shape.lineTo(.04,.94); shape.lineTo(.17,.80);
      if (machined || stepped) shape.lineTo(.315,.69);
      else shape.quadraticCurveTo(.23,.70,.31,.65);
      shape.lineTo(.22,.53); shape.lineTo(.10,.56);
      if (carved || fluted) shape.quadraticCurveTo(-.075,.48,-.09,.32);
      else shape.lineTo(-.05,.44);
      shape.lineTo(-.12,.30); shape.closePath();
      part(new THREE.ExtrudeGeometry(shape, { depth: .20, bevelEnabled: !machined,
        bevelThickness: .034, bevelSize: .024, bevelSegments: software ? 1 : 3, curveSegments: software ? 5 : 10 }), 0, 0, .18, -.10);
      part(orb(.047), 2, .072, .985, .13);
      part(orb(.047), 2, .072, .985, -.13);
    }
    if (type === "b") {
      part(orb(.14), 0, 0, .99);
      const slit = part(new THREE.BoxGeometry(.045,.18,.045), 1, .107, .99, .065);
      slit.rotation.z = -.55;
      part(torus(.17, .031), 1, 0, .70).rotation.x = Math.PI / 2;
      if (fluted) part(orb(.045), 2, 0, 1.142);
    }
    if (type === "q") {
      part(cylinder(.29,.24,.12), 1, 0, .81);
      const count = machined || stepped ? 6 : 8;
      for (let i = 0; i < count; i++) {
        const angle = i * 2 * Math.PI / count;
        const jewel = fluted ? new THREE.ConeGeometry(.067,.16,6) : orb(.066);
        part(jewel, i % 2 === 0 ? 0 : 2, Math.cos(angle)*.245, 1, Math.sin(angle)*.245);
      }
      part(orb(.099), 2, 0, 1.065);
    }
    if (type === "k") {
      part(torus(.24,.032), 1, 0, .82).rotation.x = Math.PI / 2;
      part(new THREE.BoxGeometry(.079,.37,.079), 0, 0, 1.17);
      part(new THREE.BoxGeometry(fluted ? .29 : .25,.075,.079), 0, 0, 1.23);
      part(orb(.09), 2, 0, .95);
      if (fluted) part(orb(.052), 2, 0, 1.375);
    }
    return group;
  }

  return {
    dress(piece: THREE.Object3D, type: PieceSymbol, side: Color) {
      let source = templates.get(type);
      if (!source) {
        source = template(type);
        templates.set(type, source);
      }
      piece.clear();
      piece.rotation.y = type === "n" ? (side === "w" ? .38 : Math.PI + .38) : 0;
      for (const original of source.children as THREE.Mesh[]) {
        const mesh = original.clone();
        mesh.material = materials[side][mesh.userData.finish];
        mesh.userData.square = piece.userData.square;
        piece.add(mesh);
      }
    },
    dispose() {
      geometries.forEach(geometry => geometry.dispose());
      Object.values(materials).flat().forEach(material => material.dispose());
    },
  };
}
