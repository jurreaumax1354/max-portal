"""Run with coderabbit-agent-browser attached to the registered restricted Preview.

Start with a fresh disposable store, use this script in a signed-out browser,
and accept the task-local certificate interstitial for 127.0.0.1 if prompted.
"""
import hashlib
import json
import re
import subprocess
import sys
import tempfile
import time
from pathlib import Path

ORIGIN = "https://127.0.0.1:4174"
steps = []


def browser(*args):
    return subprocess.check_output(["coderabbit-agent-browser", *args], text=True).strip()


def find(label, kind=None):
    for _ in range(30):
        for line in browser("snapshot", "-i").splitlines():
            match = re.search(r'\[ref=(e\d+)\]', line)
            if match and label in line and (not kind or f'- {kind} "' in line):
                return "@" + match[1]
        time.sleep(0.25)
    raise AssertionError(label)


def visible(label):
    browser("wait", "--text", label)


def click(label, kind=None):
    browser("click", find(label, kind))


def step(name, evidence):
    steps.append(dict(name=name, result="PASS", evidence=evidence))
    print(name, flush=True)


def evaluate(expression):
    return json.loads(browser("eval", "(async()=>(" + expression + "))()"))


def sign_in(name):
    click("Continue to secure sign-in", "button")
    click('"' + name + '"', "button")


browser("open", ORIGIN + "/games")
browser("fill", find("Search products", "searchbox"), "Preview Test Kit")
click('"Search"', "button")
click("Preview Test Kit", "link")
visible("Preview Test Kit")
step("Discover test offer", "Category search and product detail; no commercial inventory")
click('"Sign in"', "link")
sign_in("Unassigned Test Customer")
find("Continue to secure sign-in", "button")
assert evaluate("(await fetch('/api/account')).status") == 401
step("Unassigned identity rejected", "Real OIDC callback left no customer session")
sign_in("Test Customer A")
browser("open", ORIGIN + "/product/preview-test-kit")
click("Add to cart", "button")
click('"Cart', "link")
click("Review offer", "button")
assert "Total:" in browser("snapshot")
assert "0.00 USD" in browser("snapshot")
click("Accept offer", "button")
step("Assigned customer reviews cart and accepts", "Application displayed server review at USD 0.00")
browser("open", ORIGIN + "/account")
visible("Hello, Test Customer A")
visible("Your orders")
assert evaluate("(await (await fetch('/api/orders')).json()).length") == 1
step("Order recorded", "Account shows customer A; customer order API returns one order")
browser("open", ORIGIN + "/library")
find("Preview Test Kit", "link")
with tempfile.TemporaryDirectory(prefix="marketplace-browser-") as tmp:
    target = Path(tmp) / "artifact"
    browser("download", find('"Download"', "button"), str(target))
    raw = target.read_bytes()
    expected = "MAX Marketplace restricted preview — noncommercial test artifact.\n".encode()
    assert raw == expected
    step("Private attachment downloaded", {"bytes": len(raw), "sha256": hashlib.sha256(raw).hexdigest()})

# Keep a grant only in browser memory for the negative checks. Never log it.
assert evaluate("""(async()=>{const r=await fetch('/api/downloads',{method:'POST',
headers:{'Content-Type':'application/json'},body:JSON.stringify({releaseId:'preview-test-kit'})});
if(r.ok) sessionStorage.setItem('wp002-grant',(await r.json()).url);return r.status})()""") == 200
browser("open", ORIGIN + "/account")
click("Sign out", "button")
find("Continue to secure sign-in", "button")
assert evaluate("(await fetch(sessionStorage.getItem('wp002-grant'))).status") == 401
sign_in("Test Customer B")
visible("Hello, Test Customer B")
assert evaluate("(await fetch(sessionStorage.getItem('wp002-grant'))).status") == 403
assert evaluate("(await (await fetch('/api/library')).json()).length") == 0
evaluate("(sessionStorage.removeItem('wp002-grant'), true)")
step("Logout and cross-customer denial", "Prior grant returns 401 after logout, 403 for customer B; B library empty")
click("Sign out", "button")
find("Continue to secure sign-in", "button")
browser("open", ORIGIN + "/games")
if len(sys.argv) > 1:
    Path(sys.argv[1]).write_text(json.dumps({"environment": "restricted local", "steps": steps}, indent=2) + "\n")
