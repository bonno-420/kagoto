#!/usr/bin/env node
/**
 * 厳格モードの入口テスト。
 *
 *   node strict/test.mjs
 *
 * 入力前確認、期待JSONのスキーマ、正例・負例、壊れた出力の拒否を確認する。
 * 監査そのものの正しさは判定しない。
 */
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { preflight } from "./preflight.mjs";
import { parseAuditText, validateReport } from "./validate-output.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const strict = join(root, "strict");
const failures = [];

function check(name, condition, detail = "") {
  if (condition) console.log(`PASS  ${name}${detail ? `  (${detail})` : ""}`);
  else {
    console.log(`FAIL  ${name}${detail ? `  (${detail})` : ""}`);
    failures.push(name);
  }
}

function readJson(path) {
  return JSON.parse(readFileSync(path, "utf8"));
}

const positiveHtml = join(strict, "fixtures", "positive.html");
const negativeHtml = join(strict, "fixtures", "negative.html");
const positiveReport = readJson(join(strict, "expected", "positive.json"));
const negativeReport = readJson(join(strict, "expected", "negative.json"));

// 入力前確認
const readyPositive = preflight([positiveHtml]);
const readyNegative = preflight([negativeHtml]);
check("正例の入力はREADY", readyPositive.status === "READY");
check("負例の入力はREADY", readyNegative.status === "READY");

check("存在しないファイルはBLOCKED", preflight([join(strict, "fixtures", "nope.html")]).status === "BLOCKED");
check("空ファイルはBLOCKED", preflight([join(strict, "fixtures", "empty.html")]).status === "BLOCKED");
check("未対応拡張子はBLOCKED", preflight([join(root, "tests", "check.mjs")]).status === "BLOCKED");
check("壊れたJSONはBLOCKED", preflight([join(strict, "fixtures", "broken.json")]).status === "BLOCKED");
check("ファイル未指定はBLOCKED", preflight([]).status === "BLOCKED");

// 正例
const positiveResult = validateReport(positiveReport);
check("正例のJSONは有効", positiveResult.valid, positiveResult.errors.join(" / "));
check(
  "正例はPASS・0件",
  positiveReport.status === "PASS" &&
    positiveReport.summary.critical_count === 0 &&
    positiveReport.summary.high_count === 0 &&
    positiveReport.summary.medium_count === 0 &&
    positiveReport.violations.length === 0
);

// 負例
const negativeResult = validateReport(negativeReport);
check("負例のJSONは有効", negativeResult.valid, negativeResult.errors.join(" / "));
check(
  "負例はFAIL・CRITICAL 3件",
  negativeReport.status === "FAIL" &&
    negativeReport.summary.critical_count === 3 &&
    negativeReport.summary.high_count === 3 &&
    negativeReport.summary.medium_count === 2
);

const ruleIds = new Set(negativeReport.violations.map((v) => v.rule_id));
check("負例にR01〜R08が揃う", ruleIds.size === 8, `${ruleIds.size}種`);

const negativeSource = readFileSync(negativeHtml, "utf8");
const missingExact = negativeReport.violations
  .map((v) => v.exact_text)
  .filter((text) => !negativeSource.includes(text));
check("負例のexact_textが素材にある", missingExact.length === 0, missingExact.join(" / "));

// 公開記事の進捗：削除/保持の対
const progressHtml = join(strict, "fixtures", "progress.html");
const progressReport = readJson(join(strict, "expected", "progress.json"));
const progressSource = readFileSync(progressHtml, "utf8");
const progressResult = validateReport(progressReport);
check("進捗の削除/保持ペアは有効", progressResult.valid, progressResult.errors.join(" / "));
check(
  "進捗ペアはFAIL・CRITICAL 2件",
  progressReport.status === "FAIL" &&
    progressReport.summary.critical_count === 2 &&
    progressReport.violations.length === 2
);
const progressDelete = ["残り29プランは準備中です。", "一次情報を確認したものから掲載しています。"];
check(
  "進捗の2文をDELETE",
  progressDelete.every((text) =>
    progressReport.violations.some((v) => v.exact_text === text && v.action === "DELETE")
  )
);
const progressKeep = [
  "1歳以下は入場無料です。",
  "前日の18〜20時に電話で開催可否を確認してください。",
  "作品例。花材は季節によって変わります。",
];
check(
  "期待JSONでは保持対象の3文を違反に含めない",
  progressKeep.every((text) => !progressReport.violations.some((v) => v.exact_text === text))
);
check(
  "進捗ペアはR01/R02だけを使う（数値ルールなし）",
  progressReport.violations.every((v) => v.rule_id === "R01_DEFENSIVE_DISCLAIMER" || v.rule_id === "R02_EMPTY_STATE_EXCUSE") &&
    !JSON.stringify(progressReport).includes("NUMBER")
);

const preserved = ["検索結果は0件です。", "この画面ではまだ送信されません。"];
const wronglyFlagged = negativeReport.violations
  .map((v) => v.exact_text)
  .filter((text) => preserved.includes(text));
check("期待JSONでは0件・未送信を違反に含めない", wronglyFlagged.length === 0, wronglyFlagged.join(" / "));

// 壊れた出力は拒否する
const invalidDir = join(strict, "fixtures", "invalid");
const invalidCases = [
  ["status-pass-with-critical.json", "CRITICALがあるのに"],
  ["reason-too-long.json", "30文字超"],
  ["delete-with-suggestion.json", "suggestion"],
  ["wrong-severity.json", "severity"],
  ["missing-suggestion.json", "suggestion"],
];

for (const [file, keyword] of invalidCases) {
  const result = validateReport(readJson(join(invalidDir, file)));
  const hit = !result.valid && result.errors.some((error) => error.includes(keyword));
  check(`不正出力を拒否: ${file}`, hit, result.errors.join(" / "));
}

let fencedRejected = false;
try {
  parseAuditText(readFileSync(join(invalidDir, "fenced.json"), "utf8"));
} catch {
  fencedRejected = true;
}
check("コードフェンスを拒否", fencedRejected);

// HIGHのみのPASSは許可（CRITICALのみFAIL）
const highOnly = {
  status: "PASS",
  summary: { critical_count: 0, high_count: 1, medium_count: 0 },
  violations: [
    {
      rule_id: "R04_AI_CLICHE_ABSTRACT",
      severity: "HIGH",
      exact_text: "未来を創る。",
      location_hint: "h1",
      action: "REWRITE",
      reason: "具体性のない抽象見出し",
      suggestion: "申請の締切",
    },
  ],
};
const highOnlyResult = validateReport(highOnly);
check("HIGHのみはPASSを許可", highOnlyResult.valid, highOnlyResult.errors.join(" / "));

console.log("");
if (failures.length) {
  console.error(`${failures.length}件失敗しました。`);
  process.exit(1);
}
console.log("厳格モードの入口テストはすべて通りました。監査の正しさは判定していません。");
