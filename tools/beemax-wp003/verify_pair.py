"""Offline WP004 verifier. Supply the independently retained pre-restart directory first."""
import copy
import hashlib
import json
import re
import sys
from datetime import datetime
from pathlib import Path

from replay import verify


def require(condition, reason):
    if not condition:
        raise ValueError(reason)


def time(value):
    return datetime.fromisoformat(value).timestamp()


def step(packet, scope):
    h, a, r = packet["host"], packet["assignment"], packet["receipt"]
    checked = time(h["checked"])
    require(h["host"] == "local-project-icv" and h["scope"] == scope, "host or scope")
    require(time(packet["approval"]["at"]) <= checked < time(h["lease"])
            and checked * 1000 < h["expiry"] and checked <= time(packet["stored"]["at"]), "lease")
    require(a["icvId"] == scope + "-icv" and r["response"]["summary"] ==
            a["icvId"] + " generated a draft for review.", "identity")


def area(packet):
    p, g, parent, handoff = (packet[k] for k in ("proposal", "approval", "parent", "transfer"))
    m = re.fullmatch(r"(?:what(?: is|'s)|write a report on) the area of a ([0-9]{1,3}) by ([0-9]{1,3}) met(?:re|er) rectangle[?.]?",
                     p["request"], re.I)
    require(m and p["operands"] == list(map(int, m.groups())) and
            all(type(n) is int and n > 0 for n in p["operands"]), "dimensions")
    x, y = p["operands"]
    total = sum(1 for _ in range(x) for _ in range(y))
    require(g["actor"] == p["owner"] and g["requestKey"] == "wp003-start-" + p["id"]
            and g["id"] and g["projectId"] and p["id"] and p["owner"], "start")
    require("parent" not in parent and "transfer" not in parent and handoff["decision"] == "approved"
            and handoff["resultId"] == parent["result"]["id"] and handoff["actor"] == p["owner"]
            and handoff["requestKey"] == "handoff-" + p["id"] and handoff["id"] and handoff["eventId"]
            and time(parent["stored"]["at"]) <= time(handoff["at"]) <= time(packet["host"]["checked"]), "transfer")
    inputs = []
    seen = set()
    for e, scope, verb, text in [(parent, "analysis", "Calculate", str(total)),
                                 (packet, "review", "Check", f"Checked {total} square metres")]:
        step(e, scope)
        require(e["proposal"] == p and e["approval"] == g and e["version"] == "wp004.area.v1", "binding")
        a, r, d, s = (e[k] for k in ("assignment", "receipt", "result", "stored"))
        for identity in (a["id"], a["workflowId"], a["stepId"], d["id"], s["eventId"]):
            require(identity and identity not in seen, "duplicate or missing identity")
            seen.add(identity)
        require(g["projectId"] == a["projectId"] == s["projectId"] and a["attempts"] == 1
                and a["state"] == r["status"] == "completed", "attempt")
        require(d["stepId"] == s["stepId"] == a["stepId"] and d["id"] == s["resultId"], "storage")
        ids = dict(projectId=a["projectId"], stepId=a["stepId"], workflowId=a["workflowId"],
                   assignmentId=a["id"], icvId=a["icvId"])
        body = dict(**ids, capability=scope, task=f"{verb} rectangle area: {x} by {y}", reviewedInputs=inputs)
        model = "wp004-rectangle-v1"
        raw = json.dumps(dict(body=body, providerId="workers-ai", model=model), separators=(",", ":"))
        require(hashlib.sha256(raw.encode()).hexdigest() == r["requestHash"], "dispatch hash")
        require(all(r["response"][k] == v for k, v in ids.items()), "response binding")
        require(d["payload"] == r["response"]["payload"] == dict(text=text, provider="workers-ai",
                model=model, completedBy=a["icvId"], requiresReview=True), "calculation")
        inputs = [dict(stepKey="area", summary=r["response"]["summary"], payload=d["payload"])]
    return total


def check(task, packet, thread, original):
    if task == "area":
        total = area(packet)
    else:
        step(packet, "analysis")
        total = verify(packet)
    p = packet["proposal"]
    user, preview, reply = thread["messages"]
    require(thread["id"] == p["conversationId"] and all(m["conversationId"] == thread["id"]
            for m in thread["messages"]), "conversation")
    require(user["role"] == "user" and user["content"] == p["request"] and user["id"] == p["id"]
            and preview["id"] == "reply-" + p["id"] and preview["role"] == reply["role"] == "assistant"
            and time(preview["createdAt"]) <= time(packet["approval"]["at"]), "proposal")
    require(reply["metadata"] == dict(proposalId=p["id"], resultId=packet["result"]["id"],
            eventId=packet["stored"]["eventId"]) and str(total) in reply["content"], "answer")
    require(packet == original, "different execution from retained original")
    return total


def run(original, restored):
    results = {}
    for task in ("area", "sum"):
        def read(root, kind):
            return json.loads((root / task / (kind + "-Receipt.json")).read_bytes())
        baseline = read(original, "Execution")
        packet, thread = read(restored, "Execution"), read(restored, "Conversation")
        require(thread == read(original, "Conversation"), "thread changed")
        total = check(task, packet, thread, baseline)
        rejected = {}
        for path, value in [("proposal.operands", [1, 2]), ("result.payload.text", "999"),
                            ("stored", None), ("approval", None), ("assignment.icvId", "writer-icv"),
                            ("host.scope", "writing"), ("receipt.status", None),
                            ("host.lease", packet["approval"]["at"]), ("stored.eventId", "another-event"), ("host.expiry", packet["host"]["expiry"] + 1)] + (
                                [("parent.result.payload.text", "1"), ("transfer", None),
                                 ("transfer.resultId", "different")] if task == "area" else []):
            altered = copy.deepcopy(packet)
            node = altered
            *keys, field = path.split(".")
            for key in keys:
                node = node[key]
            if value is None:
                del node[field]
            else:
                node[field] = value
            try:
                check(task, altered, thread, baseline)
            except (KeyError, ValueError, TypeError) as error:
                rejected[path] = str(error)
            else:
                raise ValueError("Accepted alteration: " + path)
        results[task] = dict(total=total, conversation=thread["id"], rejected=rejected)
    require(results["area"]["conversation"] == results["sum"]["conversation"], "different threads")
    return results


if __name__ == "__main__":
    print(json.dumps(run(Path(sys.argv[1]), Path(sys.argv[2])), indent=2))
