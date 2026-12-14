import * as T from "three";
import { athlete, equipment, dribbleHeight } from "./rig";
import { raster } from "./raster";
import { surface, venue, type Project } from "./venue";
import type { Twin } from "../../../../../../services/sports-data/twins/model";

export const angles = [
  "Broadcast",
  "Overhead",
  "Sideline",
  "End zone / baseline",
  "Player",
  "Wide",
  "Replay",
];
export function engine(
  canvas: HTMLCanvasElement,
  t: Twin,
  path: { steps: { offense: number }[] } | null,
) {
  const ctx = canvas.getContext("2d")!;
  if (!ctx) throw Error("No display context");
  const nfl = t.identity.sport === "NFL",
    scale = nfl ? 1.12 : 3.28,
    w = canvas.width,
    h = canvas.height;
  const cam = new T.PerspectiveCamera(40, w / h, 0.1, 500),
    scene = new T.Scene(),
    group = new T.Group(),
    sun = new T.DirectionalLight("#fff2cb", 2.1);
  sun.position.set(-7, 15, 8);
  scene.add(group, new T.HemisphereLight(0xfffaff, 0x8fa7c2, 1.6), sun);
  const roster = t.states[0].formation.slots.map((x) =>
      athlete(group, nfl, x.number - 1, x.side),
    ),
    ball = equipment(group, nfl),
    paint = raster(scene, cam, w, h);
  const back = document.createElement("canvas");
  back.width = w;
  back.height = h;
  const map = surface(nfl),
    vector = new T.Vector3(),
    project: Project = (x, y, z) => {
      vector.set(x, y, z).project(cam);
      return [((1 + vector.x) * w) / 2, ((1 - vector.y) * h) / 2];
    };
  let last = "";
  const targets: { x: number; y: number }[] = [];
  function render(ms: number, angle: string, focus: number, tactics: boolean) {
    const i = Math.min(t.states.length - 1, Math.floor(ms / 4000)),
      a = t.states[i],
      b = t.states[i + 1] ?? a,
      f = (ms - a.offset) / 4000,
      k = f * f * (3 - 2 * f),
      mix = (x: number, y: number) => x + (y - x) * k;
    const close = angle === "Player" || angle === "Replay",
      slot = a.formation.slots[focus],
      offense = path?.steps[i]?.offense ?? 0;
    // Wide and overhead cameras retain their fixed background across periods.
    const index = offense * t.arena.slots,
      now = a.formation.slots.map((p, n) => {
        const q = b.formation.slots[n],
          x = mix(p.x, q.x),
          z = mix(p.z, q.z);
        return { x, z };
      });
    const center = a.formation.slots[0].x,
      selected = now[focus],
      key =
        angle +
        ":" +
        (angle === "Overhead" || angle === "Wide" ? "" : i) +
        (close ? ":" + focus + ":" + ms : "");
    if (last !== key) {
      cam.fov = 40;
      const cx = (center + b.formation.slots[0].x) / 2;
      if (angle === "Overhead") {
        cam.position.set(0, nfl ? 99 : 81, 0.001);
        cam.lookAt(0, 0, 0);
      } else if (angle === "End zone / baseline") {
        cam.position.set(nfl ? -66 : -55, nfl ? 17 : 24, 0);
        cam.lookAt(cx, 1, 0);
      } else if (close) {
        const dir = slot.side ? -1 : 1;
        const orbit = angle === "Replay" ? 0.85 * Math.sin(ms * 0.00065) : 0;
        cam.fov = angle === "Replay" ? 32 : 38;
        cam.position.set(
          selected.x + dir * scale * 3.2 * Math.cos(0.58 + orbit),
          scale * 1.35,
          selected.z + scale * 3.2 * Math.sin(0.58 + orbit),
        );
        cam.lookAt(selected.x, scale, selected.z);
      } else if (angle === "Wide") {
        cam.position.set(-14, nfl ? 38 : 55, nfl ? 67 : 68);
        cam.lookAt(0, 0, 0);
        cam.fov = 48;
      } else if (angle === "Sideline") {
        cam.position.set(cx - 4, nfl ? 3.8 : 8, nfl ? 27 : 32);
        cam.lookAt(cx, nfl ? 1 : 3, 0);
        cam.fov = 31;
      } else {
        cam.position.set(cx - (nfl ? 10 : 15), nfl ? 10 : 19, nfl ? 26 : 37);
        cam.lookAt(cx, nfl ? 1 : 3, 0);
        cam.fov = nfl ? 31 : 38;
      }
      cam.updateProjectionMatrix();
      cam.updateMatrixWorld();
      const ratio = close ? 1 / 3 : 1;
      if (back.width !== w * ratio) {
        back.width = w * ratio;
        back.height = h * ratio;
      }
      venue(
        back.getContext("2d")!,
        cam,
        (x, y, z) => {
          const [px, py] = project(x, y, z);
          return [px * ratio, py * ratio];
        },
        map,
        nfl,
      );
      last = key;
    }
    ctx.save();
    if (close) ctx.imageSmoothingQuality = "medium";
    ctx.drawImage(back, 0, 0, w, h);
    ctx.restore();
    const ellipse = (
      x: number,
      z: number,
      rx: number,
      rz: number,
      color: string,
    ) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      for (let j = 0; j <= 24; j++) {
        const phi = (j * Math.PI) / 12;
        ctx.lineTo(
          ...project(x + rx * Math.sin(phi), 0, z + rz * Math.cos(phi)),
        );
      }
      ctx.fill();
    };
    const next = (path?.steps[i + 1]?.offense ?? offense) * t.arena.slots;
    for (const [n, actor] of roster.entries()) {
      const { x, z } = now[n],
        p = a.formation.slots[n],
        q = b.formation.slots[n],
        dir = p.side ? -1 : 1;
      const v = vector.set(x, scale, z).project(cam);
      actor.root.visible =
        v.z < 1 &&
        v.z > 0 &&
        Math.abs(v.x) < 1.25 &&
        Math.abs(v.y) < 1.6 &&
        (!close ||
          n === focus ||
          cam.position.distanceTo(vector.set(x, scale, z)) > scale * 5.7);
      if (!actor.root.visible && n !== index && n !== next) {
        targets[n] = { x: Infinity, y: Infinity };
        continue;
      }
      actor.root.scale.setScalar(scale);
      const lift = Math.sin(
          Math.PI * Math.max(0, Math.min(1, (f - 0.52) / 0.38)),
        ),
        contact =
          nfl && p.number >= 2 && p.number <= 6 ? Math.sin(f * Math.PI) : 0;
      const jump = !nfl && n === index ? lift : 0;
      actor.root.position.set(
        x + dir * contact * scale * 0.62,
        jump * scale * 0.39,
        z,
      );
      actor.root.rotation.y =
        dir * 1.35 + Math.sin(n) * 0.23 + Math.sin(2 * Math.PI * f) * 0.32;
      actor.pose(
        ms / 1000,
        Math.sin(f * Math.PI),
        n === index,
        n === index ? lift : 0,
        contact,
      );
      // Keep transfer anchors animated even when a close camera culls their meshes.
      if (!actor.root.visible) {
        targets[n] = { x: Infinity, y: Infinity };
        continue;
      }
      const [u, vv] = project(actor.root.position.x, scale + actor.root.position.y, z);
      targets[n] = { x: u, y: vv };
      if (tactics) {
        if (p.side === 1) ellipse(x, z, scale * 1.8, scale * 1.05, "#fa53352c");
        ctx.beginPath();
        ctx.moveTo(...project(p.x, 0.04, p.z));
        ctx.lineTo(...project(x, 0.04, z));
        ctx.strokeStyle = "#ffffff88";
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.lineTo(...project(q.x, 0.04, q.z));
        ctx.setLineDash([9, 6]);
        ctx.strokeStyle = p.side ? "#ff9258" : "#50f5ff";
        ctx.stroke();
        ctx.setLineDash([]);
      }
      if (n === focus && tactics)
        ellipse(x, z, scale * 0.63, scale * 0.52, "#ffdb415c");
      if (!nfl && angle !== "Overhead")
        ellipse(
          x,
          z + scale * 0.37,
          scale * 0.25,
          scale * 0.65,
          p.side ? "#e6836938" : "#386cb74a",
        );
      for (let j = 0; j < 10; j++)
        ellipse(
          x + j * scale * 0.085,
          z - j * scale * 0.055,
          scale * (j === 0 ? 0.45 : 0.31),
          scale * 0.225,
          "#08142822",
        );
    }
    // A retained possession never launches an artificial pass to the same hand.
    const transfer = next === index ? 0 : Math.max(0, (f - 0.72) / 0.28);
    const origin = roster[index].hand.getWorldPosition(new T.Vector3()),
      target = roster[next].hand.getWorldPosition(new T.Vector3());
    if (!nfl) {
      const bounce = (point: T.Vector3, weight: number) => {
        point.y = dribbleHeight(ms, point.y, ball.scale.y, weight);
      };
      bounce(origin, 1 - T.MathUtils.smoothstep(f, 0.42, 0.56));
      bounce(target, T.MathUtils.smoothstep(f, 0.9, 1));
    }
    ball.position.copy(origin).lerp(target, transfer);
    ball.position.y +=
      scale * ((nfl ? 0.06 : 0) + 4 * transfer * (1 - transfer) * (nfl ? 1.5 : 1.15));
    ball.rotation.z = ms * 0.004;
    const layer = paint.render();
    if (angle !== "Overhead") {
      // Directional ground silhouette with contact darkening near planted feet.
      ctx.save();
      ctx.globalAlpha = 0.18;
      ctx.lineCap = "round";
      ctx.strokeStyle = "#081526";
      for (const actor of roster) {
        if (!actor.root.visible) continue;
        const p = actor.root.position;
        const base = project(p.x, 0, p.z),
          end = project(p.x + scale * 0.93, 0, p.z - scale * 0.55);
        ctx.lineWidth = Math.min(
          48,
          Math.max(1, Math.abs(base[1] - project(p.x, scale, p.z)[1]) * 0.32),
        );
        ctx.beginPath();
        ctx.moveTo(...base);
        ctx.lineTo(...end);
        ctx.stroke();
      }
      ctx.restore();
    }
    // Floor reflections are screen-space approximations, clipped to each foot plane.
    if (!nfl && angle !== "Overhead") {
      ctx.save();
      ctx.globalAlpha = 0.115;
      for (const actor of roster) {
        if (!actor.root.visible) continue;
        const { x, z } = actor.root.position,
          [u, v] = project(x, 0, z),
          height = Math.abs(v - project(x, scale * 2, z)[1]);
        if (height < 4 || height > h * 2) continue;
        ctx.save();
        ctx.translate(u, v);
        ctx.scale(1, -0.54);
        ctx.drawImage(
          layer,
          u - height * 0.21,
          v - height,
          height * 0.42,
          height,
          -height * 0.21,
          -height,
          height * 0.42,
          height,
        );
        ctx.restore();
      }
      ctx.restore();
    }
    ctx.drawImage(layer, 0, 0);
    const lens = ctx.createRadialGradient(
      w * 0.51,
      h * 0.47,
      h * 0.26,
      w * 0.5,
      h * 0.5,
      w * 0.61,
    );
    lens.addColorStop(0, "#fff8cf03");
    lens.addColorStop(1, "#01112769");
    ctx.fillStyle = lens;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "#061323e8";
    ctx.fillRect(23, h - 45, 380, 30);
    ctx.fillStyle = "white";
    ctx.font = "bold 15px system-ui";
    ctx.fillText(
      `MAX  /  ${t.identity.sport}    SYNTHETIC    •    ${angle}    ${(ms / 1000).toFixed(1)}s`,
      35,
      h - 24,
    );
  }
  return {
    render,
    mode: paint.mode,
    pick(x: number, y: number) {
      let closest = -1,
        d = 65;
      targets.forEach((p, i) => {
        const dist = Math.hypot(p.x - x, p.y - y);
        if (dist < d) {
          closest = i;
          d = dist;
        }
      });
      return closest;
    },
    dispose: paint.dispose,
  };
}
