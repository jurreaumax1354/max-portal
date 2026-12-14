// Run against a signed-in local synthetic session in shared Preview.
import { execFileSync } from "node:child_process";
import assert from "node:assert/strict";
const run = (...args) =>
  execFileSync("coderabbit-agent-browser", args, { encoding: "utf8" }).trim();
const ev = (js) => JSON.parse(run("eval", js)),
  click = (name) =>
    run("find", "role", "button", "click", "--name", name, "--exact");
const select = (label, value) =>
  run("select", `[aria-label="${label}"]`, value);
for (const [i, sport] of ["nfl", "nba"].entries()) {
  run("open", "http://localhost:4181/");
  run("wait", "canvas");
  click("Intelligence");
  if (i) select("League", "1");
  run("wait", "video");
  run("wait", "500");
  assert(
    ev(
      `(async()=>{const v=document.querySelector('video'),u=new URL(v.currentSrc);if(!u.pathname.endsWith('/reel')||!u.searchParams.has('edition')||v.readyState<2)return false;const r=await fetch(u,{headers:{range:'bytes=12-99'}});u.searchParams.set('snapshot','stale');return r.status===206&&(await r.arrayBuffer()).byteLength===88&&(await fetch(u)).status===409})()`,
    ),
  );
  click("Watch full simulation");
  run("wait", "500");
  assert(ev("document.querySelector('video').readyState>=2"));
  click("Watch film study");
  select("Research focus", "1");
  const name = `${sport} ${Date.now()}`;
  run("fill", '[aria-label="Name investigation"]', name);
  click("Save view");
  run("wait", "400");
  select("Research focus", "0");
  const option = ev(
    `Array.from(document.querySelector('[aria-label="Saved investigations"]').options).find(o=>o.text===${JSON.stringify(name)}).value`,
  );
  select("Saved investigations", option);
  assert.equal(
    ev(`document.querySelector('[aria-label="Research focus"]').value`),
    "1",
  );
  click("What changed?");
  run("wait", "400");
  assert(
    ev(
      'document.querySelector(".thread").innerText.includes("changed periods")',
    ),
  );
  run("click", ".lab21 > summary");
  click("Period 3");
  select("Evidence window", "1");
  assert(
    ev(
      `document.querySelector('.lab21').innerText.includes('INSUFFICIENT_SUPPORT')`,
    ),
  );
  if (process.env.CAPTURE)
    run("screenshot", `${process.env.CAPTURE}/${sport}-lab.png`, "--full");
  run("set", "viewport", "390", "844");
  assert(ev("document.documentElement.scrollWidth<=390"));
  run("set", "viewport", "1360", "1040");
  click("Open Digital Twin ↗");
  run("wait", ".arena canvas");
  click("Run trailing-side response");
  click("Play");
  run("wait", "900");
  click("Pause");
  assert(
    ev(
      `document.querySelector('[aria-label="Broadcast timeline"]').valueAsNumber>300`,
    ),
  );
  if (process.env.CAPTURE)
    run("screenshot", `${process.env.CAPTURE}/${sport}-reply.png`);
  click("Restore paired periods");
  click("Intelligence");
  assert(ev('document.querySelector(".lab21").open'));
  console.log(sport, "passed");
}
