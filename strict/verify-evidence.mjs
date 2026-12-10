import { createHash } from "node:crypto";
import { readFileSync, realpathSync, statSync } from "node:fs";
import { dirname, isAbsolute, relative, resolve, sep } from "node:path";
import { pathToFileURL } from "node:url";
import { parseAuditText, validateReport } from "./validate-output.mjs";

const sha = value => createHash("sha256").update(value).digest("hex");
const id = value => typeof value === "string" && /^[a-z0-9][a-z0-9_-]{0,63}$/.test(value);
const digest = value => typeof value === "string" && /^[a-f0-9]{64}$/.test(value);
const word = value => typeof value === "string" && Boolean(value.trim());
const object = value => value !== null && typeof value === "object" && !Array.isArray(value);
const utf8 = bytes => new TextDecoder("utf-8", { fatal: true }).decode(bytes);
const coverageValues = new Set(["complete", "partial", "not_collected", "unknown"]);
const segmentKinds = new Set(["visible", "accessible"]);

function parseCapture(bytes, state) {
  const capture = JSON.parse(utf8(bytes));
  if (capture.version !== 1 || capture.state !== state || !Array.isArray(capture.segments)) throw Error();
  const segments = new Map();
  for (const item of capture.segments) {
    if (!object(item) || !id(item.id) || !word(item.text) || !segmentKinds.has(item.kind) || segments.has(item.id)) throw Error();
    segments.set(item.id, item.text);
  }
  if (segments.size === 0 && !word(capture.emptyReason)) throw Error();
  return segments;
}

function manifestValid(manifest) {
  if (!object(manifest) || manifest.version !== 1 || !digest(manifest.reportSha256) ||
      !Array.isArray(manifest.states) || manifest.states.length < 1) return false;
  const seen = new Set();
  for (const entry of manifest.states) {
    if (!object(entry) || !id(entry.id) || !coverageValues.has(entry.coverage) || seen.has(entry.id)) return false;
    seen.add(entry.id);
    const captured = ["complete", "partial"].includes(entry.coverage);
    if (captured ? (!word(entry.file) || !digest(entry.sha256)) : (entry.file !== undefined || entry.sha256 !== undefined)) return false;
  }
  return true;
}

// readCapture returns exactly the bytes pinned by the human/CI-prepared manifest.
export function checkEvidence(reportBytes, manifest, readCapture) {
  let report;
  try { report = parseAuditText(utf8(reportBytes)); } catch {}
  if (!validateReport(report).valid) return { evidenceOk: false, error: "report_invalid" };
  if (!manifestValid(manifest)) return { evidenceOk: false, error: "manifest_invalid", reportStatus: report.status };
  if (sha(reportBytes) !== manifest.reportSha256) {
    return { evidenceOk: false, error: "report_version_mismatch", reportStatus: report.status };
  }
  const captures = new Map();
  const coverage = manifest.states.map(entry => {
    const result = { state: entry.id, declared: entry.coverage, snapshot: "not_collected" };
    captures.set(entry.id, { result });
    if (!entry.file) return result;
    result.snapshot = "unreadable";
    let bytes;
    try { bytes = readCapture(entry.file); } catch { return result; }
    if (sha(bytes) !== entry.sha256) { result.snapshot = "version_mismatch"; return result; }
    result.snapshot = "invalid_capture";
    try {
      const segments = parseCapture(bytes, entry.id);
      result.snapshot = "verified";
      captures.get(entry.id).segments = segments;
    } catch {}
    return result;
  });
  const findings = report.violations.map((finding, index) => {
    const output = { index, status: "unverified", reason: "location_unresolved" };
    const parts = finding.location_hint.split("#");
    if (parts.length !== 2 || !id(parts[0]) || !id(parts[1])) return output;
    const [state, segment] = parts;
    const capture = captures.get(state);
    Object.assign(output, { state, segment });
    if (!capture) return output;
    if (!capture.segments) { output.reason = "snapshot_unverified"; return output; }
    const text = capture.segments.get(segment);
    if (text === undefined) return output;
    const at = text.indexOf(finding.exact_text);
    if (at < 0) return { ...output, status: "mismatch", reason: "quote_not_at_location" };
    if (text.indexOf(finding.exact_text, at + 1) >= 0) return { ...output, reason: "ambiguous_quote" };
    return { index, state, segment, status: "matched" };
  });
  const quotesOk = findings.length ? findings.every(x => x.status === 'matched') : null;
  const coverageComplete = coverage.every(x => x.declared === "complete" && x.snapshot === "verified");
  return {
    evidenceOk: coverageComplete && quotesOk !== false,
    quotesOk,
    reportStatus: report.status,
    findingCount: findings.length,
    quoteCheck: findings.length ? "checked" : "not_applicable",
    coverageComplete,
    coverage,
    findings,
  };
}

function readBounded(file) {
  const stat = statSync(file);
  if (!stat.isFile() || stat.size > 2_000_000) throw Error();
  const bytes = readFileSync(file);
  if (bytes.length > 2_000_000) throw Error();
  return bytes;
}

function main() {
  const [reportPath, manifestPath, ...extra] = process.argv.slice(2);
  let result = { evidenceOk: false, error: "usage: verify-evidence REPORT.json MANIFEST.json" };
  if (reportPath && manifestPath && !extra.length) {
    result.error = "input_unreadable";
    try {
      const manifestFile = realpathSync(manifestPath);
      const base = dirname(manifestFile);
      const readCapture = file => {
        if (isAbsolute(file) || /^[A-Za-z]:/.test(file)) throw Error();
        const target = realpathSync(resolve(base, file));
        const rel = relative(base, target);
        if (rel === "" || rel === ".." || rel.startsWith(".." + sep) || isAbsolute(rel)) throw Error();
        return readBounded(target);
      };
      result = checkEvidence(readBounded(reportPath), JSON.parse(utf8(readBounded(manifestFile))), readCapture);
    } catch {}
  }
  console.log(JSON.stringify(result));
  process.exitCode = result.evidenceOk ? 0 : 1;
}

if (import.meta.url === pathToFileURL(process.argv[1] || "").href) main();
