import { leg, fabric, face, sleeve } from "./anatomy";
import * as T from "three";
const sphere = new T.SphereGeometry(1, 10, 7),
  box = new T.BoxGeometry(),
  tube = new T.CylinderGeometry(1, 1, 1, 9),
  taper = new T.CylinderGeometry(1, 0.72, 1, 10);
const paint = new Map<string, T.MeshStandardMaterial>();
export function part(
  parent: T.Object3D,
  geo: T.BufferGeometry,
  color: string,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
) {
  if (!paint.has(color))
    paint.set(color, new T.MeshStandardMaterial({ color, roughness: 0.65 }));
  const mesh = new T.Mesh(geo, paint.get(color));
  mesh.position.set(x, y, z);
  mesh.scale.set(w, h, d);
  parent.add(mesh);
  return mesh;
}
function pivot(parent: T.Object3D, x: number, y: number, z: number) {
  const g = new T.Group();
  g.position.set(x, y, z);
  parent.add(g);
  return g;
}
export function athlete(
  scene: T.Group,
  nfl: boolean,
  index: number,
  side: number,
) {
  const root = pivot(scene, 0, 0, 0),
    body = pivot(root, 0, 1, 0),
    head = pivot(body, 0, 0.72, 0);
  const shirt = side ? "#faf4ec" : "#1162b3",
    trim = side ? "#ba2525" : "#ffca42",
    pants = side ? "#bf272b" : nfl ? "#e4eef8" : "#12589e",
    skin = ["#80482e", "#b87550", "#603323", "#e3a179"][(index + side) % 4],
    black = "#171927",
    white = "#ffffff";
  const ball = (
    p: T.Group,
    c: string,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
  ) => part(p, sphere, c, x, y, z, w, h, d);
  const slab = (
    p: T.Group,
    c: string,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
  ) => part(p, box, c, x, y, z, w, h, d);
  const { cloth, bend } = fabric();
  part(body, cloth, shirt, 0, 0, 0, nfl ? 1.11 : 0.94, 1, 1);
  part(body, tube, trim, 0, 0.591, 0, 0.131, 0.022, 0.121);
  for (const j of [-1, 1]) {
    slab(body, trim, j * (nfl ? 0.226 : 0.19), 0.326, 0, 0.02, 0.4, 0.095);
    if (nfl) ball(body, shirt, j * 0.23, 0.519, 0, 0.138, 0.119, 0.171);
  }
  for (const face of [-1, 1])
    for (let j = 0; j < 4; j++)
      slab(
        body,
        trim,
        (j - 1.5) * 0.026,
        0.515,
        0.163 * face,
        0.019,
        0.013,
        0.008,
      );
  part(body, tube, trim, 0, 0.069, 0, 0.215, 0.045, 0.154);
  ball(body, pants, 0, 0, 0, 0.226, 0.14, 0.164);
  ball(body, skin, 0, 0.617, 0, 0.094, 0.14, 0.094);
  part(head, face(index), skin, 0, 0, 0, 1 + (index % 3) * 0.035, 1, 1);
  const lip = "#652f2a";
  ball(head, lip, 0, 0.01, 0.128, 0.038, 0.009, 0.008);
  ball(head, black, 0, 0.012, 0.136, 0.029, 0.002, 0.003);
  for (const j of [-1, 1]) {
    ball(head, skin, j * 0.054, 0.046, 0.105, 0.044, 0.025, 0.019);
    ball(head, skin, j * 0.045, 0.093, 0.115, 0.036, 0.014, 0.015);
    ball(head, "#ddd4c3", j * 0.046, 0.079, 0.122, 0.023, 0.009, 0.009);
    ball(head, black, j * 0.046, 0.079, 0.131, 0.008, 0.008, 0.004);
    slab(head, black, j * 0.046, 0.099, 0.124, 0.046, 0.008, 0.009).rotation.z =
      j * 0.1;
  }
  if (index % 3 === 1)
    ball(head, "#281e19", 0, -0.028, 0.093, 0.075, 0.031, 0.03);
  ball(head, skin, 0, 0.05, 0.135, 0.023, 0.033, 0.024);
  ball(head, skin, 0, -0.01, 0.06, 0.098, 0.079, 0.071);
  for (const j of [-1, 1]) {
    ball(head, skin, 0.119 * j, 0.062, 0, 0.021, 0.033, 0.025);
  }
  if (nfl) {
    ball(
      head,
      side ? "#b51e26" : "#123d77",
      0,
      0.118,
      -0.025,
      0.168,
      0.173,
      0.166,
    );
    for (let n = 0; n < 10; n++) {
      const angle = n * 0.21 - 0.58;
      slab(
        head,
        trim,
        0,
        0.118 + 0.174 * Math.cos(angle),
        -0.025 + 0.166 * Math.sin(angle),
        0.039,
        0.006,
        0.039,
      ).rotation.x = angle;
    }
    slab(head, trim, 0, 0.186, 0.12, 0.31, 0.028, 0.104);
    for (const sign of [-1, 1]) {
      ball(head, shirt, 0.136 * sign, 0.05, 0, 0.04, 0.095, 0.079);
      slab(head, black, 0.145 * sign, 0.014, 0.129, 0.014, 0.016, 0.18);
      slab(head, black, 0.087 * sign, 0.008, 0.217, 0.01, 0.11, 0.012);
    }
    for (const y of [-0.04, 0.018, 0.06])
      slab(head, black, 0, y, 0.216, 0.304, 0.01, 0.012);
  } else {
    ball(head, black, 0, 0.169, -0.018, 0.129, 0.09, 0.127);
    for (let j = 0; j < 17; j++)
      ball(
        head,
        black,
        0.094 * Math.sin(j * 2),
        0.183 + 0.008 * Math.sin(j * 11),
        0.106 * Math.cos(j * 2) - 0.012,
        0.026,
        index % 3 === 2 ? 0.05 : 0.024,
        0.027,
      );
    if (index % 2 === 0)
      part(head, tube, trim, 0, 0.141, 0, 0.128, 0.033, 0.134);
  }
  // Raised jersey numerals on front and back.
  const digits = [
    "abcdef",
    "bc",
    "abged",
    "abgcd",
    "fgbc",
    "afgcd",
    "afgecd",
    "abc",
    "abcdefg",
    "abfgcd",
  ];
  for (const face of [-1, 1])
    for (const [n, digit] of String(index + 1)
      .padStart(2, "0")
      .split("")
      .entries())
      for (const k of digits[+digit]) {
        const h = "adg".includes(k),
          x = (n - 0.5) * 0.108 + (h ? 0 : "bc".includes(k) ? 0.037 : -0.037),
          y = h
            ? k === "g"
              ? 0
              : k === "a"
                ? 0.078
                : -0.078
            : "bf".includes(k)
              ? 0.039
              : -0.039;
        slab(
          body,
          side ? "#94162b" : white,
          x * face,
          0.383 + y,
          0.172 * face,
          h ? 0.085 : 0.018,
          h ? 0.018 : 0.081,
          0.008,
        );
      }
  const limbs = [-1, 1].map((sign) => {
    const hip = pivot(root, sign * 0.127, 0.98, 0),
      knee = pivot(hip, 0, -0.47, 0),
      arm = pivot(body, sign * (nfl ? 0.315 : 0.253), 0.51, 0),
      elbow = pivot(arm, 0, -0.33, 0);
    ball(hip, pants, 0, -0.206, 0, 0.13, 0.301, 0.142);
    part(hip, taper, pants, 0, -0.22, 0, 0.137, 0.382, 0.146);
    slab(hip, trim, 0.122 * sign, -0.21, 0, 0.022, 0.33, 0.05);
    const flex = leg(hip, nfl ? pants : skin);
    part(knee, taper, white, 0, -0.325, 0, 0.078, 0.207, 0.079);
    part(knee, tube, trim, 0, -0.252, 0, 0.08, 0.026, 0.081);
    const foot = pivot(knee, 0, -0.443, 0);
    ball(foot, index % 2 ? black : white, 0, 0, 0.06, 0.094, 0.069, 0.173);
    slab(foot, trim, 0, -0.047, 0.058, 0.162, 0.025, 0.295);
    for (let j = 0; j < 3; j++)
      slab(
        foot,
        index % 2 ? white : black,
        0,
        0.06 - j * 0.005,
        0.068 + j * 0.028,
        0.088,
        0.009,
        0.009,
      );
    arm.rotation.z = sign * 0.19;
    const deform = sleeve(arm, skin);
    ball(
      arm,
      nfl ? shirt : skin,
      0,
      -0.019,
      0,
      nfl ? 0.142 : 0.091,
      nfl ? 0.151 : 0.107,
      nfl ? 0.163 : 0.102,
    );
    if (nfl) part(arm, tube, trim, 0, -0.119, 0, 0.102, 0.045, 0.114);
    for (let j = 0; j < 4; j++)
      ball(
        elbow,
        nfl ? trim : skin,
        (j - 1.5) * 0.019,
        -0.39,
        0,
        0.012,
        0.044,
        0.027,
      );
    for (let j = 0; j < 3; j++)
      slab(
        knee,
        index % 2 ? white : black,
        0,
        -0.393,
        0.06 + j * 0.031,
        0.118,
        0.009,
        0.012,
      );
    part(elbow, tube, white, 0, -0.25, 0, 0.055, 0.046, 0.055);
    ball(
      elbow,
      nfl ? trim : skin,
      -sign * 0.047,
      -0.34,
      0.034,
      0.021,
      0.05,
      0.019,
    ).rotation.z = -sign * 0.42;
    ball(elbow, nfl ? trim : skin, 0, -0.332, 0, 0.055, 0.09, 0.063);
    return {
      deform,
      flex,
      foot,
      hand: pivot(elbow, 0, -0.332, 0),
      hip,
      knee,
      arm,
      elbow,
      sign,
    };
  });
  return {
    root,
    hand: limbs[1].hand,
    pose(
      time: number,
      speed: number,
      carry: boolean,
      reach: number,
      block: number,
    ) {
      const phase = time * 8 + index * 2;
      body.rotation.z = 0.054 * speed * Math.sin(phase);
      body.rotation.x = nfl ? 0.34 + block * 0.25 : 0.15 - 0.21 * reach;
      head.rotation.x = -body.rotation.x * 0.78;
      body.rotation.y = 0.13 * Math.sin(phase) * speed;
      bend(body.rotation.y, block + reach);
      head.rotation.y =
        -body.rotation.y * 0.65 + 0.08 * Math.sin(time * 2.2 + index);
      head.rotation.z = -body.rotation.z * 0.84;
      body.position.y = 1 + 0.032 * speed * Math.cos(phase * 2);
      let ground = 0;
      for (const { deform, flex, foot, sign, hip, knee, arm, elbow } of limbs) {
        const wave = Math.sin(phase) * sign * speed;
        // Load the hips during a block and roll the trailing foot through toe-off.
        hip.rotation.x = -0.22 - 0.55 * wave - 0.19 * block;
        knee.rotation.x = 0.43 + 0.64 * Math.max(0, -wave) + 0.38 * block;
        flex(knee.rotation.x);
        const planted = 1 - T.MathUtils.smoothstep(-wave, 0, 0.85);
        foot.rotation.x =
          -(hip.rotation.x + knee.rotation.x) * planted + 0.22 * (1 - planted);
        ground = Math.max(
          ground,
          0.47 * Math.cos(hip.rotation.x) +
            0.443 * Math.cos(hip.rotation.x + knee.rotation.x) +
            0.05,
        );
        arm.rotation.x =
          (carry && sign === 1 ? -0.55 : 0.72 * wave) * (1 - reach) -
          reach * (nfl ? 1.5 : 2.67) -
          block * 1.05;
        elbow.rotation.x =
          (carry && sign === 1 ? -1.3 : -0.86 - 0.36 * wave) *
          (1 - 0.82 * reach);
        deform(elbow.rotation.x);
      }
      root.position.y += ground - 0.92;
    },
  };
}
// Synthetic 500 ms hand-to-hand cycle: accelerate into floor contact, then rebound.
// The shared simulation clock also puts each four-second period boundary at the hand.
export function dribbleHeight(ms: number, hand: number, radius: number, weight: number) {
  const phase = (ms % 500) / 500;
  const descent = 2 * Math.min(phase, 1 - phase);
  return Math.max(radius, hand - (hand - radius) * descent ** 2 * weight);
}
export function equipment(scene: T.Group, nfl: boolean) {
  const ball = part(
    scene,
    sphere,
    nfl ? "#974326" : "#e76216",
    0,
    0,
    0,
    nfl ? 0.165 : 0.413,
    nfl ? 0.107 : 0.413,
    nfl ? 0.107 : 0.413,
  );
  for (const y of [-0.58, 0.58])
    part(ball, tube, nfl ? "#fdf3cf" : "#301713", 0, y, 0, 0.83, 0.065, 0.83);
  if (!nfl)
    part(ball, tube, "#301713", 0, 0, 0, 1.01, 0.03, 1.01).rotation.z =
      Math.PI / 2;
  return ball;
}
