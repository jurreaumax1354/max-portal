"""Independent WP002 fixture oracle. Reads only local data, never the JS reducer."""
import hashlib
import json
import math
import sys
from fractions import Fraction
from pathlib import Path

PIN = "5e47d8c1e95103918476aeac67907afe091942ba1ff3958b592c155f6e913b81"


def compare(actual, expected, path="trace"):
    if isinstance(expected, Fraction):
        if type(actual) in (int, float) and math.isclose(actual, expected, rel_tol=0, abs_tol=1e-12):
            return
    elif type(actual) is type(expected):
        if isinstance(expected, dict) and actual.keys() == expected.keys():
            for key in expected:
                compare(actual[key], expected[key], f"{path}.{key}")
            return
        if isinstance(expected, list) and len(expected) == len(actual):
            for index, value in enumerate(expected):
                compare(actual[index], value, f"{path}[{index}]")
            return
        if actual == expected:
            return
    raise ValueError("Mismatch at " + path)


def expected_run(fixture):
    world = fixture["world"]
    identity = dict(id=world, type="synthetic-world", version="wp002.1",
                    status="experimental", lineage=["fixture-v1"], createdAt=0, updatedAt=0)
    model = "beemax-lab:" + world
    rows = []
    for tick, event in enumerate(fixture["events"]):
        prefix = fixture["events"][:tick + 1]
        removed = {e["withdraw"] for e in prefix if "withdraw" in e}
        active = [e for e in prefix if "value" in e and e["id"] not in removed]
        result = dict(identity=identity, active=active, revision=tick + 1, exchange=None)
        for context in ("open", "closed"):
            votes = [e["value"] for e in active if e["context"] == context]
            stance = "unknown" if not votes else "abstain" if len(set(votes)) > 1 else (
                "support" if votes[0] else "counter")
            result[context] = dict(support=sum(votes), counter=votes.count(0), stance=stance,
                                   mass=Fraction(1 + sum(votes), 2 + len(votes)))
        if all(result[k]["stance"] in ("support", "counter") for k in ("open", "closed")):
            p, q = result["open"]["mass"], result["closed"]["mass"]
            result["exchange"] = dict(tiltThenMix=p / (1+p) + q/2,
                                      mixThenTilt=2*(p+q)/(2+p+q))
        rows.append(dict(inputs=event, output=result, modelId=model, modelVersion="wp002.1",
                         tick=tick, sequence=tick, dependencies=["fixture-v1"], confidence=0,
                         divergence=0, provenance=model + "@wp002.1"))
    return dict(kind="simulation", replay=dict(valid=True, divergence=0),
                trace=dict(modelId=model, modelVersion="wp002.1", stepMs=1000, records=rows))


def unique(pairs):
    obj = dict(pairs)
    if len(obj) != len(pairs):
        raise ValueError("Duplicate property")
    return obj


def verify(report):
    raw = Path(__file__).with_name("fixtures.json").read_bytes()
    if hashlib.sha256(raw).hexdigest() != PIN:
        raise ValueError("Fixture changed")
    compare(report, [expected_run(f) for f in json.loads(raw)])


if __name__ == "__main__":
    verify(json.load(sys.stdin, object_pairs_hook=unique))
    print("PASS: 2 synthetic worlds, 7 transitions. Structure and arithmetic only.")

