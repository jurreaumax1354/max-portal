// Requires the registered local Preview and an authenticated synthetic session.
import { execFileSync } from "node:child_process";
import assert from "node:assert/strict";
import { join } from "node:path";
const run = (...args) =>
  execFileSync("coderabbit-agent-browser", args, { encoding: "utf8" }).trim();
const evaluate = (js) => run("eval", js);
const check = (js) => assert.equal(evaluate(js), "true", js);
const click = (name) =>
  run("find", "role", "button", "click", "--name", name, "--exact");
const change = (name, value) => run("select", `[aria-label="${name}"]`, value);
import { writeFileSync } from "node:fs";
const out = process.env.BROADCAST_EVIDENCE;
const shot = (name) => {
  if (out) run("screenshot", join(out, `wp019-${name}.png`));
};
const ready = () => run("wait", ".arena canvas");
const wait = (n) => run("wait", String(n));
function record() {
  if (out)
    check(
      `(()=>{const chunks=[],stream=document.querySelector('.arena canvas').captureStream(24);window.movie='';const r=window.rec=new MediaRecorder(stream,{mimeType:'video/webm;codecs=vp8',videoBitsPerSecond:1600000});r.ondataavailable=e=>chunks.push(e.data);r.onstop=()=>{stream.getTracks().forEach(t=>t.stop());const f=new FileReader();f.onload=()=>window.movie=f.result.split(',')[1];f.readAsDataURL(new Blob(chunks))};r.start();return true})()`,
    );
}
function save(name) {
  if (!out) return;
  evaluate("window.rec.stop();true");
  run("wait", "--fn", "window.movie.length>1000");
  const len = Number(evaluate("window.movie.length"));
  let data = "";
  for (let i = 0; i < len; i += 64000)
    data += JSON.parse(evaluate(`window.movie.slice(${i},${i + 64000})`));
  assert.equal(data.length, len);
  writeFileSync(join(out, `wp019-${name}.webm`), Buffer.from(data, "base64"));
}
for (const [index, league] of ["nfl", "nba"].entries()) {
  run("set", "viewport", "1360", "1040");
  run("open", "http://localhost:4181/");
  run("wait", "canvas");
  click("Broadcast");
  if (index) change("League", "1");
  ready();
  wait(350);
  check(
    `document.querySelector('.bug19').innerText.includes('${league.toUpperCase()}')`,
  );
  shot(league);
  change("Speed", "0.5");
  record();
  click("Play");
  wait(1500);
  console.log(
    league,
    evaluate('document.querySelectorAll(".cast19 .tvbar span")[1].innerText'),
  );
  click("Tactics");
  wait(650);
  shot(league + "-routes");
  change("Perspective", "Sideline");
  wait(1100);
  change("Inspect athlete", "2");
  change("Perspective", "Player");
  wait(900);
  shot(league + "-player");
  check(`document.body.innerText.includes('Home slot 3')`);
  change("Perspective", "End zone / baseline");
  wait(950);
  change("Perspective", "Overhead");
  wait(1100);
  click("Pause");
  save(league);
  check('Number(document.querySelector("[type=range]").value)>0');
  run("focus", "[type=range]");
  run("press", "End");
  check(
    'document.querySelector("[type=range]").value===document.querySelector("[type=range]").max',
  );
  change("Broadcast source", "history");
  ready();
  wait(250);
  check('document.body.innerText.includes("RECONSTRUCTED")');
  shot(league + "-history");
  change("Broadcast source", "73");
  ready();
  wait(300);
  evaluate(
    'document.querySelector(".arena canvas").dispatchEvent(new Event("contextlost",{cancelable:true}));true',
  );
  run("wait", "[role=alert]");
  click("Recover");
  wait(250);
  check(
    '!document.querySelector("[role=alert]")&&document.querySelector(".arena canvas").toDataURL().length>30000',
  );
  click("Investigate");
  run("wait", ".cast19 article");
  const name = "Review " + Date.now();
  run("fill", '[aria-label="Investigation name"]', name);
  click("Save scenario");
  wait(300);
  click("Open " + name + " · 73");
  check('document.body.innerText.includes("ABSTAIN")');
  shot(league + "-research");
  click("Return to monitor");
  ready();
  run("set", "viewport", "390", "844");
  wait(200);
  check("document.documentElement.scrollWidth<=390");
  shot(league + "-mobile");
  click("Investigate");
  check("document.documentElement.scrollWidth<=390");
  console.log(league, "passed");
}
run("set", "viewport", "1360", "1040");
click("Return to monitor");
