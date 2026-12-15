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
const shot = (name) => {
  if (process.env.TWIN_SCREENSHOTS)
    run("screenshot", join(process.env.TWIN_SCREENSHOTS, `wp018-${name}.png`));
};
const wait = () => run("wait", "canvas");
run("set", "viewport", "1360", "960");
run("open", "http://localhost:4181/");
wait();
check('document.querySelector("canvas").toDataURL().length>30000');
shot("nfl");
const remember = () =>
  evaluate('window.before=document.querySelector("canvas").toDataURL();true');
const changed = () =>
  check('window.before!==document.querySelector("canvas").toDataURL()');
for (let i = 0; i < 3; i++) {
  remember();
  click("Play");
  run("wait", "380");
  click("Pause");
  changed();
}
check('Number(document.querySelector("[type=range]").value)>0');
remember();
change("Camera", "Overhead");
changed();
change("Inspect formation slot", "5");
shot("overhead");
remember();
change("Camera", "End line");
changed();
change("Block scenario", "73");
wait();
change("League", "1");
wait();
check('document.body.innerText.includes("NBA / Matchup")');
run("focus", "input[type=range]");
run("press", "End");
check('document.body.innerText.includes("STATE 4 / 4")');
shot("nba");
change(
  "Twin",
  JSON.parse(
    evaluate('document.querySelector("[aria-label=Twin]").options[2].value'),
  ),
);
wait();
run("click", "summary");
check(
  'document.body.innerText.includes("RECONSTRUCTED_SYNTHETIC_EVENTS") && document.body.innerText.includes("Packet:")',
);
shot("history");
click("Season explorer");
run("wait", "article");
click("Save window");
change(
  "Exclude rival",
  JSON.parse(
    evaluate(
      `document.querySelector('[aria-label="Exclude rival"]').options[1].value`,
    ),
  ),
);
run("wait", "article");
click("Compare #1");
run("wait", "400");
check('document.body.innerText.includes("Saved → current support")');
shot("season");
click("Launch monitor");
wait();
click("Research Desk");
run("wait", "500");
check(
  'document.body.innerText.includes("NFL") && document.body.innerText.includes("NBA")',
);
click("Digital twins");
wait();
run("set", "viewport", "390", "844");
check("document.documentElement.scrollWidth<=390");
shot("mobile");
run("set", "viewport", "1360", "960");
try {
  evaluate("HTMLCanvasElement.prototype.getContext=()=>null;true");
  change("League", "0");
  run("wait", "[role=alert]");
  check('document.body.innerText.includes("Rendering unavailable")');
} finally {
  run("reload");
  wait();
}
console.log("Authenticated monitor journey passed");
