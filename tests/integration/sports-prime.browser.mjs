// Requires a signed-in local synthetic preview. Collect frames at composite completion,
// independently of React's animation callback counter.
import { execFileSync } from "node:child_process";
import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
const out = process.env.PRIME_EVIDENCE;
const br = (...args) =>
  execFileSync("coderabbit-agent-browser", args, { encoding: "utf8" }).trim();
const ev = (js) => JSON.parse(br("eval", js)),
  click = (name) =>
    br("find", "role", "button", "click", "--name", name, "--exact"),
  change = (name, value) => br("select", `[aria-label="${name}"]`, value),
  ready = () => br("wait", ".arena canvas"),
  snap = (id) => out && br("screenshot", join(out, `wp020-${id}.png`));
const samples = [];
for (const [i, sport] of ["nfl", "nba"].entries()) {
  br("set", "viewport", "1360", "1040");
  br("open", "http://localhost:4181/");
  br("wait", "canvas");
  click("Broadcast");
  if (i) change("League", "1");
  ready();
  click("Investigate");
  br("wait", ".cast19 article");
  br("fill", '[aria-label="Find game"]', "desk9");
  br("click", ".cast19 article details:first-of-type summary");
  br("wait", "150");
  const player = ev(
    `document.querySelector('[aria-label="Roster profile"]').options[1].value`,
  );
  change("Roster profile", player);
  click("Launch matchup Twin · " + sport + "_desk22");
  ready();
  click("Investigate");
  assert.equal(
    ev(`document.querySelector('[aria-label="Roster profile"]').value`),
    player,
  );
  assert(
    ev(
      `document.querySelector('[aria-label="Find game"]').value==='desk9'&&document.querySelector('.cast19 article details').open`,
    ),
  );
  snap(sport + "-return");
  click("Return to monitor");
  ready();
  change("Speed", "0.5");
  const device = ev(
    `(async()=>({gpuAdapter:!!(await navigator.gpu?.requestAdapter()),webgl2:!!document.createElement('canvas').getContext('webgl2'),threads:navigator.hardwareConcurrency,agent:navigator.userAgent,backend:document.querySelector('.arena canvas').dataset.mode}))()`,
  );
  ev(
    `(()=>{const native=CanvasRenderingContext2D.prototype.fillText;window.samples=[];CanvasRenderingContext2D.prototype.fillText=function(...args){const r=native.apply(this,args);if(this.canvas.matches('.arena canvas'))window.samples.push(performance.now());return r};return true})()`,
  );
  for (const camera of ["Broadcast", "Wide", "Replay", "Player"]) {
    change("Perspective", camera);
    br("wait", "300");
    click("Play");
    br("wait", "200");
    ev("window.samples=[];true");
    br("wait", "1700");
    click("Pause");
    const times = ev("window.samples");
    assert(times.length > 4);
    const intervals = times
      .slice(1)
      .map((t, j) => t - times[j])
      .sort((a, b) => a - b);
    const summary = {
      sport,
      camera,
      frames: times.length,
      medianMs: intervals[Math.floor(intervals.length * 0.5)],
      p95Ms: intervals[Math.floor(intervals.length * 0.95)],
      missed60Hz: intervals.reduce(
        (n, v) => n + Math.max(0, Math.round((v * 60) / 1000) - 1),
        0,
      ),
      fps: (1000 * intervals.length) / (times.at(-1) - times[0]),
    };
    console.log(summary);
    samples.push({ ...summary, device, times });
    if (camera !== "Broadcast") snap(sport + "-" + camera.toLowerCase() + "20");
  }
  br("set", "viewport", "390", "844");
  change("Broadcast source", "history");
  ready();
  change("Speed", "2");
  click("Play");
  br("wait", "2150");
  click("Pause");
  br("click", ".cast19 summary");
  assert(
    ev(
      `document.documentElement.scrollWidth<=390&&document.body.innerText.includes('RECONSTRUCTED')&&+document.querySelector('[type=range]').value>4000`,
    ),
  );
  snap(sport + "-mobile-replay");
}
if (out)
  writeFileSync(
    join(out, "wp020-performance.json"),
    JSON.stringify(samples, null, 2),
  );
br("set", "viewport", "1360", "1040");
