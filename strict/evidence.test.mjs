import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { checkEvidence } from "./verify-evidence.mjs";
import { validateReport } from "./validate-output.mjs";

const json = value => Buffer.from(JSON.stringify(value));
const sha = value => createHash("sha256").update(value).digest("hex");
const quote = "応募するボタンで応募できます";
const makeReport = (findings = [{ rule_id: "R03_OBVIOUS_UI_SPEC", severity: "CRITICAL", exact_text: quote, location_hint: "application#cta", action: "DELETE", reason: "説明が重複", suggestion: null }]) =>
  ({ status: findings.length ? "FAIL" : "PASS", summary: { critical_count: findings.length, high_count: 0, medium_count: 0 }, violations: findings });
function example(report = makeReport(), applicationText = quote) {
  const reportBytes = json(report);
  const capture = (state, text) => ({ version: 1, state, segments: [{ id: "cta", kind: "visible", text }] });
  const files = { "app.json": json(capture("application", applicationText)), "booking.json": json(capture("booking", quote)) };
  const entry = (id, file) => ({ id, file, sha256: sha(files[file]), coverage: "complete" });
  const manifest = { version: 1, reportSha256: sha(reportBytes), states: [entry("application", "app.json"), entry("booking", "booking.json")] };
  const run = () => checkEvidence(reportBytes, manifest, name => { if (!files[name]) throw Error(); return files[name]; });
  return { reportBytes, manifest, files, run };
}
test("matched quotation leaves a genuine report FAIL intact", () => {
  const result = example().run();
  assert.equal(result.evidenceOk, true);
  assert.equal(result.reportStatus, "FAIL");
  assert.equal(result.quotesOk, true);
  assert.equal(result.findings[0].status, "matched");
});
test("fabricated citation or a quotation found only on another screen cannot pass", () => {
  const report = makeReport();
  assert.equal(validateReport(report).valid, true);
  const result = example(report, "この画面ではまだ送信されません").run();
  assert.equal(result.evidenceOk, false);
  assert.equal(result.findings[0].reason, "quote_not_at_location");
});
test("exact quote and canonical segment ID are both necessary", () => {
  const report = makeReport();
  report.violations[0].location_hint = "application#nonexistent";
  assert.equal(example(report).run().findings[0].status, "unverified");
  report.violations[0].location_hint = "not_declared#cta";
  assert.equal(example(report).run().findings[0].reason, "location_unresolved");
  report.violations[0].location_hint = "応募画面のボタン";
  assert.equal(example(report).run().evidenceOk, false);
});
test("ambiguous occurrence and normalized-only matches do not pass", () => {
  assert.equal(example(makeReport(), quote + quote).run().findings[0].reason, "ambiguous_quote");
  const report = makeReport();
  report.violations[0].exact_text = "応募 する";
  assert.equal(example(report, "応募　する").run().findings[0].status, "mismatch");
});
test("a different captured version is unverified; a different report is rejected", () => {
  const sample = example();
  sample.files["app.json"] = Buffer.concat([sample.files["app.json"], Buffer.from(" ")]);
  assert.equal(sample.run().coverage[0].snapshot, "version_mismatch");
  sample.manifest.reportSha256 = "0".repeat(64);
  assert.equal(sample.run().error, "report_version_mismatch");
});
test("matched quotations remain visible as such when capture coverage is incomplete", () => {
  const sample = example();
  sample.manifest.states[1] = { id: "booking", coverage: "not_collected" };
  const result = sample.run();
  assert.equal(result.quotesOk, true);
  assert.equal(result.coverageComplete, false);
  assert.equal(result.evidenceOk, false);
});
test("zero findings and complete vs partial or missing coverage are independent", () => {
  const sample = example(makeReport([]));
  assert.equal(sample.run().quoteCheck, "not_applicable");
  assert.equal(sample.run().quotesOk, null);
  assert.equal(sample.run().evidenceOk, true);
  sample.manifest.states[0].coverage = "partial";
  assert.equal(sample.run().findingCount, 0);
  assert.equal(sample.run().coverageComplete, false);
  assert.equal(sample.run().evidenceOk, false);
  sample.manifest.states[0] = { id: "application", coverage: "not_collected" };
  assert.equal(sample.run().evidenceOk, false);
  sample.manifest.states = [];
  assert.equal(sample.run().error, "manifest_invalid");
});
test("capture must have anchored UI segments or explicitly account for emptiness", () => {
  const sample = example(makeReport([]));
  const replace = value => {
    sample.files["app.json"] = json(value);
    sample.manifest.states[0].sha256 = sha(sample.files["app.json"]);
  };
  replace({ version: 1, state: "application", segments: [] });
  assert.equal(sample.run().evidenceOk, false);
  replace({ version: 1, state: "application", segments: [], emptyReason: "確認対象の状態には文言なし" });
  assert.equal(sample.run().evidenceOk, true);
  replace({ version: 1, state: "application", segments: [{ id: "cta", kind: "source_comment", text: quote }] });
  assert.equal(sample.run().evidenceOk, false);
});
test("real CLI exits 0 for matched evidence and 1 for missing capture even when model PASS", () => {
  const root = mkdtempSync(join(tmpdir(), "kagoto-evidence-"));
  const source = fileURLToPath(new URL("./verify-evidence.mjs", import.meta.url));
  const invoke = () => {
    const run = spawnSync(process.execPath, [source, join(root, "report.json"), join(root, "manifest.json")], { encoding: "utf8" });
    return { code: run.status, output: JSON.parse(run.stdout) };
  };
  try {
    const sample = example();
    const write = current => {
      for (const [file, bytes] of Object.entries(current.files)) writeFileSync(join(root, file), bytes);
      writeFileSync(join(root, "report.json"), current.reportBytes);
      writeFileSync(join(root, "manifest.json"), json(current.manifest));
    };
    write(sample);
    assert.equal(invoke().code, 0);
    const noFindings = example(makeReport([]));
    noFindings.manifest.states[0].file = "../elsewhere.json";
    write(noFindings);
    const result = invoke();
    assert.equal(result.code, 1);
    assert.equal(result.output.reportStatus, "PASS");
    assert.equal(result.output.coverage[0].snapshot, "unreadable");
  } finally { rmSync(root, { force: true, recursive: true }); }
});
