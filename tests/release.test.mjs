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
test('公開候補に内部ログ・認証情報・ローカルパスを含めない',()=>{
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
