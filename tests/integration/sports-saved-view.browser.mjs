// Uses the authenticated shared Preview of the isolated synthetic harness.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";

const run = (...args) =>
  execFileSync("coderabbit-agent-browser", args, { encoding: "utf8" }).trim();
const evaluate = (source) => JSON.parse(run("eval", source));
const click = (name) =>
  run("find", "role", "button", "click", "--name", name, "--exact");
const select = (label, value) =>
  run("select", `[aria-label="${label}"]`, value);
const mode = process.argv[2];
const file = process.argv[3];
assert.ok(["save", "reopen"].includes(mode) && file);
const names = mode === "save" ? {} : JSON.parse(readFileSync(file, "utf8"));
for (const [index, sport] of ["nfl", "nba"].entries()) {
  run("open", "http://localhost:4181/");
  run("wait", "canvas");
  click("Intelligence");
  if (index) select("League", "1");
  run("wait", ".lab21");
  run("click", ".lab21 > summary");
  if (mode === "save") {
    select("Research focus", "1");
    click("Period 3");
    select("Evidence window", "1");
    names[sport] = `WP022 ${sport} ${Date.now()}`;
    run("fill", '[aria-label="Name investigation"]', names[sport]);
    click("Save view");
    run(
      "wait",
      "--fn",
      `document.querySelector('[role=status]')?.innerText.includes(${JSON.stringify("Saved · " + names[sport])})`,
    );
  } else {
    const option = evaluate(
      `Array.from(document.querySelector('[aria-label="Saved investigations"]').options).find(o=>o.text===${JSON.stringify(names[sport])})?.value`,
    );
    assert.notEqual(option, undefined, "saved view should survive restart");
    select("Saved investigations", option);
    assert.equal(
      evaluate(`document.querySelector('[aria-label="Research focus"]').value`),
      "1",
    );
    assert.equal(
      evaluate(
        `document.querySelector('[aria-label="Evidence window"]').value`,
      ),
      "1",
    );
    assert.equal(
      evaluate(
        `Array.from(document.querySelectorAll('.lab21 button')).find(b=>b.textContent==='Period 3')?.getAttribute('aria-pressed')`,
      ),
      "true",
    );
    assert.ok(
      evaluate(
        `document.querySelector('.lab21').innerText.includes('INSUFFICIENT_SUPPORT')`,
      ),
    );
    click("Open Digital Twin ↗");
    run("wait", ".arena canvas");
    click("Run trailing-side response");
    click("Play");
    run("wait", "650");
    click("Pause");
    click("Intelligence");
    assert.equal(
      evaluate(
        `document.querySelector('[aria-label="Evidence window"]').value`,
      ),
      "1",
    );
    run("set", "viewport", "390", "844");
    assert.ok(evaluate("document.documentElement.scrollWidth<=390"));
    run("set", "viewport", "1360", "1040");
  }
  console.log(`${sport}: ${mode} passed`);
}
if (mode === "save") writeFileSync(file, JSON.stringify(names));
