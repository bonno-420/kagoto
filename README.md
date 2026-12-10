# Kagoto

求人・予約・申請など、日本語のWeb画面を公開する前に、使う人の目線で点検するAIスキルです。

- **探している情報にたどり着けるか。** 一覧を絞り込んで詳細を開き、戻っても条件が残るか。ボタンの名前と、押した先の画面が合っているか。
- **読んで次の行動を決められるか。** 料金・期限・対象が分かるか。ボタンを押すと送信されるのか、それとも確認画面に進むだけなのか。

たとえば「下のボタンから次へ進めます」は、ボタンを見れば分かります。一方、「この画面ではまだ送信されません」は、押すかどうかの判断に関わるので残します。

## 使ってみる

[SKILL.md](SKILL.md) と、点検したい画面のURL・画像・HTMLなどをAIに渡します。最初は[架空の申請画面](tests/fixtures/site/application/index.html)で試せます。文言だけを見るならHTMLをAIに渡し、ボタンの動きも見るなら[リポジトリをダウンロード](https://github.com/bonno-420/kagoto/archive/refs/tags/v0.1.4.zip)して、手元で `tests/fixtures/site/application/index.html` を開いてください。

~~~text
Kagotoでこの申請画面を見てください。
初めて申し込む人が、締切と必要書類を見つけられるか。
「確認画面へ」を押すと、ここで送信されるのか、
次の画面で確認するだけなのかを判断できるか。
~~~

URLをブラウザで開けるなら、PCとスマホの幅で実際に操作します。画像からは見えている文言や見切れを、HTMLからは文言や構造を確認できます。実際に押した結果や、表示を見ていない画面幅は「未確認」として報告します。

結果には、問題のある箇所、そう判断した根拠、修正案、残すべき情報が返ります。Kagotoが画面を書き換えたり、フォームを送信したりすることはありません。

[詳しい使い方・インストール](docs/getting-started.md) · [検証ケース](tests/cases.md)

## 指摘をJSONで受け取る

通常は人が読む形で報告します。[厳格モード](strict/SKILL.md)では、R01〜R08の指摘を[JSONスキーマ](strict/schema.json)に沿って返します。対象はHTML・JSX・TSX・Markdown・JSONに含まれる、ユーザーに表示される文言です。

1. `node strict/preflight.mjs 対象ファイル` で入力を確認します。`BLOCKED` が出たら、入力を直してから進みます。
2. [SKILL.md](SKILL.md) と [strict/SKILL.md](strict/SKILL.md) をAIに渡し、結果を `report.json` に保存します。
3. `node strict/validate-output.mjs report.json` で、形式と件数の整合を確認します。`valid: true` は報告形式が正しいという意味で、監査結果の `status: FAIL` と両立します。`status: PASS` でもHIGH・MEDIUMの指摘は残ります。指摘の内容は元の画面と照らし合わせてください。

通常モードでは、見れば分かる操作説明は参考の指摘です。厳格モードでは、公開前に余計な説明を残さないため、R03として1件でもあれば不合格にします。画面が操作できないという意味ではありません。送信の有無や締切など、判断に必要な情報はどちらでも残します。

入力チェック、JSONの検証、同梱テストには Node.js 22 以降が必要です。パッケージのインストールは不要です。

## 指摘の引用を照合する（任意）

[根拠照合の使い方](strict/EVIDENCE.md)に沿って、採取した画面の文言と報告書を照合できます。指定した画面・要素に原文があるか、どの画面を採取できたかは別々に表示します。画面の自動採取や公開の可否判定はしません。

## 同梱のサンプルを検証する

次のコマンドはモデルを呼び出さないので、モデルのアカウントなしで試せます。

~~~sh
node strict/preflight.mjs strict/fixtures/positive.html
node strict/validate-output.mjs strict/expected/positive.json
node --test tests/release.test.mjs
node strict/test.mjs
~~~

モデルの出力を試すときは、先に結果を受け取ってから[期待する指摘](tests/expected.md)と照らし合わせます。

## ライセンス

[MIT](LICENSE) · [変更履歴](CHANGELOG.md)
