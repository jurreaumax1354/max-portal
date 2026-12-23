"""Run from the repository root with 8787 free. Only kills process groups created here."""
import json
import hashlib
import os
import signal
import sqlite3
import subprocess
import time
import uuid
from pathlib import Path
from urllib.request import Request, urlopen
from urllib.error import HTTPError
from replay import verify

def snapshot(state):
    file = next(p for p in (state/"d1/d1").rglob("*.sqlite") if p.name != "metadata.sqlite")
    db = sqlite3.connect(file.as_uri()+"?mode=ro", uri=True)
    db.row_factory = sqlite3.Row
    rows = db.execute("""SELECT q.id,q.prompt,q.state,q.project_id,q.conversation_id,
        s.id step,s.attempts,s.status stepState,g.id approval,i.id assignment,
        o.status operation,o.request_hash,o.response,r.id result,r.payload,e.id event,
        (SELECT count(*) FROM wp004_validation) calls,
        (SELECT count(*) FROM bemax_messages WHERE id='wp003-result-'||q.id) deliveries
        FROM wp003_plans q LEFT JOIN orchestration_steps s ON s.project_id=q.project_id
        LEFT JOIN orchestration_starts g ON g.project_id=q.project_id
        LEFT JOIN icv_assignments i ON i.id=s.assignment_id
        LEFT JOIN project_icv_operations o ON o.step_id=s.id
        LEFT JOIN orchestration_results r ON r.step_id=s.id
        LEFT JOIN orchestration_events e ON e.step_id=s.id AND e.event_type='result_stored'""").fetchall()
    db.close()
    assert len(rows)==1
    row=dict(rows[0])
    row["retained"]=len(list((state/"retained").glob("*.json")))
    row["pending"]=len(list((state/"retained").glob("*.pending")))
    return row


def case(point, stage=None):
    trial=uuid.uuid4().hex
    state=Path.home()/(".beemax-wp005-fixture-"+trial)
    def start(fault):
        proc=subprocess.Popen(["node","tools/beemax-wp003/serve.mjs"],start_new_session=True,
            env=dict(os.environ,WP005_TRIAL=trial,WP005_INTERRUPT=fault,WP007_STAGE=str(stage or 1)),stdout=subprocess.PIPE,text=True)
        if "ready" not in proc.stdout.readline():
            proc.kill()
            raise RuntimeError("Runner failed")
        return proc

    def call(route,body=None,token=None,key=None):
        headers={"Content-Type":"application/json","Idempotency-Key":key or uuid.uuid4().hex}
        if token:
            headers["Authorization"]="Bearer "+token
        req=Request("http://127.0.0.1:8787/api/"+route,None if body is None else json.dumps(body).encode(),headers)
        try:
            with urlopen(req,timeout=10) as response:
                return response.status,json.load(response)
        except HTTPError as err:
            return err.code,None

    def login():
        return call("auth/login",{"credential":json.loads((state/"credentials.json").read_text())["governor"]})[1]["accessToken"]

    p=start(point)
    try:
        token=login()
        thread=call("bemax/conversations",{"title":"Recovery"},token)[1]["id"]
        route="local-beemax-wp003/"+thread
        body=dict(conversationId=thread,message="How many crates do I have if I combine 31 and 8?")
        if stage or point=="revocation":
            body["message"]="Write a report on the area of a 5 by 8 metre rectangle."
        assert call("bemax/chat",body,token,trial)[0]==200
        proposal=call(route,token=token)[1][0]["id"]
        duplicate=call("bemax/chat",body,token,trial)[1]
        assert duplicate["replayed"] and duplicate["proposalId"]==proposal
        decision=dict(id=proposal,action="confirm")
        if stage or point=="revocation":
            def read(expected):
                for _ in range(80):
                    current=call(route,token=token)[1][0]
                    if current["state"]==expected:
                        return current
                    time.sleep(.1)
                raise RuntimeError("Missing transition")
            assert call(route,decision,token)[0]==202
            for _ in range(1,stage or 1):
                approval=dict(id=proposal,action="handoff",resultId=read("handoff")["handoff"])
                assert call(route,approval,token)[0]==202
            if stage:
                from multi_recovery import check_restart, interrupt, reconcile, recover
                interrupt(p,point)
                before=reconcile(state,stage,point)
                p=start("")
                result=recover(before,call,login,token,route,proposal)
                p.terminate()
                p.wait(timeout=10)
                p=start("")
                return check_restart(result,call,login,state,route,thread,proposal)
            review=dict(id=proposal,action="handoff",resultId=read("handoff")["handoff"])
            assert call(route,review,token)[0]==202
            pending=read("handoff")
            assert pending["recipient"]=="Writer"
            p.terminate()
            p.wait(timeout=10)
            file=next(f for f in (state/"d1/d1").rglob("*.sqlite") if f.name!="metadata.sqlite")
            with sqlite3.connect(file) as db:
                assert db.execute("UPDATE icv_registry SET status='suspended', updated_by='wp003-governor' WHERE id='writer-icv'").rowcount==1
            p=start("")
            transfer=dict(id=proposal,action="handoff",resultId=pending["handoff"])
            assert call(route,transfer,token)[0]==403
            failed=read("failed")
            with sqlite3.connect(file.as_uri()+"?mode=ro",uri=True) as db:
                assert db.execute("SELECT count(*) FROM wp004_validation WHERE scope='writing'").fetchone()[0]==0
                assert db.execute("SELECT count(*) FROM orchestration_results").fetchone()[0]==2
            return dict(point=point,proposal=proposal,recipient="writer-icv",before=pending,
                        after=failed,writerCalls=0,status=403,results=2,revocation="suspended before restart")
        if point!="proposed":
            assert call(route,decision,token)[0]==202
            import select
            assert select.select([p.stdout],[],[],12)[0] and p.stdout.readline().strip()=="BARRIER:"+point
        os.killpg(p.pid,signal.SIGKILL)
        assert p.wait()==-9
        before=snapshot(state)
        assert before["state"]==("proposed" if point=="proposed" else "executing")
        assert before["deliveries"]==0 and before["calls"]==int(point not in ("authorized","proposed"))
        assert bool(before["result"])==(point in ("transfer","persisted"))
        assert before["retained"]==int(point=="persisted") and before["pending"]==int(point=="transfer")
        p=start("")
        reader=login()
        assert call(route,decision,reader)[0]==409
        if point!="proposed":
            assert call(route,decision,token)[0]==409
        after=snapshot(state)
        assert after==dict(before,state="proposed" if point=="proposed" else "blocked")
        result=dict(point=point,signal="SIGKILL",before=before,after=after,duplicate="identified",freshDecision=409)
        if point=="persisted":
            record=json.loads(next((state/"retained").glob("*.json")).read_text())
            assert hashlib.sha256(record["data"].encode()).hexdigest()==record["sha256"]
            e=json.loads(record["data"])
            assert (e["stored"]["eventId"],e["result"]["id"],e["receipt"]["requestHash"],e["proposal"]["id"])==(
                after["event"],after["result"],after["request_hash"],proposal)
            result.update(recoveredDraft=verify(e),receipt=record)
            preview=call(route,token=reader)[1][0]["recovery"]
            assert preview["resultId"]==after["result"]
            recover=dict(id=proposal,action="recover",resultId=preview["resultId"])
            assert call(route,dict(recover,resultId="wrong"),reader)[0]==409
            from concurrent.futures import ThreadPoolExecutor
            with ThreadPoolExecutor(max_workers=2) as pool:
                statuses=sorted(pool.map(lambda _:call(route,recover,reader)[0],range(2)))
            assert statuses==[200,409],statuses
            p.terminate()
            p.wait(timeout=10)
            p=start("")
            fresh=login()
            assert call(route,recover,fresh)[0]==409
            delivered=snapshot(state)
            assert delivered==dict(after,state="verified",deliveries=1)
            answers=call("bemax/conversations/"+thread+"/messages",token=fresh)[1]
            reply=answers[-1]
            assert reply["metadata"]["approval"]["action"]=="deliver-only" and "39 crates" in reply["content"]
            result.update(delivery=reply,afterRecovery=delivered,concurrent=statuses,repeatedAfterRestart=409)
        else:
            assert call(route,dict(id=proposal,action="recover",resultId=after["result"] or "missing"),reader)[0]==409
            assert snapshot(state)==after
            result.update(recoveryRefused=409)
        return result
    finally:
        if p.poll() is None:
            p.terminate()
            p.wait(timeout=10)


if __name__=="__main__":
    print(json.dumps([case(point) for point in ("proposed","authorized","running","computed","persisted","transfer","revocation")],indent=2))
