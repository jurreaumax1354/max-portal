import { execFileSync } from "node:child_process";
import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
const run = (...args) =>
    execFileSync("coderabbit-agent-browser", args, { encoding: "utf8" }).trim(),
  ev = (js) => JSON.parse(run("eval", js)),
  click = (name) =>
    run("find", "role", "button", "click", "--name", name, "--exact"),
  wait = (n) => run("wait", String(n)),
  out = process.env.ROOM_EVIDENCE,
  snap = (name) =>
    out && run("screenshot", out + "/" + name + ".png", "--full");
const stats = [];
for (const [i, sport] of ["nfl", "nba"].entries()) {
  run("set", "viewport", "1360", "1040");
  run("open", "http://localhost:4181/");
  wait("canvas");
  click("Intelligence");
  if (i) run("select", "[aria-label=League]", "1");
  wait("video");
  wait(600);
  assert(
    ev(
      `document.body.innerText.includes('${sport.toUpperCase()}')&&document.querySelector('video').readyState>=2`,
    ),
  );
  assert(
    ev(
      `(async()=>{let v=document.querySelector('video');v.muted=true;await v.play();return !v.paused})()`,
    ),
  );
  wait(850);
  assert(
    ev(
      `(()=>{let v=document.querySelector('video');v.pause();return v.currentTime>.4})()`,
    ),
  );
  run("click", ".rank:nth-of-type(2)");
  click("Compare players");
  wait(350);
  assert(
    ev(`document.querySelector('.thread').innerText.includes('Unit-linked')`),
  );
  run(
    "fill",
    '[aria-label="Research question"]',
    "Explain SICM for this player’s team",
  );
  click("Send question");
  wait(400);
  assert(ev(`document.querySelector('.thread').innerText.includes('CI ')`));
  ev("scrollTo(0,0);true");
  snap(sport + "-intel");
  click("Open Digital Twin ↗");
  wait(".arena canvas");
  click("Intelligence");
  assert(
    ev(
      `document.querySelectorAll('.rank')[1].getAttribute('aria-pressed')==='true'`,
    ),
  );
  run("set", "viewport", "390", "844");
  wait(300);
  assert(ev("document.documentElement.scrollWidth<=390"));
  snap(sport + "-phone");
  run("set", "viewport", "1360", "1040");
  click("Open Digital Twin ↗");
  wait(".arena canvas");
  run("select", "[aria-label=Speed]", "0.5");
  wait(200);
  const device = ev(
    `(async()=>{let p=CanvasRenderingContext2D.prototype,f=p.fillText;window.times=[];p.fillText=function(...args){const r=f.apply(this,args);if(this.canvas.matches('.arena canvas'))times.push(performance.now());return r};return {backend:document.querySelector('.arena canvas').dataset.mode,webgl2:!!document.createElement('canvas').getContext('webgl2'),adapter:!!(await navigator.gpu?.requestAdapter()),ua:navigator.userAgent}})()`,
  );
  click("Play");
  wait(22000);
  const times = ev("times");
  const delta = times
      .slice(1)
      .map((t, i) => t - times[i])
      .sort((a, b) => a - b),
    elapsed = (times.at(-1) - times[0]) / 1000;
  assert(elapsed > 20 && times.length > 100);
  const metrics = {
    sport,
    device,
    elapsed,
    frames: times.length,
    fps: delta.length / elapsed,
    median: delta[Math.floor(delta.length / 2)],
    p95: delta[Math.floor(delta.length * 0.95)],
    max: delta.at(-1),
    missed60: delta.reduce(
      (n, d) => n + Math.max(0, Math.round(d * 0.06) - 1),
      0,
    ),
  };
  console.log(metrics);
  stats.push({ ...metrics, times });
  if (out) writeFileSync(out + "/sustained.json", JSON.stringify(stats));
}
