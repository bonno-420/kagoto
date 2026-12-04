import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, readdirSync} from 'node:fs';
import {join, dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {parseAuditText,validateReport} from '../strict/validate-output.mjs';
const root = dirname(dirname(fileURLToPath(import.meta.url)));
const read = p => readFileSync(join(root,p),'utf8');
test('厳格モードの架空の期待出力を三つとも検証',()=>{
  for (const name of ['positive','negative','progress']) {
    const r=validateReport(parseAuditText(read('strict/expected/'+name+'.json')));
    assert.equal(r.valid,true,JSON.stringify(r.errors));
  }
});
test('必要条件の保持と0件・取得エラーの区別を通常版で規定',()=>{
  const s=read('SKILL.md');
  for(const phrase of ['費用','期限','対象','送信の有無','0件と異常を混同しない','失敗を0件と断定しない']) assert.ok(s.includes(phrase),phrase);
});
test('壊れた監査結果は成功にしない',()=>{
  assert.throws(()=>parseAuditText('```json\n{}\n```'));
  assert.equal(validateReport({status:'PASS',summary:{critical_count:1,high_count:0,medium_count:0},violations:[]}).valid,false);
});
test('不明なrule_idは文字列の場合だけ値を1行で表示する', () => {
  const report = parseAuditText(read('strict/expected/negative.json'));
  const finding = report.violations[0];
  const message = 'violations[0] の rule_id が不明';
  for (const [ruleId, expected] of [
    ['R04_AI_CLICHE_ABSTRCT', `${message}: "R04_AI_CLICHE_ABSTRCT"`],
    ['', `${message}: ""`],
    [
      'bad\\id"\r\n\u0085\u2028\u2029\u202e',
      String.raw`${message}: "bad\\id\"\r\n\u0085\u2028\u2029\u202e"`,
    ],
    [null, message],
    [42, message],
    [[finding.rule_id], message],
    [{toString: null, valueOf: null}, message],
  ]) {
    finding.rule_id = ruleId;
    const result = validateReport(report);
    assert.equal(result.valid, false);
    assert.ok(result.errors.includes(expected), JSON.stringify(result.errors));
  }
});
test('公開物に禁止パス・既知の認証情報パターンを含めない',()=>{
  const walk=d=>readdirSync(d,{withFileTypes:true}).flatMap(e=>{
    if(e.name==='.git')return [];
    const p=join(d,e.name);return e.isDirectory()?walk(p):[p];
  });
  const bad=/(?:[A-Z]:\\Users\\|\/home\/|-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----|gh[pousr]_[A-Za-z0-9]{25,}|sk-[A-Za-z0-9_-]{24,})/i;
  for(const p of walk(root)){
    assert.doesNotMatch(p, /[\\/](?:runs|evaluation|baseline|node_modules)[\\/]|[\\/]\.env(?:\.|$)/);
    if(p===fileURLToPath(import.meta.url)) continue;
    assert.doesNotMatch(readFileSync(p,'utf8'),bad,p);
  }
});

test('厳格モードで未送信の説明を削除対象にしない',()=>{
  const strict=read('strict/SKILL.md');
  const rule=strict.split('### R01_DEFENSIVE_DISCLAIMER')[1].split('### R02_EMPTY_STATE_EXCUSE')[0];
  assert.match(rule,/R01の対象外[^\n]*この画面ではまだ送信されません/);
  assert.doesNotMatch(rule,/残さない[^\n]*この画面ではまだ送信されません/);
  const fixture=read('strict/fixtures/negative.html');
  const report=parseAuditText(read('strict/expected/negative.json'));
  assert.ok(report.violations.some(v=>v.rule_id==='R01_DEFENSIVE_DISCLAIMER'));
  for(const text of ['検索結果は0件です。','この画面ではまだ送信されません。']){
    assert.ok(fixture.includes(text));
    assert.ok(!report.violations.some(v=>v.exact_text.includes(text)||text.includes(v.exact_text)));
  }
});
