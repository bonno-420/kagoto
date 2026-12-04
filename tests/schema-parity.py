"""Check the published Draft-07 schema against the dependency-free CLI."""
from copy import deepcopy
import json
from pathlib import Path
import subprocess

from jsonschema import Draft7Validator

ROOT = Path(__file__).resolve().parents[1]
schema = json.loads((ROOT / "strict/schema.json").read_text(encoding="utf-8"))
Draft7Validator.check_schema(schema)
validator = Draft7Validator(schema)
cases = []

for name in ("positive", "negative", "progress"):
    report = json.loads((ROOT / f"strict/expected/{name}.json").read_text(encoding="utf-8"))
    cases.append((name, report, True))
sample = deepcopy(cases[1][1])

for action in ("DELETE", "MOVE_TO_POLICY", "HIDE_SECTION", "REWRITE", "FIX_STRUCTURE"):
    for suggestion in (None, "具体的な修正案", " \t\u3000"):
        report = deepcopy(sample)
        report["violations"][0].update(action=action, suggestion=suggestion)
        valid = suggestion == "具体的な修正案" if action in ("REWRITE", "FIX_STRUCTURE") else suggestion is None
        cases.append((f"action={action}, suggestion={suggestion!r}", report, valid))

for field, value in (("location_hint", " "), ("reason", "　"), ("reason", "\ufeff"), ("exact_text", "\n"),
                     ("severity", "HIGH"), ("rule_id", "toString")):
    report = deepcopy(sample)
    report["violations"][0][field] = value
    cases.append((f"invalid {field}", report, False))

report = deepcopy(cases[0][1])
finding = next(v for v in sample["violations"] if v["severity"] == "HIGH")
report["violations"] = [finding]
report["summary"]["high_count"] = 1
cases.append(("PASS with HIGH only", report, True))

count_mismatch = deepcopy(report)
count_mismatch["summary"]["high_count"] = 0

report = deepcopy(sample)
report["status"] = "PASS"
cases.append(("PASS with CRITICAL", report, False))
report = deepcopy(cases[0][1])
report["status"] = "FAIL"
cases.append(("FAIL without CRITICAL", report, False))

script = """
import {readFileSync} from 'node:fs';
import {validateReport} from './strict/validate-output.mjs';
const reports = JSON.parse(readFileSync(0, 'utf8'));
console.log(JSON.stringify(reports.map(report => validateReport(report).valid)));
"""
result = subprocess.run(
    ["node", "--input-type=module", "-e", script], cwd=ROOT, check=True,
    input=json.dumps([report for _, report, _ in cases] + [count_mismatch]),
    text=True, capture_output=True,
)
*by_cli, count_mismatch_cli = json.loads(result.stdout)
for (name, report, expected), cli in zip(cases, by_cli, strict=True):
    by_schema = validator.is_valid(report)
    assert by_schema == cli == expected, (name, by_schema, cli, expected)
assert validator.is_valid(count_mismatch), "schema should accept one HIGH with high_count 0"
assert count_mismatch_cli is False, "CLI should reject one HIGH with high_count 0"
print(f"{len(cases)} JSON Schema/CLI parity cases and the HIGH count mismatch case passed")
