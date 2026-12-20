'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const M=require('../assets/review-template-model.js');
const originalAPI={...M},UI=require('../assets/review-template.js');
const root=path.resolve(__dirname,'..'),read=file=>fs.readFileSync(path.join(root,file),'utf8');
const source={html:read('review-template.html'),js:read('assets/review-template.js'),css:read('assets/review-template.css'),model:read('assets/review-template-model.js')};
const clone=value=>JSON.parse(JSON.stringify(value));
function entry(overrides={}){
  return {archivedAt:'2026-12-10T00:00:00Z',record:{schema:'trade-review',version:2,tradeId:'HISTORY-ONE',values:{tradeId:'HISTORY-ONE',thesis:'原始理由'},targets:[],riskLegs:[],events:[],...overrides}};
}
test('requiring the UI adds pure helpers while preserving every existing model export',()=>{
  for(const [key,value]of Object.entries(originalAPI))assert.equal(UI[key],value,key);
  assert.equal(typeof UI.compactHistory,'function');assert.equal(typeof UI.issueLevel,'function');
});
test('history ignores timestamp and research refreshes, keeps the newest archive and does not mutate inputs',()=>{
  const first=entry({updatedAt:'2026-12-09T00:00:00Z',research:{actual:{mfe:{value:1}}}}),last=clone(first);
  last.archivedAt='2026-12-11T00:00:00Z';last.record.updatedAt='2026-12-11T00:00:00Z';last.record.research={actual:{mfe:{value:2}}};
  const history=[last,first],before=clone(history),result=UI.compactHistory(history);
  assert.equal(result.length,1);assert.deepEqual(result[0],last);assert.deepEqual(history,before);
});
test('different review reasons, psychology and event decisions remain distinct versions',()=>{
  const original=entry(),changed=clone(original);changed.record.values.thesis='新的明确理由';changed.record.values.psychology=['害怕少赚'];
  const event=clone(original);event.record.events=[{id:'exit',reason:'反向力度防御',intentionalRemainder:'yes'}];
  assert.equal(UI.compactHistory([original,changed,event]).length,3);
});
test('history deduplication preserves unknown extensions, provenance and explicit cleared values',()=>{
  for(const change of [r=>r.extensions={userRule:'仅此版本'},r=>r.provenance={userEditedKeys:['thesis']},r=>r.values.additionalNote=null,r=>r.values.additionalNote='',r=>r.values.additionalNote=[],r=>r.extensions={updatedAt:'用户扩展的原值',research:'用户扩展的研究说明'}]){
    const first=entry(),second=clone(first);change(second.record);
    assert.equal(UI.compactHistory([first,second]).length,2,JSON.stringify(second.record));
  }
});
test('history keeps at most forty newest distinct reviews and honors a smaller explicit limit',()=>{
  const history=Array.from({length:47},(_,index)=>{const x=entry();x.archivedAt=new Date(Date.UTC(2026,11,1,0,index)).toISOString();x.record.values.thesis=String(index);return x;});
  const before=clone(history),out=UI.compactHistory(history);
  assert.equal(out.length,40);assert.deepEqual(out.map(x=>x.record.values.thesis),history.slice(7).map(x=>x.record.values.thesis));
  assert.equal(UI.compactHistory(history,3).length,3);assert.deepEqual(history,before);
});
test('malformed history is rejected instead of silently becoming an empty review',()=>{
  for(const bad of [null,{},'[]',[null],[{}],[{record:null}],[{record:'text'}],[{record:[]}],[{record:{}}],[{record:{schema:'trade-review',version:999,values:{}}}],[{record:{schema:'trade-review-import-library',version:2,records:[]}}]])assert.throws(()=>UI.compactHistory(bad),undefined,JSON.stringify(bad));
});
test('valid legacy drafts are checked without rewriting their stored schema or source values',()=>{
  const old={archivedAt:'2026-12-10T00:00:00Z',record:{version:1,entry:'792.990000',initialSL:'780',psychology:['害怕少赚'],customOriginal:null}};
  const before=clone(old),out=UI.compactHistory([old]);assert.deepEqual(out,[before]);assert.deepEqual(old,before);assert.equal(out[0].record.version,1);
});
test('source notes are informational while direction, chronological and position conflicts remain warnings',()=>{
  const r=M.normalize({version:2,values:{direction:'Long',entry:'100',initialSL:'110',slEvidence:'user',quality:'Good Win',status:'closed',quantity:'1',entryTime:'2026-12-10T12:00:00',exitTime:'2026-12-10T11:00:00'},events:[{kind:'exit',quantity:'2',executionTime:'2026-12-10T13:00:00'}]});
  const messages=M.validate(r),get=pattern=>{const message=messages.find(x=>pattern.test(x));assert.ok(message,String(pattern));return UI.issueLevel(message);};
  assert.equal(get(/SL 来源为用户/),'info');assert.equal(get(/人工评级缺少依据/),'info');
  assert.equal(get(/SL 方向/),'warning');assert.equal(get(/清仓时间早于/),'warning');assert.equal(get(/超出剩余仓位/),'warning');
});
test('all existing static form fields and model definitions remain present or generated',()=>{
  const staticNames=new Set([...source.html.matchAll(/<(?:input|select|textarea)\b[^>]*\bname="([^"]+)"/g)].map(x=>x[1]));
  const mounts=(source.js.match(/^\s*mount\([^\n]+$/gm)||[]).join('\n');
  assert.ok(mounts);const generated=[];
  const labels=source.js.slice(source.js.indexOf('  const PLAIN_ENTRY_MODELS'),source.js.indexOf('  const CORE_SIGNALS'));
  vm.runInNewContext(labels+mounts,{M,INS:require('../assets/review-template-insights.js'),mount:(id,defs)=>{assert.ok(source.html.includes('id="'+id+'"'),id);generated.push(...defs.map(f=>f.name));}});
  const available=new Set([...staticNames,...generated]);
  const originalStatic='symbol customSymbol exchange instrumentType status direction entryTime exitTime plannedEntry entry initialSL initialTP slEvidence quantity entryComposition quantityUnit riskAmount planTiming minRR planNotes poi htfBias thesis marketCondition orderType invalidation sweep displacement trigger structure required reviewModel confirmationMode htfTF ltfTF management strategyExitTime managementNotes exit actualR rBasis fees funding mfe mae equityPeakR adherence shouldTake quality mistake cause didWell nextAction'.split(' ');
  for(const name of [...originalStatic,...Object.values(M.FIELDS).flat().map(f=>f.name)])assert.ok(available.has(name),'missing field '+name);
});
test('no destructive compactForm rewrite or unbreakable whole print card is introduced',()=>{
  for(const [name,text]of Object.entries(source))assert.doesNotMatch(text,/compactForm/,name);
  for(const rule of source.css.matchAll(/([^{}]+)\{([^{}]*)\}/g))if(/(?:page-)?break-inside\s*:\s*avoid/.test(rule[2]))assert.doesNotMatch(rule[1],/(?:^|[\s,])\.(?:review-card|card-block)(?:[\s,:]|$)/);
});
test('empty or different-contract candle bundles cannot populate historical OHLC choices',()=>{
  const begin=source.js.indexOf('if(bundle && bundle.instrument'),end=source.js.indexOf('select.value=data',begin);
  assert.ok(begin>=0&&end>begin,'historical candle selection guard exists');const snippet=source.js.slice(begin,end);
  for(const bundle of [undefined,null,{}, {instrument:'WRONG',candles:[{time:'2026-12-10T00:00:00Z'}]},{instrument:'TEST'}]){
    const choices=[];vm.runInNewContext(snippet,{bundle,record:{values:{instrument:'TEST'}},M,select:{append:x=>choices.push(x)},Option:function(...args){return args;}});assert.deepEqual(choices,[]);
  }
  const choices=[];vm.runInNewContext(snippet,{bundle:{instrument:'TEST',candles:[{time:'2026-12-10T00:00:00Z'}]},record:{values:{instrument:'TEST'}},M,select:{append:x=>choices.push(x)},Option:function(...args){return args;}});assert.equal(choices.length,1);
});
