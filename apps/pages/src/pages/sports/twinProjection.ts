import { PerspectiveCamera, Vector3 } from "three";
import type { Twin } from "../../../../../services/sports-data/twins/model";

// Software rasterization keeps the same 3D projection on GPU-less workstations.
export function draw(
  ctx: CanvasRenderingContext2D,
  t: Twin,
  ms: number,
  mode: string,
  inspect: number,
) {
  const W = ctx.canvas.width,
    H = ctx.canvas.height,
    nfl = t.identity.sport === "NFL",
    L = t.arena.length / 2,
    D = t.arena.width / 2;
  const camera = new PerspectiveCamera(42, W / H, 1, 400);
  const scale = nfl ? 1.14 : 0.95;
  if (mode === "Overhead") camera.position.set(0, 87, 0.01);
  else if (mode === "End line")
    camera.position.set(-112 * scale, 46 * scale, 0);
  else camera.position.set(0, 62 * scale, 68 * scale);
  camera.lookAt(0, 0, mode === "Broadcast" ? 5 : 0);
  camera.updateMatrixWorld();
  type Point = [number, number, number];
  function project(p: Point) {
    const v = new Vector3(...p).project(camera);
    return [((1 + v.x) * W) / 2, ((1 - v.y) * H) / 2] as const;
  }
  function path(points: Point[], color: string, fill = false, width = 1.6) {
    ctx.beginPath();
    points.forEach((p, i) => {
      const [x, y] = project(p);
      if (i) ctx.lineTo(x, y);
      else ctx.moveTo(x, y);
    });
    if (fill) {
      ctx.fillStyle = color;
      ctx.fill();
    } else {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.stroke();
    }
  }
  const rect = (
    x: number,
    z: number,
    r: number,
    b: number,
    c: string,
    fill = true,
  ) =>
    path(
      [
        [x, 0, z],
        [r, 0, z],
        [r, 0, b],
        [x, 0, b],
        [x, 0, z],
      ],
      c,
      fill,
    );
  function ring(
    x: number,
    z: number,
    r: number,
    c: string,
    y = 0,
    fill = false,
  ) {
    path(
      Array.from({ length: 49 }, (_, i): Point => [
        x + r * Math.cos((i * Math.PI) / 24),
        y,
        z + r * Math.sin((i * Math.PI) / 24),
      ]),
      c,
      fill,
    );
  }
  const sky = ctx.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, "#152f44");
  sky.addColorStop(1, "#071422");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, H);
  for (let i = 0; i < 3; i++)
    rect(
      -L - 3 - i * 3,
      -D - 3 - i * 3,
      L + 3 + i * 3,
      D + 3 + i * 3,
      "#315064",
      false,
    );
  const white = "#fff9eb";
  for (const sign of [-1, 1]) {
    path(
      [
        [-L, 0, D * sign],
        [L, 0, D * sign],
        [L, -2, D * sign],
        [-L, -2, D * sign],
      ],
      "#183947",
      true,
    );
    path(
      [
        [L * sign, 0, D],
        [L * sign, 0, -D],
        [L * sign, -2, -D],
        [L * sign, -2, D],
      ],
      "#214254",
      true,
    );
  }
  if (nfl) {
    for (let x = -50; x < 50; x += 5)
      rect(x, -D, x + 5, D, x % 10 ? "#157561" : "#186955");
    for (const s of [-1, 1])
      rect(50 * s, -D, 60 * s, D, s === 1 ? "#853d37" : "#184e89");
    for (let x = -50; x <= 50; x++) {
      if (x % 5 === 0)
        path(
          [
            [x, 0, -D],
            [x, 0, D],
          ],
          "#cce8d9",
        );
      for (const z of [-4, 4])
        path(
          [
            [x, 0, z],
            [x, 0, z + 0.65],
          ],
          white,
        );
      if (x % 10 === 0 && Math.abs(x) < 50)
        for (const z of [-19, 20]) {
          ctx.fillStyle = "#cbe7da";
          ctx.font = "bold 16px sans-serif";
          ctx.textAlign = "center";
          ctx.fillText(String(50 - Math.abs(x)), ...project([x, 0, z]));
        }
    }
  } else {
    for (let x = -47; x < 47; x++)
      rect(x, -D, x + 1, D, ["#d49b5d", "#dba669", "#dfa96e"][Math.abs(x) % 3]);
    for (const s of [-1, 1]) {
      rect(47 * s, -8, 28 * s, 8, s === 1 ? "#aa4e39" : "#216098");
      rect(47 * s, -8, 28 * s, 8, white, false);
      ring(28 * s, 0, 6, white);
      path(
        Array.from({ length: 51 }, (_, i): Point => [
          s * (42 - 23.75 * Math.cos((i - 25) * 0.048)),
          0,
          23.75 * Math.sin((i - 25) * 0.048),
        ]),
        white,
      );
      for (const z of [-22, 22])
        path(
          [
            [47 * s, 0, z],
            [33.4 * s, 0, z],
          ],
          white,
        );
    }
    ring(0, 0, 6, white);
    path(
      [
        [0, 0, -D],
        [0, 0, D],
      ],
      white,
    );
  }
  rect(-L, -D, L, D, white, false);
  for (const s of [-1, 1]) {
    if (nfl) {
      path(
        [
          [60 * s, 0, 0],
          [60 * s, 4, 0],
        ],
        "#ffd15a",
        false,
        4,
      );
      path(
        [
          [60 * s, 11, -3],
          [60 * s, 4, -3],
          [60 * s, 4, 3],
          [60 * s, 11, 3],
        ],
        "#ffd15a",
        false,
        4,
      );
    } else {
      path(
        [
          [47 * s, 0, 0],
          [47 * s, 10, 0],
          [43 * s, 10, 0],
        ],
        "#132b46",
        false,
        5,
      );
      path(
        [
          [43 * s, 9, -3],
          [43 * s, 13, -3],
          [43 * s, 13, 3],
          [43 * s, 9, 3],
        ],
        "#f5faffbb",
        true,
      );
      ring(42 * s, 0, 1, "#c42f18", 10);
    }
  }
  const ix = Math.floor(ms / 4000),
    a = t.states[ix].formation,
    b = t.states[ix + 1]?.formation ?? a,
    f = (1 - Math.cos((Math.PI * (ms % 4000)) / 4000)) / 2;
  const mix = (x: number, y: number) => x + (y - x) * f;
  const actors = a.slots
    .map((p, i) => ({
      ...p,
      i,
      x: mix(p.x, b.slots[i].x),
      z: mix(p.z, b.slots[i].z),
    }))
    .sort((p, q) => (mode === "End line" ? q.x - p.x : p.z - q.z));
  for (const { x, z, side, number, i } of actors) {
    const h = nfl ? 2.45 : 6.4,
      r = nfl ? 0.93 : 1.65,
      c = side ? "#ff633f" : "#2585ff";
    ring(x, z, r * 1.4, "#07152566", 0, true);
    if (inspect === i) ring(x, z, r * 1.85, "#ffeb58");
    const [u, v] = project([x, h, z]),
      [px, py] = project([x, 0, z]),
      radius = Math.hypot(
        ...(mode === "End line"
          ? [project([x, h, z + r])[0] - u, 0]
          : [project([x + r, h, z])[0] - u, 0]),
      );
    ctx.lineCap = "round";
    const phase = Math.sin(ms / 125 + i) * f * (1 - f) * 4;
    for (const sign of [-1, 1]) {
      path(
        [
          [x, h * 0.5, z],
          [x + sign * r * 0.6, 0.15, z + sign * r * phase],
        ],
        "#14283e",
        false,
        radius * 0.6,
      );
      path(
        [
          [x, h * 0.76, z],
          [x + sign * r, h * 0.53, z - sign * r * phase],
        ],
        c,
        false,
        radius * 0.55,
      );
    }
    ctx.lineWidth = radius * 1.42;
    ctx.strokeStyle = c;
    ctx.beginPath();
    ctx.moveTo((px + u) / 2, (py + v) / 2);
    ctx.lineTo(u, v);
    ctx.stroke();
    const g = ctx.createRadialGradient(
      u - radius * 0.35,
      v - radius * 0.5,
      0,
      u,
      v,
      radius * 1.2,
    );
    g.addColorStop(0, "#fff");
    g.addColorStop(0.35, c);
    g.addColorStop(1, "#132638");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(u, v, radius * 0.77, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = white;
    ctx.stroke();
    ctx.fillStyle = white;
    ctx.textAlign = "center";
    ctx.font = "bold 12px sans-serif";
    ctx.fillText(String(number), u, v - radius - 4);
  }
  const [u, v] = project([
    mix(a.ball.x, b.ball.x),
    a.ball.y + Math.sin(f * Math.PI) * (nfl ? 5 : 9),
    mix(a.ball.z, b.ball.z),
  ]);
  ctx.fillStyle = "#ffbf28";
  ctx.beginPath();
  ctx.ellipse(u, v, 7, nfl ? 4 : 7, -0.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#31251b";
  ctx.stroke();
}
