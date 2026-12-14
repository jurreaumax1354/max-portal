import * as T from "three";
export function rng() {
  let x = 78;
  return () => (x = (Math.imul(1664525, x) + 1013904223) >>> 0) / 4294967296;
}
export function surface(nfl: boolean) {
  const random = rng(),
    map = document.createElement("canvas"),
    L = nfl ? 60 : 47,
    D = nfl ? 26.6667 : 25,
    S = 22;
  map.width = Math.round(2 * L * S);
  map.height = Math.round(2 * D * S);
  const c = map.getContext("2d", { willReadFrequently: true })!;
  c.scale(S, S);
  c.translate(L, D);
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.strokeStyle = "#fffdf0";
  c.fillStyle = "#fff";
  c.lineWidth = 0.155;
  function rect(x: number, y: number, w: number, h: number, color: string) {
    c.fillStyle = color;
    c.fillRect(x, y, w, h);
  }
  function arc(x: number, r: number, start = 0, end = 2 * Math.PI) {
    c.beginPath();
    c.arc(x, 0, r, start, end);
    c.stroke();
  }
  if (nfl) {
    for (let x = -50; x < 50; x += 5)
      rect(x, -D, 5, 2 * D, x % 10 ? "#338143" : "#2b783d");
    for (let x = -50; x <= 50; x++) {
      if (x % 5 === 0) rect(x - 0.065, -D, 0.13, 2 * D, "#fcf9e7");
      for (const z of [-25, -3.1, 3.1, 25])
        rect(x - 0.05, z - 0.32, 0.1, 0.64, "#ffffed");
      if (x % 10 === 0 && Math.abs(x) < 50)
        for (const sign of [-1, 1]) {
          c.save();
          c.translate(x, sign * 17);
          if (sign < 0) c.rotate(Math.PI);
          c.font = "italic 900 3.4px sans-serif";
          c.fillText(String(50 - Math.abs(x)), 0, 0);
          c.restore();
        }
    }
    for (const sign of [-1, 1]) {
      c.save();
      c.translate(55 * sign, 0);
      c.rotate((sign * Math.PI) / 2);
      rect(-D, -5, D * 2, 10, sign < 0 ? "#123971" : "#90242a");
      c.font = "italic 900 6.8px sans-serif";
      c.fillStyle = "#fff";
      c.fillText(sign < 0 ? "HARBOR" : "MESA", 0, 0);
      c.restore();
    }
  } else {
    for (let z = -25; z < 25; z += 0.36)
      for (let x = -58 + random() * 10; x < 47; x += 11) {
        rect(
          x,
          z,
          11,
          0.37,
          `hsl(${33 + random() * 5} 60% ${59 + random() * 14}%)`,
        );
        rect(x, z, 11, 0.018, "#65472d66");
      }
    for (let i = 0; i < 26000; i++)
      rect(
        random() * 94 - 47,
        random() * 50 - 25,
        random() * 3,
        0.014,
        "#66330022",
      );
    c.strokeStyle = "#162d46";
    c.lineWidth = 0.18;
    for (const sign of [-1, 1]) {
      c.save();
      c.scale(sign, 1);
      rect(28, -8, 19, 16, "#154078");
      c.strokeRect(28, -8, 19, 16);
      arc(28, 6);
      arc(41.75, 23.75, Math.PI - 1.185, Math.PI + 1.185);
      for (const z of [-22, 22]) rect(32.8, z, 15, 0.19, "#142d49");
      c.strokeStyle = "white";
      arc(41.75, 4, Math.PI / 2, 1.5 * Math.PI);
      arc(28, 6, -Math.PI / 2, Math.PI / 2);
      c.restore();
    }
    rect(-0.08, -25, 0.16, 50, "#112c47");
    arc(0, 6);
  }
  c.beginPath();
  c.arc(0, 0, 5.85, 0, Math.PI * 2);
  c.fillStyle = "#0b3053";
  c.fill();
  c.strokeStyle = "#ffc352";
  c.stroke();
  c.fillStyle = "white";
  c.font = "italic 1000 3.25px sans-serif";
  c.fillText("MAX", 0, 0);
  c.strokeStyle = "white";
  c.strokeRect(-L, -D, 2 * L, 2 * D);
  const img = c.getImageData(0, 0, map.width, map.height);
  for (let i = 0; i < img.data.length; i += 4) {
    const d = (random() - 0.5) * (nfl ? 49 : 9);
    for (let j = 0; j < 3; j++) img.data[i + j] += d;
  }
  return {
    pixels: new Uint32Array(img.data.buffer),
    S,
    L,
    D,
    width: map.width,
  };
}
export type Project = (x: number, y: number, z: number) => [number, number];
export function venue(
  ctx: CanvasRenderingContext2D,
  cam: T.PerspectiveCamera,
  project: Project,
  map: ReturnType<typeof surface>,
  nfl: boolean,
) {
  const { width: w, height: h } = ctx.canvas,
    { S, L, D, width, pixels } = map,
    r = rng(),
    sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, nfl ? "#80b7dc" : "#040916");
  sky.addColorStop(0.4, nfl ? "#e8eedf" : "#25334b");
  sky.addColorStop(1, "#101928");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);
  const pos = cam.position,
    ray = (x: number, y: number) =>
      new T.Vector3(x, y, 0.4).unproject(cam).sub(pos),
    a = ray(-1, 1),
    dx = ray(1, 1).sub(a).divideScalar(w),
    dy = ray(-1, -1).sub(a).divideScalar(h);
  const image = ctx.getImageData(0, 0, w, h),
    out = new Uint32Array(image.data.buffer);
  // Ray/plane intersection gives perspective-correct field texture and stepped stands.
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      const v = a.y + i * dx.y + j * dy.y,
        u = a.x + i * dx.x + j * dy.x,
        b = a.z + i * dx.z + j * dy.z,
        k = j * w + i;
      const t = -pos.y / v,
        x = pos.x + t * u,
        z = pos.z + t * b;
      if (t > 0 && Math.abs(x) < L && Math.abs(z) < D) {
        const color =
          pixels[Math.floor((z + D) * S) * width + Math.floor((x + L) * S)] ||
          0xff407644;
        const shade = nfl
          ? 0.87 + (0.12 * (z + D)) / (2 * D)
          : 0.9 + 0.19 * Math.pow(Math.cos((x + z * 0.3) * 0.12), 12);
        out[k] =
          0xff000000 |
          (Math.min(255, (color & 255) * shade) | 0) |
          (Math.min(255, ((color >> 8) & 255) * shade) << 8) |
          (Math.min(255, ((color >> 16) & 255) * shade) << 16);
        continue;
      }
      const margin = nfl ? 7 : 5;
      if (t > 0 && Math.abs(x) < L + margin && Math.abs(z) < D + margin) {
        out[k] = nfl ? 0xff53604c : 0xff452811;
        continue;
      }
      for (let tier = 0; tier < 3; tier++) {
        const level = tier * 9,
          ext = margin + level * 1.25;
        const tx = ((u > 0 ? 1 : -1) * (L + ext) - pos.x) / u,
          tz = ((b > 0 ? 1 : -1) * (D + ext) - pos.z) / b,
          dist = Math.min(tx > 0 ? tx : Infinity, tz > 0 ? tz : Infinity);
        const y = pos.y + dist * v - level;
        if (!Number.isFinite(y) || y > 10 || y < -7) continue;
        const along = tx < tz ? pos.z + dist * b : pos.x + dist * u;
        const row = Math.floor(y * 2.6),
          seat = Math.floor(along * 2.1 + row * 0.5),
          noise =
            Math.abs(Math.sin(row * 123 + seat * 253.37 + tier * 75.8) * 356) %
            1;
        if (y < 0) out[k] = 0xff211913;
        else if (y < 1.45) {
          const stripe = Math.abs(along + 2 * tier) % 12;
          out[k] =
            y < 0.15 || y > 1.32
              ? 0xff141216
              : stripe < 0.18
                ? 0xffcce9f6
                : stripe < 5.8
                  ? 0xff933514
                  : 0xff302018;
        } else if (y > 9.4) out[k] = 0xff2a1c15;
        else if (Math.abs(along % 13) < 1.1) out[k] = 0xff635d58;
        else
          out[k] = [
            0xff30283d, 0xff263671, 0xff594125, 0xff978e81, 0xff23253b,
            0xff694828, 0xff23212a,
          ][Math.floor(noise * 7)];
        if (y > 1.45 && y < 9.4 && Math.abs(along % 13) >= 1.1) {
          const a = Math.abs(along * 2.1 + row * 0.5 - seat - 0.5),
            h = y * 2.6 - row;
          if (a > 0.38 || h > 0.9 || (h > 0.55 && a > 0.19))
            out[k] = 0xff211915;
          else if (h > 0.55) out[k] = noise > 0.65 ? 0xff738aaa : 0xff394f70;
          else if (h < 0.12) out[k] = 0xff1c1614;
        }
        if (y > 8.35)
          out[k] =
            y > 9.5
              ? 0xff130e0d
              : y > 9.34
                ? 0xfff4bb73
                : y > 9.2
                  ? 0xff48240c
                  : y > 8.68
                    ? 0xff231911
                    : 0xff100e09;
        if (y > 7.84 && y < 8.32 && Math.abs(along % 3) < 2.6)
          out[k] = noise > 0.5 ? 0xff775235 : 0xff352519;
        if (y > 0.92 && y < 1.04) out[k] = 0xfff0ab3e;
        break;
      }
    }
  ctx.putImageData(image, 0, 0);
  const line = (points: number[][], col: string, size: number) => {
    ctx.strokeStyle = col;
    ctx.lineWidth = size;
    ctx.beginPath();
    for (const [x, y, z] of points) ctx.lineTo(...project(x, y, z));
    ctx.stroke();
  };
  // Far sideline: bench, seated reserve units, ribbon boards and lighting banks.
  if (pos.y < 75) {
    for (let j = -48; j <= 48; j += 12) {
      const [x, y] = project(j, 1, -D - (nfl ? 7 : 5)),
        [x1] = project(j + 6, 1, -D - (nfl ? 7 : 5));
      const size = Math.abs(x1 - x) / 6;
      if (size > 1 && size < 55) {
        ctx.font = `italic 900 ${Math.max(5, size * 0.61)}px system-ui`;
        ctx.fillStyle = "#d5efff";
        ctx.textAlign = "center";
        ctx.fillText(
          j % 24 ? "MAX    /    SPORTS" : "◆   PRIME   ◆",
          x,
          y + 0.45 * size,
        );
      }
    }
    for (let j = -65; j <= 65; j += 13) {
      const [x, y] = project(j, nfl ? 27 : 20, -D - 22);
      if (x < 0 || y < 0 || x > w || y > h) continue;
      const glow = ctx.createRadialGradient(x, y, 2, x, y, w * 0.11);
      glow.addColorStop(0, "#eafaffca");
      glow.addColorStop(1, "#aacaff00");
      ctx.fillStyle = glow;
      ctx.fillRect(x - w * 0.11, y - w * 0.11, w * 0.22, w * 0.22);
      ctx.fillStyle = "#ffffff";
      for (let l = -4; l <= 4; l++) ctx.fillRect(x + l * 4, y, 3, 4);
    }
    for (const dir of [-1, 1])
      for (let j = 0; j < 13; j++) {
        const x = dir * (6 + j * (nfl ? 1.6 : 2.6)),
          z = -D - 2.3;
        const [u, v] = project(x, 0, z),
          [, top] = project(x, nfl ? 1.82 : 4.4, z);
        const h = v - top;
        if (h < 4 || h > 190) continue;
        ctx.fillStyle = "#0f2033";
        ctx.fillRect(u - h * 0.19, v - h * 0.59, h * 0.38, h * 0.59);
        ctx.fillStyle = dir > 0 ? "#d33238" : "#20599e";
        ctx.fillRect(u - h * 0.153, v - h * 0.78, h * 0.306, h * 0.44);
        ctx.fillStyle = j % 3 ? "#925c3c" : "#df9974";
        ctx.beginPath();
        ctx.arc(u, v - h * 0.88, h * 0.096, 0, 7);
        ctx.fill();
        ctx.fillStyle = "white";
        ctx.fillRect(u - h * 0.12, v - h * 0.056, h * 0.25, h * 0.056);
      }
  }
  for (const s of [-1, 1]) {
    if (nfl) {
      line(
        [
          [60 * s, 0, 0],
          [60 * s, 3.33, 0],
        ],
        "#ffbb20",
        4,
      );
      line(
        [
          [60 * s, 13, -3.08],
          [60 * s, 3.33, -3.08],
          [60 * s, 3.33, 3.08],
          [60 * s, 13, 3.08],
        ],
        "#ffe157",
        3,
      );
    } else {
      line(
        [
          [50 * s, 0, 0],
          [49 * s, 10, 0],
          [43 * s, 11, 0],
        ],
        "#112441",
        9,
      );
      line(
        [
          [43 * s, 9, -3],
          [43 * s, 13, -3],
          [43 * s, 13, 3],
          [43 * s, 9, 3],
          [43 * s, 9, -3],
        ],
        "#f9fbff",
        3,
      );
      line(
        [
          [43 * s, 10, -1],
          [43 * s, 11.5, -1],
          [43 * s, 11.5, 1],
          [43 * s, 10, 1],
        ],
        "#fff",
        2,
      );
      for (let i = 0; i < 12; i++) {
        const th = (i * Math.PI) / 6;
        line(
          [
            [41.75 * s + Math.cos(th) * 0.8, 10, Math.sin(th) * 0.8],
            [
              41.75 * s + Math.cos(th + 0.5) * 0.48,
              8.65,
              Math.sin(th + 0.5) * 0.48,
            ],
          ],
          "#fff9",
          1,
        );
      }
      line(
        Array.from({ length: 33 }, (_, i) => [
          41.75 * s + Math.cos((i * Math.PI) / 16) * 0.8,
          10,
          Math.sin((i * Math.PI) / 16) * 0.8,
        ]),
        "#ff5520",
        3,
      );
    }
  }
}
