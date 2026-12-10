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

const preserved = ["検索結果は0件です。", "この画面ではまだ送信されません。"];
const missingPreserved = preserved.filter((text) => !negativeSource.includes(text));
check("負例の保護条件が素材にある", missingPreserved.length === 0, missingPreserved.join(" / "));
const wronglyFlagged = negativeReport.violations
  .map((v) => v.exact_text)
  .filter((text) => preserved.includes(text));
check("期待JSONでは0件・未送信を違反に含めない", wronglyFlagged.length === 0, wronglyFlagged.join(" / "));

// 公開記事の進捗：削除/保持の対
const progressHtml = join(strict, "fixtures", "progress.html");
const progressReport = readJson(join(strict, "expected", "progress.json"));
const progressSource = readFileSync(progressHtml, "utf8");
check("進捗ペアの入力はREADY", preflight([progressHtml]).status === "READY");
const progressResult = validateReport(progressReport);
check("進捗の削除/保持ペアは有効", progressResult.valid, progressResult.errors.join(" / "));
check(
  "進捗ペアはFAIL・CRITICAL 2件",
  progressReport.status === "FAIL" &&
    progressReport.summary.critical_count === 2 &&
    progressReport.violations.length === 2
);
const missingProgressExact = progressReport.violations
  .map((v) => v.exact_text)
  .filter((text) => !progressSource.includes(text));
check("進捗ペアのexact_textが素材にある", missingProgressExact.length === 0, missingProgressExact.join(" / "));
const progressDelete = ["残り29プランは準備中です。", "一次情報を確認したものから掲載しています。"];
const missingProgressDelete = progressDelete.filter((text) => !progressSource.includes(text));
check("進捗ペアの削除対象2文が素材にある", missingProgressDelete.length === 0, missingProgressDelete.join(" / "));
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
const missingProgressKeep = progressKeep.filter((text) => !progressSource.includes(text));
check("進捗ペアの保持対象3文が素材にある", missingProgressKeep.length === 0, missingProgressKeep.join(" / "));
check(
  "期待JSONでは保持対象の3文を違反に含めない",
  progressKeep.every((text) => !progressReport.violations.some((v) => v.exact_text === text))
);
check(
  "進捗ペアはR01/R02だけを使う（数値ルールなし）",
  progressReport.violations.every((v) => v.rule_id === "R01_DEFENSIVE_DISCLAIMER" || v.rule_id === "R02_EMPTY_STATE_EXCUSE") &&
    !JSON.stringify(progressReport).includes("NUMBER")
);

// R06: 同一節3注記（陽性）と節分割（陰性対照）のペア
const r06SameHtml = join(strict, "fixtures", "r06-same-section.html");
const r06SameReport = readJson(join(strict, "expected", "r06-same-section.json"));
const r06SameSource = readFileSync(r06SameHtml, "utf8");
const r06SplitHtml = join(strict, "fixtures", "r06-split-sections.html");
const r06SplitReport = readJson(join(strict, "expected", "r06-split-sections.json"));
const r06SplitSource = readFileSync(r06SplitHtml, "utf8");

check("R06陽性の入力はREADY", preflight([r06SameHtml]).status === "READY");
check("R06陰性対照の入力はREADY", preflight([r06SplitHtml]).status === "READY");

const r06SameResult = validateReport(r06SameReport);
check("R06陽性のJSONは有効", r06SameResult.valid, r06SameResult.errors.join(" / "));
check(
  "R06陽性はPASS・HIGH 1件",
  r06SameReport.status === "PASS" &&
    r06SameReport.summary.critical_count === 0 &&
    r06SameReport.summary.high_count === 1 &&
    r06SameReport.summary.medium_count === 0 &&
    r06SameReport.violations.length === 1
);
const r06Notes = ["※参加費は500円です。", "※締切は4月20日です。", "※この画面ではまだ送信されません。"];
const r06ProtectedFacts = ["500円", "4月20日", "まだ送信されません"];
const r06Violation = r06SameReport.violations[0];
const missingR06SameExact = r06SameReport.violations
  .map((v) => v.exact_text)
  .filter((text) => !r06SameSource.includes(text));
check("R06陽性のexact_textが素材にある", missingR06SameExact.length === 0, missingR06SameExact.join(" / "));
const r06SameSections = r06SameSource.match(/<section>[\s\S]*?<\/section>/g) ?? [];
check(
  "R06陽性の素材は同一セクションに3注記がある",
  r06SameSections.length === 1 && r06Notes.every((note) => r06SameSections[0].includes(note))
);
check(
  "R06陽性の違反はR06・HIGH・REWRITEで3条件をsuggestionに保持する",
  Boolean(r06Violation) &&
    r06Violation.rule_id === "R06_EXCESSIVE_ANNOTATION" &&
    r06Violation.severity === "HIGH" &&
    r06Violation.action === "REWRITE" &&
    typeof r06Violation.suggestion === "string" &&
    r06ProtectedFacts.every(
      (fact) =>
        r06SameSource.includes(fact) &&
        r06Violation.exact_text.includes(fact) &&
        r06Violation.suggestion.includes(fact)
    )
);

const r06SplitResult = validateReport(r06SplitReport);
check("R06陰性対照のJSONは有効", r06SplitResult.valid, r06SplitResult.errors.join(" / "));
check(
  "R06陰性対照はPASS・0件",
  r06SplitReport.status === "PASS" &&
    r06SplitReport.summary.critical_count === 0 &&
    r06SplitReport.summary.high_count === 0 &&
    r06SplitReport.summary.medium_count === 0 &&
    r06SplitReport.violations.length === 0
);
const missingR06SplitNotes = r06Notes.filter((note) => !r06SplitSource.includes(note));
check("R06陰性対照の3注記が素材にある", missingR06SplitNotes.length === 0, missingR06SplitNotes.join(" / "));
const r06SplitSections = r06SplitSource.match(/<section>[\s\S]*?<\/section>/g) ?? [];
check(
  "R06陰性対照の素材は3注記が別々のセクションに分かれている",
  r06SplitSections.length === 3 &&
    r06SplitSections.every((sec) => r06Notes.filter((note) => sec.includes(note)).length === 1)
);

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
