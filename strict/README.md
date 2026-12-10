# kagoto strict mode

通常の `SKILL.md` に追加する、明示的な厳格監査モードです。通常モードの到達・判断・8項目・品質ラインは置き換えません。自動修正はしません。

## 使い方

監査するファイルを確認します。リポジトリの直下で実行してください。

```sh
node strict/preflight.mjs path/to/page.html
```

`READY` は入力を受け取れたという意味です。`BLOCKED` が出たら、監査を始めず入力を直してください。未対応の拡張子や空のファイルなども `BLOCKED` になります。

`READY` なら、通常版の `SKILL.md`、厳格版の `strict/SKILL.md`、点検対象の本文をAIに渡します。返ったJSONを `report.json` に保存してください。前置き、総評、コードフェンスは付けません。

JSONを検証します。

```sh
node strict/validate-output.mjs report.json
```

`valid: true` は形式や件数の整合が取れたという意味です。監査結果が `FAIL` でも形式は正しいことがあります。引用と位置、修正案は原文と照らし合わせてください。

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
| R06_EXCESSIVE_ANNOTATION | HIGH | 同じ節に※3件以上、40字超の括弧書き2件以上、または注釈付きラベル3件以上 |
| R07_TAG_HEADING_BLOAT | MEDIUM | 見出し・バッジ・タグの文言肥大 |
| R08_WORDY_LABEL | MEDIUM | 15文字超、または文章のリンク・ボタン |

CRITICALが1件以上なら `FAIL`。HIGH/MEDIUMは報告するが、それだけでは `FAIL` にしない。

通常モードでは参考扱いの「見れば分かる操作説明」も、厳格モードでは公開前に余計な説明を残さないため、R03として1件で `FAIL` にします。操作できないという判定ではありません。判断に必要な事実は、どちらのモードでも残します。

[JSON Schema](schema.json) とCLIは、ルールと重要度、CRITICALの有無と合否、修正案の要否を同じ基準で判定します。集計欄の数字が指摘の実件数と一致するかは、CLIで確認してください。

## 判断を変える情報

次は、形が免責・注釈・長いラベルに見えても残す。

- 「この画面ではまだ送信されません」などの操作結果。
- 締切、対象、適用条件、例外、費用、取消・返金。
- 実際の検索0件、実障害、停止、エラー。
- 法的・契約上必要な免責。必要なときに読める場合に限り、ポリシーへの移動を検討します。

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

`strict/test.mjs` は入力チェック、同梱の期待JSON、不正な報告例の拒否を確認します。モデルは呼び出しません。

根拠を同じ画面・状態の固定版に照らす任意工程: [根拠照合](./EVIDENCE.md)。
