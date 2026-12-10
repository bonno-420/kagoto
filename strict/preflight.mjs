#!/usr/bin/env node
/**
 * 厳格モードの入力前確認。
 *
 *   node strict/preflight.mjs <file>...
 *
 * 監査の対象にできるファイルかだけを見る。監査そのものは行わない。
 * 問題があれば status: BLOCKED を返し、PASS の監査結果を出さない。
 */
import { readFileSync, statSync } from "node:fs";
import { extname, resolve } from "node:path";
import { pathToFileURL } from "node:url";

const ALLOWED = new Set([".html", ".htm", ".jsx", ".tsx", ".md", ".json"]);

export function preflight(paths, fsOps = {}) {
  if (!Array.isArray(paths) || paths.length === 0) {
    return { status: "BLOCKED", reason: "ファイルが指定されていない", files: [] };
  }

  const statFile = fsOps.statSync ?? statSync;
  const readFile = fsOps.readFileSync ?? readFileSync;
  const files = [];
  const problems = [];

  for (const raw of paths) {
    const path = resolve(raw);
    const ext = extname(path).toLowerCase();
    const item = { path: raw, ext, bytes: 0 };

    if (!ALLOWED.has(ext)) {
      item.error = "未対応の拡張子";
      problems.push(`${raw}: 未対応の拡張子`);
      files.push(item);
      continue;
    }

    let stat;
    try {
      stat = statFile(path);
    } catch (err) {
      const msg =
        err && (err.code === "ENOENT" || err.code === "ENOTDIR")
          ? "ファイルがない"
          : "ファイルを読み込めません";
      item.error = msg;
      problems.push(`${raw}: ${msg}`);
      files.push(item);
      continue;
    }

    if (!stat.isFile()) {
      item.error = "ファイルではない";
      problems.push(`${raw}: ファイルではない`);
      files.push(item);
      continue;
    }

    item.bytes = stat.size;
    let text;
    try {
      text = readFile(path, "utf8");
    } catch {
      item.error = "ファイルを読み込めません";
      problems.push(`${raw}: ファイルを読み込めません`);
      files.push(item);
      continue;
    }

    if (!text.trim()) {
      item.error = "ファイルの内容が空です";
      problems.push(`${raw}: ファイルの内容が空です`);
      files.push(item);
      continue;
    }

    if (ext === ".json") {
      try {
        JSON.parse(text);
      } catch {
        item.error = "JSONの構文を確認してください";
        problems.push(`${raw}: JSONの構文を確認してください`);
      }
    }

    files.push(item);
  }

  if (problems.length) {
    return {
      status: "BLOCKED",
      reason: problems.join(" / "),
      files,
    };
  }

  return { status: "READY", files };
}

function main() {
  const result = preflight(process.argv.slice(2));
  console.log(JSON.stringify(result));
  process.exit(result.status === "READY" ? 0 : 1);
}

if (import.meta.url === pathToFileURL(process.argv[1] || "").href) {
  main();
}
