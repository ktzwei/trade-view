'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const M=require('../assets/review-template-model.js'),E=require('../assets/review-template-engine.js');
const normalize=values=>M.normalize({schema:'trade-review',version:2,tradeId:'ENTRY-COMBINATION',values});

test('reading legacy choices does not rewrite them or infer a personal workflow from an entry method',()=>{
  const record=normalize({entryModel:'Reaction + Pullback',reviewModel:'OTE'}),before=JSON.stringify(record);
  assert.deepEqual(M.entrySelections(record,'entryMethods'),['Reaction + Pullback']);
  assert.deepEqual(M.entrySelections(record,'reviewModels'),['OTE']);
  assert.equal(JSON.stringify(record),before);
  assert.deepEqual(M.entrySelections(normalize({entryModel:'Structure Confirmation'}),'reviewModels'),[]);
});

test('multiple workflows, execution steps and conditions survive JSON export and repeated feed merges',()=>{
  const prior=normalize({reviewModels:['Strict LTF Pullback','OTE'],entryMethods:['Structure Confirmation','Reaction + Pullback'],entryConditions:['Structure','Retest'],entryRuleNotes:'5分钟收盘确认后回踩FVG',reviewModel:'HTF POI',entryModel:'旧流程原值'});
  const feed=normalize({entry:'100',reviewModel:'LTF Confirmation',entryModel:'Other'});
  let result=M.normalize(JSON.parse(JSON.stringify(prior)));
  for(let i=0;i<2;i++)result=E.mergeRecord(result,feed);
  for(const key of ['reviewModels','entryMethods','entryConditions','entryRuleNotes'])assert.deepEqual(result.values[key],prior.values[key],key);
  assert.equal(result.values.reviewModel,'HTF POI');assert.equal(result.values.entryModel,'旧流程原值');
  assert.ok(result.provenance.reimportConflicts.some(x=>x.field==='reviewModel'));
});

test('clearing multi choices remains explicit after reimport and never falls back to a legacy scalar',()=>{
  for(const key of ['reviewModels','entryMethods','entryConditions']){
    const prior=normalize({[key]:[],reviewModel:'HTF POI',entryModel:'Reaction + Pullback'});
    const result=E.mergeRecord(prior,normalize({[key]:['Other']}));
    assert.deepEqual(M.entrySelections(result,key),[]);assert.deepEqual(result.values[key],[]);
  }
});

test('unknown imported choices remain visible and raw source fields retain their original values',()=>{
  const record=normalize({reviewModels:['我的组合','OTE'],entryMethods:['自定义执行'],entryConditions:['自定义条件']});
  assert.equal(M.entryChoiceText('reviewModels',record.values.reviewModels),'我的组合 + OTE 深度回撤');
  const before=JSON.stringify(record),text=M.recordText(record);
  assert.match(text,/我的组合 \+ OTE 深度回撤/);assert.match(text,/自定义执行/);
  assert.equal(JSON.stringify(record),before);
});

test('entry classifications do not populate confirmation facts, quality, SL, targets or calculation dependencies',()=>{
  const original=normalize({entry:'100',initialSL:'90',direction:'Long'}),changed=normalize({...original.values,reviewModels:['ICT 2022','Strong Candle + HH'],entryMethods:['Structure Confirmation'],entryConditions:['Sweep','Structure']});
  for(const key of ['sweep','displacement','structure','required','quality','initialTP'])assert.equal(changed.values[key],undefined,key);
  assert.equal(changed.values.initialSL,'90');assert.deepEqual(changed.targets,[]);
  assert.deepEqual(E.dependencies(original),E.dependencies(changed));
});

test('a blank legacy model stays absent in copied text and no model is promoted to a personal default',()=>{
  const text=M.recordText(normalize({reviewModel:null,entryModel:''}));
  assert.doesNotMatch(text,/【reviewModel】|【entryModel】/);
  const personal=M.PERSONAL_SETUPS.map(x=>x.value);
  for(const key of ['ICT 2022','Silver Bullet','Unicorn','MMXM','Turtle Soup'])assert.ok(!personal.includes(key));
});
