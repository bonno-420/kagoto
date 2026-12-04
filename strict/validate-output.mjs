#!/usr/bin/env node
/**
 * kagoto strict mode の監査JSONを検証する。
 *
 *   node strict/validate-output.mjs strict/expected/negative.json
 *
 * 監査そのものは行わない。スキーマ、件数、status、action、suggestionの整合だけを見る。
 */
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const RULE_SEVERITY = {
  R01_DEFENSIVE_DISCLAIMER: "CRITICAL",
  R02_EMPTY_STATE_EXCUSE: "CRITICAL",
  R03_OBVIOUS_UI_SPEC: "CRITICAL",
  R04_AI_CLICHE_ABSTRACT: "HIGH",
  R05_REDUNDANT_SUBTEXT: "HIGH",
  R06_EXCESSIVE_ANNOTATION: "HIGH",
  R07_TAG_HEADING_BLOAT: "MEDIUM",
  R08_WORDY_LABEL: "MEDIUM",
};

const ACTIONS = new Set([
  "DELETE",
  "MOVE_TO_POLICY",
  "REWRITE",
  "HIDE_SECTION",
  "FIX_STRUCTURE",
]);

const TOP_KEYS = ["status", "summary", "violations"];
const SUMMARY_KEYS = ["critical_count", "high_count", "medium_count"];
const VIOLATION_KEYS = [
  "rule_id",
  "severity",
  "exact_text",
  "location_hint",
  "action",
  "reason",
  "suggestion",
];

const charLength = (text) => Array.from(String(text)).length;

export function parseAuditText(text) {
  if (typeof text !== "string") throw new Error("文字列ではない");
  const trimmed = text.trim();
  if (!trimmed) throw new Error("空の出力");
  if (trimmed.startsWith("```") || trimmed.endsWith("```")) {
    throw new Error("コードフェンスがある");
  }
  if (!trimmed.startsWith("{") || !trimmed.endsWith("}")) {
    throw new Error("監査結果はJSONオブジェクトで指定してください");
  }
  return JSON.parse(trimmed);
}

export function validateReport(report) {
  const errors = [];

  const fail = (message) => errors.push(message);

  if (!report || typeof report !== "object" || Array.isArray(report)) {
    return { valid: false, errors: ["トップレベルがオブジェクトではない"] };
  }

  const keys = Object.keys(report).sort();
  if (JSON.stringify(keys) !== JSON.stringify([...TOP_KEYS].sort())) {
    fail(`トップレベルのキーが違う: ${keys.join(",")}`);
  }

  if (report.status !== "PASS" && report.status !== "FAIL") {
    fail("status は PASS か FAIL");
  }

  const summary = report.summary;
  if (!summary || typeof summary !== "object" || Array.isArray(summary)) {
    fail("summary にはオブジェクトを指定してください");
  } else {
    const summaryKeys = Object.keys(summary).sort();
    if (JSON.stringify(summaryKeys) !== JSON.stringify([...SUMMARY_KEYS].sort())) {
      fail(`summary のキーが違う: ${summaryKeys.join(",")}`);
    }
    for (const key of SUMMARY_KEYS) {
      if (!Number.isInteger(summary[key]) || summary[key] < 0) {
        fail(`${key} は0以上の整数`);
      }
    }
  }

  if (!Array.isArray(report.violations)) {
    fail("violations は配列");
    return { valid: false, errors };
  }

  const counts = { CRITICAL: 0, HIGH: 0, MEDIUM: 0 };

  report.violations.forEach((v, index) => {
    const prefix = `violations[${index}]`;
    if (!v || typeof v !== "object" || Array.isArray(v)) {
      fail(`${prefix} がオブジェクトではない`);
      return;
    }

    const keys = Object.keys(v).sort();
    if (JSON.stringify(keys) !== JSON.stringify([...VIOLATION_KEYS].sort())) {
      fail(`${prefix} のキーが違う: ${keys.join(",")}`);
    }

    const expectedSeverity = typeof v.rule_id === "string" && Object.hasOwn(RULE_SEVERITY, v.rule_id)
      ? RULE_SEVERITY[v.rule_id]
      : undefined;
    if (!expectedSeverity) {
      let message = `${prefix} の rule_id が不明`;
      if (typeof v.rule_id === "string") {
        const quoted = JSON.stringify(v.rule_id).replace(
          /[\p{Cc}\p{Bidi_Control}\u2028\u2029]/gu,
          (char) => `\\u${char.charCodeAt(0).toString(16).padStart(4, "0")}`,
        );
        message += `: ${quoted}`;
      }
      fail(message);
    } else if (v.severity !== expectedSeverity) {
      fail(`${prefix} の severity が違う: ${v.severity} (期待 ${expectedSeverity})`);
    } else {
      counts[expectedSeverity] += 1;
    }

    if (typeof v.exact_text !== "string" || !v.exact_text.trim()) {
      fail(`${prefix} の exact_text には空でない文字列を指定してください`);
    }
    if (typeof v.location_hint !== "string" || !v.location_hint.trim()) {
      fail(`${prefix} の location_hint が空`);
    }
    if (typeof v.reason !== "string" || !v.reason.trim()) {
      fail(`${prefix} の reason が空`);
    } else if (charLength(v.reason) > 30) {
      fail(`${prefix} の reason が30文字超: ${charLength(v.reason)}`);
    }

    if (!ACTIONS.has(v.action)) {
      fail(`${prefix} の action が不明: ${v.action}`);
    }

    const needsSuggestion = v.action === "REWRITE" || v.action === "FIX_STRUCTURE";
    if (needsSuggestion) {
      if (typeof v.suggestion !== "string" || !v.suggestion.trim()) {
        fail(`${prefix} は suggestion が必要`);
      }
    } else if (v.suggestion !== null) {
      fail(`${prefix} は suggestion を null にする`);
    }
  });

  if (summary && typeof summary === "object") {
    if (summary.critical_count !== counts.CRITICAL) {
      fail(`critical_count が違う: ${summary.critical_count} (実件数 ${counts.CRITICAL})`);
    }
    if (summary.high_count !== counts.HIGH) {
      fail(`high_count が違う: ${summary.high_count} (実件数 ${counts.HIGH})`);
    }
    if (summary.medium_count !== counts.MEDIUM) {
      fail(`medium_count が違う: ${summary.medium_count} (実件数 ${counts.MEDIUM})`);
    }
  }

  if (counts.CRITICAL > 0 && report.status !== "FAIL") {
    fail("CRITICALがあるのに FAIL ではない");
  }
  if (counts.CRITICAL === 0 && report.status !== "PASS") {
    fail("CRITICALがないのに PASS ではない");
  }
  if (report.violations.length === 0) {
    if (counts.CRITICAL || counts.HIGH || counts.MEDIUM) {
      fail("violations が空なのに件数がある");
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    status: report.status,
    counts: {
      critical: counts.CRITICAL,
      high: counts.HIGH,
      medium: counts.MEDIUM,
    },
  };
}

function main() {
  const file = process.argv[2];
  if (!file) {
    console.log(JSON.stringify({ valid: false, errors: ["検証するJSONファイルを指定してください"] }));
    process.exit(1);
  }

  let report;
  try {
    report = parseAuditText(readFileSync(file, "utf8"));
  } catch (error) {
    console.log(JSON.stringify({ valid: false, errors: [error.message] }));
    process.exit(1);
  }

  const result = validateReport(report);
  console.log(JSON.stringify(result));
  process.exit(result.valid ? 0 : 1);
}

if (import.meta.url === pathToFileURL(process.argv[1] || "").href) {
  main();
}
