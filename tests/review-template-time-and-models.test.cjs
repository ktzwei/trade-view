'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const M=require('../assets/review-template-model.js'),E=require('../assets/review-template-engine.js');

test('human times remove the separator, convert offset times to Beijing, and retain unknown values',()=>{
  assert.equal(M.displayTime('2026-12-07T11:29:51'),'2026-12-07 11:29:51');
  assert.equal(M.displayTime('2026-12-07T03:29:51Z'),'2026-12-07 11:29:51');
  assert.equal(M.displayTime('2026-12-07T11:29:51+08:00'),'2026-12-07 11:29:51');
  assert.equal(M.displayTime('2026-12-07T03:29:51+0000'),'2026-12-07 11:29:51');
  assert.equal(M.displayTime('2026-12-07 11:29:51'),'2026-12-07 11:29:51');
  assert.equal(M.displayTime(Date.UTC(2026,11,7,3,29,51)),'2026-12-07 11:29:51');
  for(const value of [null,undefined,''])assert.equal(M.displayTime(value),'未知');
});

test('copying readable event, leg and trade times does not rewrite raw V2 data or provenance',()=>{
  const r=M.normalize({schema:'trade-review',version:2,tradeId:'TIME-COMPAT',values:{entryTime:'2026-12-07T10:00:00',exitTime:'2026-12-07T11:00:00',strategyExitTime:'2026-12-07T11:00:00',reviewModel:'HTF POI',entryModel:'Reaction + Pullback'},riskLegs:[{id:'leg',time:'2026-12-07T10:00:00'}],events:[{id:'exit',kind:'exit',signalTime:'2026-12-07T10:30:00',executionTime:'2026-12-07T11:00:00',forwardTime:'2026-12-07T09:00:00',reverseTime:'2026-12-07T10:00:00'}],extensions:{originalTime:'2026-12-07T10:00:00'}});
  const before=JSON.stringify(r),text=M.recordText(r),readable=text.split('\n').filter(line=>/【(?:entryTime|exitTime|strategyExitTime|建仓风险|管理事件)/.test(line)).join('\n');
  assert.match(readable,/2026-12-07 10:00:00/);assert.doesNotMatch(readable,/\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/);
  assert.equal(JSON.stringify(r),before);assert.equal(r.extensions.originalTime,'2026-12-07T10:00:00');
});

test('strategy classification stays independent of execution method, order type and price reference after feed refresh',()=>{
  const prior=M.normalize({version:2,tradeId:'MODEL-COMPAT',values:{reviewModel:'ICT 2022',entryModel:'Reaction + Pullback',orderType:'Limit',entryLocation:['信号K线最高点']},provenance:{userEditedKeys:['reviewModel','entryModel','entryLocation']}});
  const refreshed=M.normalize({version:2,tradeId:'MODEL-COMPAT',values:{entry:'82.90',orderType:'Limit'}}),result=E.mergeRecord(prior,refreshed);
  assert.equal(result.values.reviewModel,'ICT 2022');assert.equal(result.values.entryModel,'Reaction + Pullback');assert.equal(result.values.orderType,'Limit');assert.deepEqual(result.values.entryLocation,['信号K线最高点']);
  assert.equal(M.normalize(JSON.parse(JSON.stringify(result))).values.reviewModel,'ICT 2022');
});

test('old and unknown strategy names are preserved without inferring a named ICT setup',()=>{
  for(const reviewModel of ['HTF POI','LTF Confirmation','我的旧模型','']){
    const r=M.normalize({version:2,tradeId:'OLD-MODEL',values:{reviewModel,entryModel:'Structure Confirmation'}});
    assert.equal(r.values.reviewModel,reviewModel);assert.equal(r.values.entryModel,'Structure Confirmation');
  }
  const r=M.normalize({version:2,values:{entryModel:'Structure Confirmation'}});
  assert.ok(!r.values.reviewModel);assert.equal(new Set(M.ICT_SETUPS.map(([key])=>key)).size,M.ICT_SETUPS.length);
});
