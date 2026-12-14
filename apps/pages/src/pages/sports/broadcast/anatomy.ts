import * as T from "three";
// Horizontal sections in metres, from the pelvis up or shoulder down.
type Section = [number, number, number, number?];
export function contour(rows: Section[], sides = 16) {
  const pos: number[] = [],
    indices: number[] = [];
  for (const [j, [y, w, d, z = 0]] of rows.entries())
    for (let i = 0; i < sides; i++) {
      const a = (i * 2 * Math.PI) / sides;
      pos.push(w * Math.sin(a), y, d * Math.cos(a) + z);
      if (j) {
        const k = j * sides + i,
          l = j * sides + ((i + 1) % sides);
        indices.push(k - sides, l - sides, k, k, l - sides, l);
      }
    }
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(pos, 3));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}
export const jersey = contour(
  [
    [0.04, 0.202, 0.135],
    [0.12, 0.207, 0.14],
    [0.17, 0.226, 0.149],
    [0.2, 0.211, 0.144],
    [0.24, 0.224, 0.152],
    [0.3, 0.23, 0.151],
    [0.43, 0.27, 0.17],
    [0.5, 0.276, 0.163],
    [0.56, 0.253, 0.14],
    [0.59, 0.179, 0.124],
    [0.61, 0.098, 0.09],
  ],
  24,
);
export const skull = contour(
  [
    [-0.055, 0.045, 0.052, 0.064],
    [-0.025, 0.079, 0.089, 0.036],
    [0.018, 0.099, 0.109, 0.02],
    [0.06, 0.113, 0.131, 0.004],
    [0.094, 0.113, 0.133],
    [0.145, 0.111, 0.128, -0.006],
    [0.185, 0.09, 0.11, -0.008],
    [0.209, 0.066, 0.074],
    [0.222, 0.008, 0.01],
  ],
  24,
);
// Two-bone linear blend skinning in shoulder space, shared by CPU and GPU.
export function sleeve(parent: T.Group, color: string) {
  const g = contour(
    [
      [-0.302, 0.044, 0.041],
      [-0.235, 0.049, 0.054],
      [-0.153, 0.061, 0.069],
      [-0.095, 0.074, 0.077],
      [-0.04, 0.071, 0.068],
      [0, 0.063, 0.066],
      [0.038, 0.068, 0.07],
      [0.086, 0.075, 0.078],
      [0.155, 0.086, 0.097],
      [0.235, 0.09, 0.09],
      [0.305, 0.087, 0.078],
      [0.36, 0.065, 0.061],
    ],
    12,
  );
  return hinge(parent, color, g, 0.33);
}
// Shared linear skin deformation. Rest coordinates are relative to the joint.
export function leg(parent: T.Group, color: string) {
  return hinge(
    parent,
    color,
    contour(
      [
        [-0.3, 0.055, 0.057, -0.014],
        [-0.22, 0.068, 0.074, -0.02],
        [-0.15, 0.083, 0.091, -0.018],
        [-0.085, 0.078, 0.081, -0.01],
        [-0.045, 0.072, 0.075],
        [0, 0.076, 0.082, 0.008],
        [0.035, 0.081, 0.087, 0.008],
        [0.095, 0.093, 0.099],
        [0.165, 0.103, 0.114],
      ],
      14,
    ),
    0.47,
  );
}
function hinge(
  parent: T.Group,
  color: string,
  g: T.BufferGeometry,
  length: number,
) {
  g.translate(0, -length, 0);
  const attr = g.getAttribute("position"),
    rest = attr.array.slice(),
    mesh = new T.Mesh(
      g,
      new T.MeshStandardMaterial({ color, roughness: 0.62 }),
    );
  parent.add(mesh);
  return (bend: number) => {
    const c = Math.cos(bend),
      s = Math.sin(bend);
    for (let j = 0; j < attr.count; j++) {
      const y = rest[j * 3 + 1] + length,
        z = rest[j * 3 + 2],
        w = T.MathUtils.smoothstep(-y, -0.072, 0.072);
      attr.setXYZ(
        j,
        rest[j * 3],
        y + (y * c - z * s - y) * w - length,
        z + (y * s + z * c - z) * w,
      );
    }
    attr.needsUpdate = true;
    g.computeVertexNormals();
  };
}

// Subtle, deterministic garment creases; reset from bind positions on every seek.
export function fabric() {
  const cloth = jersey.clone();
  const pos = cloth.getAttribute("position");
  const bind = pos.array.slice();
  return {
    cloth,
    bend(twist: number, lean: number) {
      for (let i = 0; i < pos.count; i++) {
        const x = bind[i * 3],
          y = bind[i * 3 + 1],
          z = bind[i * 3 + 2];
        const fold =
          Math.sin(56 * y + 11 * x + twist * 8) *
          Math.exp(-38 * (y - 0.195) ** 2);
        const side = Math.abs(x) / 0.25;
        const tension = 1 + (0.024 + 0.04 * lean) * side * fold;
        pos.setXYZ(i, x * tension, y + 0.014 * side * fold, z * tension);
      }
      pos.needsUpdate = true;
      cloth.computeVertexNormals();
    },
  };
}

// Orbital sockets and cheek contours in face space, with distinct jaw widths.
export function face(index: number) {
  const mesh = skull.clone(),
    p = mesh.getAttribute("position");
  for (let i = 0; i < p.count; i++) {
    const x = Math.abs(p.getX(i)),
      y = p.getY(i),
      z = p.getZ(i);
    if (y < 0.02) p.setX(i, p.getX(i) * (0.94 + 0.04 * (index % 4)));
    if (z <= 0) continue;
    const socket = Math.exp(
      -(((x - 0.046) / 0.033) ** 2 + ((y - 0.081) / 0.026) ** 2),
    );
    const cheek = Math.exp(
      -(((x - 0.062) / 0.036) ** 2 + ((y - 0.05) / 0.025) ** 2),
    );
    p.setZ(i, z - 0.014 * socket + 0.007 * cheek);
  }
  mesh.computeVertexNormals();
  return mesh;
}
