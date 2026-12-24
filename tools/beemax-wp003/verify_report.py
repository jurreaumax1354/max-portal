"""Verify the three-stage report against the original supervisor records."""
import copy
import hashlib
import json
import sys
from pathlib import Path
from verify_pair import area, require, time


def verify_report(packet, thread, records, *, recovered=False):
    review=packet["parent"]
    p,g,r,a,s,d,t,h=(packet[k] for k in ("proposal","approval","receipt","assignment","stored","result","transfer","host"))
    require(p["request"].lower().startswith("write a report on ") and p==review["proposal"]
            and g==review["approval"] and packet["version"]==review["version"],"different proposal or start")
    total=area(review)
    x,y=p["operands"]
    require(t["id"] and t["eventId"] and t["decision"]=="approved" and t["actor"]==g["actor"]
            and t["requestKey"]=="write-"+p["id"] and t["resultId"]==review["result"]["id"],"approval")
    require(time(review["stored"]["at"])<=time(t["at"])<=time(h["checked"])<=time(s["at"])
            and time(h["checked"])<time(h["lease"]) and time(h["checked"])*1000<h["expiry"],"time")
    require(h["scope"]=="writing" and h["host"]=="local-project-icv"
            and a["icvId"]=="writer-icv" and a["attempts"]==1 and a["state"]==r["status"]=="completed","scope")
    require(s["projectId"]==a["projectId"]==g["projectId"] and s["stepId"]==d["stepId"]==a["stepId"]
            and s["resultId"]==d["id"] and s["eventId"] and d["id"],"storage")
    ids=dict(projectId=g["projectId"],stepId=a["stepId"],workflowId=a["workflowId"],assignmentId=a["id"],icvId="writer-icv")
    inputs=[dict(stepKey="check",summary=review["receipt"]["response"]["summary"],payload=review["result"]["payload"])]
    body=dict(**ids,capability="writing",task=f"Summarize checked area: {x} by {y}",reviewedInputs=inputs)
    model="wp004-rectangle-v1"
    raw=json.dumps(dict(body=body,providerId="workers-ai",model=model),separators=(",",":"))
    require(hashlib.sha256(raw.encode()).hexdigest()==r["requestHash"] and
            all(r["response"][k]==v for k,v in ids.items()),"dispatch")
    text=f"Report: {x} by {y} metres covers {total} square metres."
    require(d["payload"]==r["response"]["payload"]==dict(text=text,provider="workers-ai",model=model,
            completedBy="writer-icv",requiresReview=True),"report")
    user,preview,answer=thread["messages"]
    metadata=dict(proposalId=p["id"],resultId=d["id"],eventId=s["eventId"])
    if recovered:
        decision=answer["metadata"]["approval"]
        require(decision["action"]=="deliver-only" and decision["actor"]==g["actor"]
                and decision["id"] and decision["id"] not in (g["id"],t["id"],review["transfer"]["id"])
                and time(decision["at"])>=time(s["at"]) and answer["id"]=="wp003-result-"+p["id"]
                and answer["role"]=="assistant" and answer["content"]==
                f"You approved delivery of the retained draft. {text} No new execution. Final review remains pending. Evidence: {d['id']}.",
                "delivery decision")
        metadata["approval"]=decision
    require(user["id"]==p["id"] and user["content"]==p["request"] and thread["id"]==p["conversationId"]
            and preview["id"]=="reply-"+p["id"] and text in answer["content"]
            and all(m["conversationId"]==thread["id"] for m in thread["messages"])
            and answer["metadata"]==metadata,"thread")
    for e in (review["parent"],review,packet):
        key=p["id"]+"-"+e["host"]["scope"]
        item=records[key]
        require(item["key"]==key and item["sha256"]==hashlib.sha256(item["data"].encode()).hexdigest()
                and json.loads(item["data"])==e,"custody")
    return total


if __name__=="__main__":
    path=Path(sys.argv[1])
    records={f.stem:json.loads(f.read_text()) for f in Path(sys.argv[2]).glob("*.json")}
    e=json.loads((path/"Execution-Receipt.json").read_text())
    thread=json.loads((path/"Conversation-Receipt.json").read_text())
    recovered = sys.argv[3:] == ["--recovered"]
    total=verify_report(e,thread,records,recovered=recovered)
    rejected=[]
    for field in ("transfer","parent.transfer","parent.result.payload.text","parent.parent.stored",
                  "assignment.icvId","host.scope","receipt.requestHash","approval","stored.eventId","result.payload.text"):
        changed=copy.deepcopy(e)
        node=changed
        *keys,k=field.split(".")
        for key in keys:
            node=node[key]
        node[k]="invalid"
        try:
            verify_report(changed,thread,records,recovered=recovered)
        except (KeyError,TypeError,ValueError):
            rejected.append(field)
        else:
            raise ValueError("Accepted "+field)
    if recovered:
        for field in ("actor", "action", "at", "id"):
            changed=copy.deepcopy(thread)
            del changed["messages"][-1]["metadata"]["approval"][field]
            try:
                verify_report(e,changed,records,recovered=True)
            except (KeyError,TypeError,ValueError):
                rejected.append("delivery."+field)
            else:
                raise ValueError("Accepted missing delivery "+field)
    print(json.dumps(dict(area=total,retained=sorted(records),rejected=rejected),indent=2))
