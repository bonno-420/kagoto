# Kagoto

日本語のWeb画面で、必要な情報にたどり着き、読んで次に何をするか決められるかを監査するスキルです。不要な説明は指摘しますが、締切・料金・対象条件などは削りません。

## まず試す

1. [SKILL.md](SKILL.md) と [架空の申込画面](tests/fixtures/site/application/index.html) を、使っているモデルに渡します。
2. 「初めて申し込む人が、申込期限と、ボタンを押したときに送信されるかを判断できるか見て」と依頼します。HTMLだけを渡した場合、実画面の表示や遷移は未確認のままです。
3. 結果を [検証ケース](tests/cases.md) と照らし合わせます。盲検で試す場合は、期待結果をモデルへ渡さないでください。

## JSONで監査する

通常版は人が読む監査結果を返します。厳格モードはR01〜R08の検出結果をJSONで返します。Node.js 22以降で実行できます。依存パッケージのインストールは不要です。

~~~sh
node strict/preflight.mjs strict/fixtures/positive.html
node strict/validate-output.mjs strict/expected/positive.json
node --test tests/release.test.mjs
node strict/test.mjs
~~~

最初のコマンドが `BLOCKED` なら監査を始めません。JSONを自分で生成する場合は [基本スキル](SKILL.md) と [厳格モード](strict/SKILL.md) をモデルに渡し、結果を `report.json` に保存して検証コマンドの引数に指定してください。既存の期待JSONの検証やテストにモデルアカウントは不要です。

## 確認できる範囲

監査結果は提案です。コードの修正、フォーム送信、サイト公開はしません。画像だけからリンク先を断定せず、テキストだけから余白や見切れを判定しません。JSONの検証は形式・件数などを見るもので、モデルの指摘内容が正しいことやモデル間の優劣は保証しません。

[詳しい使い方](docs/getting-started.md) · [JSONスキーマ](strict/schema.json) · [変更履歴](CHANGELOG.md)

## ライセンス

[MIT](LICENSE)
