import { build } from "esbuild";
import { once } from "node:events";
import * as T from "three";
const bundle = await build({
  entryPoints: ["apps/pages/src/pages/sports/broadcast/rig.ts"],
  bundle: true,
  write: false,
  platform: "node",
  format: "esm",
});
const { athlete, equipment } = await import(
  "data:text/javascript;base64," +
    Buffer.from(bundle.outputFiles[0].contents).toString("base64")
);
const field = process.argv[2] === "nfl",
  scene = new T.Group(),
  actors = [
    athlete(scene, field, 6, 0),
    athlete(scene, field, 10, 1),
    athlete(scene, field, 3, 1),
  ],
  ball = equipment(scene, field);
if (!field) ball.scale.setScalar(0.12);
// Synthetic tracking dolly: the carrier stays centered, with closing defenders.
for (let frame = 0; frame < 72; frame++) {
  const u = frame / 71,
    t = u * 2.35,
    drive = u * u * (3 - 2 * u),
    jump = field ? 0 : Math.sin(Math.PI * Math.max(0, (u - 0.68) / 0.32));
  for (const [i, a] of actors.entries()) {
    a.root.position.set(
      i === 0 ? 0 : i === 1 ? -1.68 + drive * 0.78 : 1.35,
      i ? 0 : jump * 0.33,
      i === 0 ? 0 : i === 1 ? -1.45 + drive * 1.19 : -2.7 + drive * 1.36,
    );
    a.root.rotation.y = i === 1 ? 0.82 : i === 2 ? -0.43 : 0.24 - 0.47 * drive;
    a.pose(
      t,
      (i ? 0.94 : 0.85) * (1 - jump * 0.8),
      i === 0,
      i ? 0 : jump,
      i === 1 ? drive * 0.75 : 0,
    );
  }
  actors[0].hand.getWorldPosition(ball.position);
  ball.position.z += 0.108;
  if (!field) {
    ball.position.y -=
      Math.max(0, ball.position.y - 0.123) *
      Math.pow(Math.abs(Math.sin(t * 6)), 4) *
      (1 - jump);
  }
  ball.rotation.x = t * 4;
  scene.updateMatrixWorld(true);
  const data = [];
  scene.traverse((mesh) => {
    if (!mesh.isMesh) return;
    const g = mesh.geometry,
      p = g.attributes.position,
      n = g.attributes.normal,
      m = new T.Matrix3().getNormalMatrix(mesh.matrixWorld);
    const vertices = [],
      normals = [];
    for (let j = 0; j < p.count; j++) {
      vertices.push(
        new T.Vector3()
          .fromBufferAttribute(p, j)
          .applyMatrix4(mesh.matrixWorld)
          .toArray(),
      );
      normals.push(
        new T.Vector3()
          .fromBufferAttribute(n, j)
          .applyMatrix3(m)
          .normalize()
          .toArray(),
      );
    }
    for (let j = 0; j < (g.index?.count ?? p.count); j += 3) {
      const [a, b, c] = [j, j + 1, j + 2].map((k) => g.index?.getX(k) ?? k);
      data.push(
        ...vertices[a],
        ...vertices[b],
        ...vertices[c],
        ...normals[a],
        ...normals[b],
        ...normals[c],
        ...mesh.material.color.toArray(),
      );
    }
  });
  const header = Buffer.alloc(8);
  header.writeInt32LE(data.length / 21);
  header.writeFloatLE(u, 4);
  process.stdout.write(header);
  if (!process.stdout.write(Buffer.from(new Float32Array(data).buffer)))
    await once(process.stdout, "drain");
}
