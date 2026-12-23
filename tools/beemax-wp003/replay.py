"""Read-only independent verifier for the synthetic WP003 evidence format."""
import hashlib
import json
import re
import sys
from datetime import datetime
from pathlib import Path


def verify(evidence):
    p, g, a, r, d, s = (evidence[k] for k in ("proposal", "approval", "assignment", "receipt", "result", "stored"))
    match = re.fullmatch(r"how many crates (?:do i have|are there)(?: in total)? if i (?:add|combine) ([0-9]{1,3}) and ([0-9]{1,3})(?: crates)?[?.]?", p["request"].strip(), re.I)
    numbers = p["operands"]
    if evidence["version"] != "wp003.sum.v1" or not match or len(numbers) != 2 or any(type(n) is not int for n in numbers) or numbers != [int(n) for n in match.groups()]:
        raise ValueError("Request does not reproduce approved operands")
    for value in [p["id"], p["conversationId"], p["owner"], g["id"], a["id"], a["projectId"], a["workflowId"], a["stepId"], s["eventId"], d["id"]]:
        if not isinstance(value, str) or not value.strip():
            raise ValueError("Missing lineage identity")
    if g["actor"] != p["owner"] or g["projectId"] != a["projectId"] or g["requestKey"] != "wp003-start-" + p["id"]:
        raise ValueError("Different project or approval")
    if a["icvId"] != "analysis-icv" or a["state"] != "completed" or a["attempts"] != 1 or r["status"] != "completed":
        raise ValueError("Incomplete assignment or executor receipt")
    if (s["projectId"], s["stepId"], s["resultId"], d["stepId"]) != (a["projectId"], a["stepId"], d["id"], a["stepId"]):
        raise ValueError("Project result has no matching storage event")
    if datetime.fromisoformat(s["at"]) < datetime.fromisoformat(g["at"]):
        raise ValueError("Result event precedes approval")
    dispatch = dict(projectId=a["projectId"], stepId=a["stepId"], workflowId=a["workflowId"],
                    assignmentId=a["id"], icvId=a["icvId"], capability="analysis",
                    task=f"Total synthetic crates: {numbers[0]} and {numbers[1]}", reviewedInputs=[])
    command = json.dumps(dict(body=dispatch, providerId="workers-ai", model="wp003-count-crates-v1"), ensure_ascii=False, separators=(",", ":"))
    if hashlib.sha256(command.encode()).hexdigest() != r["requestHash"]:
        raise ValueError("Immutable dispatch does not match")
    if any(r["response"][key] != dispatch[key] for key in ("projectId", "stepId", "workflowId", "assignmentId", "icvId")):
        raise ValueError("Executor identity does not match")
    count = sum(len(range(n)) for n in numbers)
    if d["payload"] != r["response"]["payload"] or d["payload"] != dict(
        text=str(count), provider="workers-ai", model="wp003-count-crates-v1",
        completedBy=a["icvId"], requiresReview=True,
    ):
        raise ValueError("Stored result does not match independent calculation")
    return count


if __name__ == "__main__":
    try:
        packet = json.loads(Path(sys.argv[1]).read_bytes())
        print(f"Verified {verify(packet)} crates, durable result {packet['result']['id']}")
    except (ValueError, TypeError, KeyError, IndexError) as error:
        sys.exit(f"Replay rejected: {error}")
