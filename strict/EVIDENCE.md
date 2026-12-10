# 根拠照合（任意・PR用）

`node strict/verify-evidence.mjs report.json manifest.json`

先にレビュー対象の画面・状態を人または信頼できる収集手順で列挙し、画面に実際に出る文や読み上げラベルを状態ごとに採取します。対象一覧とスナップショットはレビュー担当側で準備し、モデルには変更させません。既存の strict 報告形式は変えません。任意照合を使うときだけ、モデルの `location_hint` に採取時の安定した `状態ID#要素ID`（例 `application-confirm#submit`）をそのまま指定します。

- Manifest: JSONの `version: 1`、`reportSha256`（レポートのファイル全体のSHA-256）、`states`。各状態は `id` と `coverage`（`complete`、`partial`、`not_collected`、`unknown`）を持ちます。complete/partial には `file`（manifestからの相対パス）と `sha256`（採取ファイルのバイト列のSHA-256）が必要です。
- 採取ファイル: `version: 1`、`state`（状態ID）、`segments`（`id`、`kind` が `visible` または `accessible`、その要素の `text`）。IDは英小文字・数字・ハイフン・アンダースコア。表示文言がないことを人が確認した空の状態には `emptyReason` が必要です。
- 同じ版の指定要素で引用が一意かを、文字の正規化をせずに照合します。ほかの画面・要素に同じ文があるだけでは一致になりません。同じ要素内で複数回一致する場合は要素を分けて再採取します。
- `evidenceOk` は根拠照合の成否、`reportStatus` は既存レポートの判定です。根拠が合っている指摘を含む `FAIL` レポートでも根拠照合の終了値は 0。逆に `PASS`・指摘ゼロでも採取漏れや根拠不明なら終了値は 1。該当指摘なしは `quoteCheck: not_applicable` です。
- ここでの「収集済み」は**用意した状態一覧に対する宣言と固定ファイルの確認**です。コード・画像・DOMからの自動採取、実際の可視性や網羅性の証明、操作・読み上げ検査、自動削除、公開可否の判断はしません。求人応募や予約などの確定・再試行は実機／ステージングで別に確認します。

未採取の状態は対象一覧から消さず、そのまま `not_collected`／`unknown` として残します。`quotesOk` は各指摘の引用の一致だけを表し、指摘がない場合は `null` です。採取範囲の成否は `coverageComplete` を見てください。

モデルの監査入力にも、採取側と同じ安定IDをテキストに添えます。同一要素の表示文言と読み上げラベルは、例として `submit-text` と `submit-a11y` のように別IDにします。

PRで両方を要求する場合、根拠照合の終了0と、必要なレビュー判定（少なくとも `reportStatus: PASS`）を別条件にします。根拠照合だけで公開可否を決めません。
