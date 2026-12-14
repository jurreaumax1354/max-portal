"""Run the shared ecosystem wire fixtures with Python's Draft 2020-12 validator."""
import json
from pathlib import Path

from jsonschema import Draft202012Validator
from referencing import Registry, Resource

directory = Path(__file__).resolve().parents[1] / "contracts" / "ecosystem" / "v1"
schema = json.loads((directory / "schema.json").read_text(encoding="utf-8"))
fixtures = json.loads((directory / "fixtures.json").read_text(encoding="utf-8"))
Draft202012Validator.check_schema(schema)
registry = Registry().with_resource(schema["$id"], Resource.from_contents(schema))

for case in fixtures:
    validator = Draft202012Validator(
        {"$ref": f"{schema['$id']}#/$defs/{case['schema']}"}, registry=registry
    )
    decoded = json.loads(json.dumps(case["value"], allow_nan=False))
    if decoded != case["value"] or validator.is_valid(decoded) != case["valid"]:
        raise SystemExit(f"Unexpected schema or serialization result: {case['name']}")

print(f"{len(fixtures)} shared ecosystem fixtures passed")
