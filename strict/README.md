# kagoto strict mode

通常の `SKILL.md` に追加する、明示的な厳格監査モードです。通常モードの到達・判断・8項目・品質ラインは置き換えません。自動修正はしません。

## 使い方

入力的前置：

```sh
node strict/preflight.mjs path/to/page.html
```

`status` が `READY` なら監査する。`BLOCKED` なら監査を開始せず、足りない入力を直す。空、読めない、未対応拡張子、壊れたJSONは `BLOCKED` になり、違反ゼロの `PASS` にはならない。

監査は `strict/SKILL.md` に従う。出力はJSONだけ。前置き、総評、コードフェンスは付けない。

出力の検証：

```sh
node strict/validate-output.mjs report.json
```

## 対象

HTML / JSX / TSX / Markdown / JSON の、ユーザーに表示される文言。

- HTML / JSX / TSX：要素テキスト、`alt`、`aria-label`、`placeholder`、ボタン、リンク、見出し、バッジ、タグ。
- Markdown：本文、見出し、リンクテキスト、表、注記。コードブロック、frontmatter、コメントは対象外。
- JSON：表示用の文字列値。キー、ID、設定値、内部コードは対象外。

## ルール

| ID | 重要度 | 内容 |
| --- | --- | --- |
| R01_DEFENSIVE_DISCLAIMER | CRITICAL | 保身免責、または公開記事の制作進捗・網羅性の言い訳。法的に必要なら `MOVE_TO_POLICY` |
| R02_EMPTY_STATE_EXCUSE | CRITICAL | データ未投入の任意セクション・注記の準備中。セクションは `HIDE_SECTION`、注記は `DELETE` |
| R03_OBVIOUS_UI_SPEC | CRITICAL | 自明なUI仕様の説明。操作結果・条件は残す |
| R04_AI_CLICHE_ABSTRACT | HIGH | 具体性のないポエム |
| R05_REDUNDANT_SUBTEXT | HIGH | 見出しの繰り返し |
| R06_EXCESSIVE_ANNOTATION | HIGH | 同一セクションの過剰な※・括弧・注釈 |
| R07_TAG_HEADING_BLOAT | MEDIUM | 見出し・バッジ・タグの文言肥大 |
| R08_WORDY_LABEL | MEDIUM | 15文字超、または文章のリンク・ボタン |

CRITICALが1件以上なら `FAIL`。HIGH/MEDIUMは報告するが、それだけでは `FAIL` にしない。詳細は `SKILL.md`。

## 判断を変える情報

次は、形が免責・注釈・長いラベルに見えても残す。

- 「この画面ではまだ送信されません」などの操作結果。
- 締切、対象、適用条件、例外、費用、取消・返金。
- 実際の検索0件、実障害、停止、エラー。
- 法的・契約上必要な免責（削除ではなくポリシーへ移動）。

R01/R06/R08の形だけで必要情報を消さない。R02で隠すのは、データ未投入の任意セクションだけ。

### 公開記事の進捗

正しくても、公開記事の制作進捗・網羅性の言い訳は削除対象です。数値の正誤を照合するルールではありません。

- DELETE：`残り29プランは準備中です。`（R02、注記）、`一次情報を確認したものから掲載しています。`（R01）
- KEEP：`1歳以下は入場無料。`、`前日の18〜20時に電話で開催可否を確認してください。`、`作品例。花材は季節によって変わります。`

## テスト

```sh
node strict/test.mjs
node --test tests/release.test.mjs
```

`strict/test.mjs` は、入力前確認、正例、負例（R01〜R08）、壊れた出力の拒否を確認する。監査の再現率や意味判断の正しさは判定しない。

## 状態

- 実装済み。通常モードは不変。
- 独立評価は未実施。Neon / GLM 5.3 / OC Free の既存検証を、厳格モードの検証として扱わない。
- 自動修正、公開、pushはしない。
