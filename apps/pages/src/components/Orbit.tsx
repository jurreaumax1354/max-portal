import { useEffect, useRef } from "react";

// Static generative artwork; no animation loop or remote assets.
export function Orbit() {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const ctx = canvas.current?.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(2, 0, 0, 2, 520, 260);
    ctx.clearRect(-260, -130, 440, 260);
    const tau = Math.PI * 2;
    const dot = (x: number, y: number, r: number, color: string) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, tau);
      ctx.fill();
    };
    const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, 160);
    glow.addColorStop(0, "#3730c55a");
    glow.addColorStop(0.52, "#6265ff45");
    glow.addColorStop(1, "#11286700");
    ctx.fillStyle = glow;
    ctx.fillRect(-160, -160, 320, 320);
    ctx.globalCompositeOperation = "lighter";
    for (let i = 1; i < 440; i++)
      dot(
        210 * Math.cos(i * 32) * Math.sin(i * 7),
        130 * Math.sin(i * 43),
        i % 21 ? 0.5 : 1,
        "#839aff69",
      );
    for (const angle of [-0.38, 0.51, -1.02]) {
      ctx.beginPath();
      ctx.ellipse(0, 0, 144, 59, angle, 0, tau);
      ctx.strokeStyle = "#908dff52";
      ctx.lineWidth = 0.65;
      ctx.stroke();
      const x = 144 * Math.cos(angle),
        y = 144 * Math.sin(angle);
      for (const sign of [-1, 1]) {
        dot(sign * x, sign * y, 6, "#5666ff55");
        dot(sign * x, sign * y, 2.25, "#bddbff");
      }
    }
    for (let i = 0; i < 104; i++) {
      const phase = (tau * i) / 104;
      ctx.beginPath();
      for (let j = 0; j <= 200; j++) {
        const t = (tau * j) / 200;
        const r =
          69 + 12 * Math.sin(3 * t + phase) + 6 * Math.cos(2 * t - 2 * phase);
        const x = r * Math.cos(t) + 10 * Math.cos(phase);
        const y = r * Math.sin(t) + 12 * Math.sin(phase);
        ctx.lineTo(x, y);
      }
      ctx.strokeStyle = i < 50 ? "#2188ff25" : "#9842fb29";
      ctx.stroke();
    }
  }, []);
  return (
    <canvas
      className="os-orbit"
      aria-hidden="true"
      width="880"
      height="520"
      ref={canvas}
    />
  );
}
