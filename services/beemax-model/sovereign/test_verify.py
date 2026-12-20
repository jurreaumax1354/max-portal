"""Negative controls for the independent verifier; pass trace on stdin."""
import copy
import json
import sys
from verify import verify

trace = json.load(sys.stdin)
verify(trace)
for path, bad in [
    (["kind"], "observation"),
    (["trace","records",1,"output","identity","id"], "south"),
    (["trace","records",1,"output","exchange","tiltThenMix"], 0),
    (["trace","records",2,"output","open","stance"], "support"),
    (["trace","records",0,"inputs","value"], True),
    (["replay","valid"], False),
    (["trace","records"], []),
]:
    report = copy.deepcopy(trace)
    cursor = report[0]
    for key in path[:-1]:
        cursor = cursor[key]
    cursor[path[-1]] = bad
    try:
        verify(report)
    except ValueError:
        print("Rejected", *path)
    else:
        raise AssertionError(path)
