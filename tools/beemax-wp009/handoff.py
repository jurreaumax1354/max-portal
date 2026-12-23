"""Build an unsigned, offline witness request. Takes a JSON array of multi_recovery trials."""
import hashlib
import json
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "beemax-wp003"))
from verify_pair import require
from verify_report import verify_report

EXPECTED = {("persisted", 1), ("persisted", 2), ("computed", 3), ("transfer", 3), ("persisted", 3)}
UNITS = [("analysis-icv", "analysis"), ("review-icv", "review"), ("writer-icv", "writing")]


def handoff(raw):
    trials = json.loads(raw)
    require(len(trials) == len(EXPECTED) and {(r["point"], r["stage"]) for r in trials} == EXPECTED,
            "incomplete interruption matrix")
    for trial in trials:
        point, stage = trial["point"], trial["stage"]
        before, after = trial["before"], trial["after"]
        complete = (point, stage) == ("persisted", 3)
        require(trial["signal"] == "SIGKILL" and trial["expiredSession"] == 401 and trial["repeat"] == 409,
                "missing interruption or session controls")
        require(before["status"] == "executing" and before["deliveries"] == 0, "premature delivery")
        require(after == dict(before, status="verified" if complete else "blocked", deliveries=int(complete)),
                "restart changed execution or delivery count")
        steps, records = before["steps"], before["records"]
        require(len(steps) == 3 and len(records) == stage - 1 + (point == "persisted"), "custody count")
        for index, (unit, scope) in enumerate(UNITS):
            row = steps[index]
            require(row[0] == unit and row[1] == int(index < stage), "assignment or attempts")
            if index < stage:
                require(row[4] == scope, "scope")
            require(bool(row[3]) == (index < stage - (point == "computed")), "result boundary")
        proposal = next(iter(records)).rsplit("-", 1)[0]
        for index, (unit, scope) in enumerate(UNITS[:len(records)]):
            key = proposal + "-" + scope
            item = records[key]
            receipt = json.loads(item["data"])
            require(receipt["proposal"]["id"] == proposal and receipt["assignment"]["icvId"] == unit
                    and receipt["assignment"]["attempts"] == 1 and receipt["result"]["id"] == steps[index][3],
                    "custody linkage")
            require(key == item["key"] and hashlib.sha256(item["data"].encode()).hexdigest() == item["sha256"],
                    "envelope mismatch")
        if not complete:
            require(trial["refused"] == 409 and not any(k in trial for k in ("restored", "conversation", "concurrent")),
                    "partial result exposed")
            continue
        require(trial["concurrent"] == [200, 409] and trial["substitution"] == 404 and trial["stale"] == 409,
                "delivery controls")
        page = trial["restored"]
        writer = json.loads(records[page["page"] + "-writing"]["data"])
        thread = trial["conversation"]
        require(verify_report(writer, thread, records, recovered=True) == 40, "replay")
        require(writer["proposal"]["request"] == "Write a report on the area of a 5 by 8 metre rectangle.",
                "wrong fixture")
        require(page["account"] == writer["proposal"]["owner"] and page["conversation"] == thread["id"]
                and page["project"] == writer["assignment"]["projectId"] and page["node"] == writer["assignment"]["workflowId"]
                and page["page"] == writer["proposal"]["id"] and page["checkpoint"] == writer["result"]["id"]
                and page["source"] == writer["stored"]["eventId"] and page["state"] == "verified"
                and page["href"] == "/portal/bemax?checkpoint=" + page["page"]
                and page["output"] == thread["messages"][-1]["content"], "checkpoint substitution")
        chain = [writer["parent"]["parent"], writer["parent"], writer]
        require(all(row[3] == event["result"]["id"] for row, event in zip(steps, chain)), "result linkage")
        request = dict(version="max.witness.request.v1", evidenceSha256=hashlib.sha256(raw).hexdigest(),
                       page=page["page"], checkpoint=page["checkpoint"], event=page["source"],
                       approvals=[writer["approval"]["id"], chain[1]["transfer"]["id"], writer["transfer"]["id"],
                                  thread["messages"][-1]["metadata"]["approval"]["id"]])
    require(all(request["approvals"]) and len(set(request["approvals"])) == 4, "approval reuse")
    return request


if __name__ == "__main__":
    print(json.dumps(handoff(Path(sys.argv[1]).read_bytes()), indent=2))
