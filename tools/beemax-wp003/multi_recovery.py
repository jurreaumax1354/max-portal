"""Synthetic process tests. Run faults.case on a unique disposable database per fault."""
import hashlib
import json
import os
import select
import signal
import sqlite3
from concurrent.futures import ThreadPoolExecutor
from contextlib import closing

from verify_report import verify_report


def interrupt(proc, point):
    assert select.select([proc.stdout], [], [], 12)[0]
    assert proc.stdout.readline().strip() == "BARRIER:" + point
    os.killpg(proc.pid, signal.SIGKILL)
    assert proc.wait() == -signal.SIGKILL


def snapshot(db, state):
    status, = db.execute("SELECT state FROM wp003_plans").fetchone()
    rows = db.execute("""
        SELECT s.icv_id, s.attempts, s.status, r.id, v.scope
        FROM orchestration_steps s
        LEFT JOIN orchestration_results r ON r.step_id=s.id
        LEFT JOIN wp004_validation v ON v.step=s.id
        ORDER BY s.rowid""").fetchall()
    deliveries, = db.execute("SELECT count(*) FROM bemax_messages WHERE id LIKE 'wp003-result-%'").fetchone()
    records = {}
    for path in (state / "retained").glob("*.json"):
        record = json.loads(path.read_text())
        assert record["key"] == path.stem
        assert hashlib.sha256(record["data"].encode()).hexdigest() == record["sha256"]
        records[path.stem] = record
    return dict(status=status, steps=rows, deliveries=deliveries, records=records)


def database(state):
    return next(f for f in (state / "d1/d1").rglob("*.sqlite") if f.name != "metadata.sqlite")


def reconcile(state, stage, point):
    with closing(sqlite3.connect(database(state))) as db:
        before = snapshot(db, state)
        # Expire only the synthetic login while the isolated runner is stopped.
        with db:
            assert db.execute("UPDATE staff_sessions SET expires_at=0").rowcount == 1
    assert before["status"] == "executing" and not before["deliveries"]
    assert len(before["records"]) == stage - 1 + (point == "persisted")
    assert sum(bool(row[3]) for row in before["steps"]) == stage - 1 + (point in ("transfer", "persisted"))
    expected = [("analysis-icv", "analysis"), ("review-icv", "review"), ("writer-icv", "writing")]
    assert [(row[0], row[4]) for row in before["steps"][:stage]] == expected[:stage]
    assert sum(row[1] for row in before["steps"]) == stage
    assert all(row[1] == 1 for row in before["steps"][:stage])
    return dict(stage=stage, point=point, signal="SIGKILL", before=before)


def recover(result, call, login, expired, route, proposal):
    attempt = dict(id=proposal, action="recover", resultId=result["before"]["steps"][-1][3] or "missing")
    assert call(route, attempt, expired)[0] == 401
    assert call("local-checkpoint", {"command": "OPEN LAST"}, expired)[0] == 401
    result["expiredSession"] = 401
    reader = login()
    plan = call(route, token=reader)[1][0]
    assert plan["state"] == "blocked"
    assert call(route, dict(id=proposal, action="confirm"), reader)[0] == 409
    if result["point"] != "persisted" or result["stage"] != 3:
        assert "recovery" not in plan
        assert call(route, attempt, reader)[0] == 409
        return dict(result, refused=409)
    assert plan["recovery"]["resultId"] == attempt["resultId"]
    stale = dict(attempt, resultId=result["before"]["steps"][1][3])
    assert call(route, stale, reader)[0] == 409
    other = call("bemax/conversations", {"title": "Resume"}, reader)[1]["id"]
    assert call("local-beemax-wp003/" + other, attempt, reader)[0] == 404
    with ThreadPoolExecutor(max_workers=2) as pool:
        statuses = sorted(pool.map(lambda _: call(route, attempt, reader)[0], range(2)))
    assert statuses == [200, 409], statuses
    return dict(result, concurrent=statuses, stale=409, substitution=404, other=other)


def check_restart(result, call, login, state, route, thread, proposal):
    fresh = login()
    before = result["before"]
    final = "concurrent" in result
    assert call(route, dict(id=proposal, action="recover", resultId=before["steps"][-1][3] or "missing"), fresh)[0] == 409
    if final:
        messages = call("bemax/conversations/" + thread + "/messages", token=fresh)[1]
        conversation = dict(id=thread, messages=messages)
        records = before["records"]
        packet = json.loads(records[proposal + "-writing"]["data"])
        assert verify_report(packet, conversation, records, recovered=True) == 40
        def resume(_):
            status, page = call("local-checkpoint", {"command": "OPEN LAST"}, fresh)
            assert status == 200 and page["conversation"] == thread
            assert page["checkpoint"] == packet["result"]["id"] and page["page"] == proposal
            assert page["project"] == packet["assignment"]["projectId"]
            assert page["node"] == packet["assignment"]["workflowId"]
            assert page["output"] == messages[-1]["content"]
            return page
        with ThreadPoolExecutor(max_workers=2) as pool:
            first, second = pool.map(resume, range(2))
        assert first == second
        assert call("local-checkpoint", {"page": proposal}, fresh)[1]["checkpoint"] == first["checkpoint"]
        assert call("bemax/conversations/" + result["other"] + "/messages", token=fresh)[1] == []
        result.update(conversation=conversation, restored=first)
    else:
        assert call("local-checkpoint", {"command": "OPEN LAST"}, fresh)[0] == 404
    with closing(sqlite3.connect(database(state).as_uri() + "?mode=ro", uri=True)) as db:
        after = snapshot(db, state)
    assert after == dict(before, status="verified" if final else "blocked", deliveries=int(final))
    return dict(result, after=after, repeat=409)


if __name__ == "__main__":
    from faults import case
    for point, stage in [("persisted", 3), ("persisted", 1), ("persisted", 2),
                         ("computed", 3), ("transfer", 3)]:
        print(json.dumps(case(point, stage)), flush=True)
