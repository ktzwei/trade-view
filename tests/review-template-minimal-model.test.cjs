'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const M = require('../assets/review-template-model.js');

function record(quantity='0.07') {
  return M.normalize({schema:'trade-review',version:2,tradeId:'minimal-model',values:{
    tradeId:'minimal-model',status:'closed',symbol:'BTC/USD',instrument:'BTC-USD-SWAP',quantity,
    entryTime:'2026-12-07T10:00:00',exitTime:'2026-12-07T13:00:00',
  },events:[],research:{basis:{}}});
}

test('subtraction dust becomes zero without changing source quantities or percentages', () => {
  const r=record();
  r.events=['0.01','0.01','0.05'].map((quantity,i)=>({id:String(i),kind:'exit',quantity,executionTime:`2026-12-07T1${i+1}:00:00`}));
  const before=JSON.stringify(r),stats=M.eventStats(r);
  assert.equal(stats.at(-1).remaining,0);
  assert.ok(Math.abs(stats.at(-1).initialPercent-500/7)<1e-10);
  assert.equal(JSON.stringify(r),before);
  assert.equal(M.validate(r).some(x=>x.includes('事件仍有剩余仓位')),false);
});

test('the epsilon does not hide real remaining positions or turn unknown quantity into zero', () => {
  const r=record('0.000000002');
  r.events=[{kind:'exit',quantity:'0.000000001',executionTime:'2026-12-07T11:00:00'}];
  assert.equal(M.eventStats(r)[0].remaining,1e-9);
  assert.equal(M.validate(r).some(x=>x.includes('事件仍有剩余仓位')),false);
  r.values.quantity='0.000000003';
  assert.ok(M.eventStats(r)[0].remaining>1e-9);
  assert.ok(M.validate(r).some(x=>x.includes('事件仍有剩余仓位')));
  r.values.quantity=null;
  assert.equal(M.eventStats(r)[0].remaining,null);
});

test('symbol validation and stale checks share generic instrument normalization', () => {
  for(const [instrument,symbol] of [['BTC-USD-SWAP','BTC/USD'],['ETH-USDC-SWAP','ETH/USDC'],['BTC-USDT-SWAP','BTCUSDT']]){
    const r=record();Object.assign(r.values,{instrument,symbol});
    assert.equal(M.validate(r).some(x=>x.includes('展示品种')),false);
    assert.equal(M.staleResearch(r),false);
  }
  const r=record();r.values.symbol='ETH/USD';
  assert.ok(M.validate(r).some(x=>x.includes('展示品种')));
  assert.equal(M.staleResearch(r),true);
  r.values.symbol='other';r.values.customSymbol='BTC/USD';
  assert.equal(M.staleResearch(r),false);
});

test('compact R/percentage helpers use at most two decimals and never manufacture unknown zero', () => {
  assert.equal(M.displayNumber(1.234567),'1.23');
  assert.equal(M.rText(-1.234567),'-1.23R');
  assert.equal(M.percentText(16/18*100),'88.89%');
  assert.equal(M.rText(-.001),'0R');
  assert.equal(M.percentText(0),'0%');
  for(const value of [null,undefined,'','bad',false]){
    assert.equal(M.displayNumber(value),'未记录');
    assert.equal(M.rText(value),'未记录');
    assert.equal(M.percentText(value),'未记录');
  }
});

test('compact prices retain small-price significance while legacy formatters remain unchanged', () => {
  assert.equal(M.fmt(1.234567),'1.23457');
  assert.equal(M.priceText('0.0000123456789'),'0.0000123456789');
  assert.equal(M.priceDisplayText('792.99123'),'792.99');
  assert.equal(M.priceDisplayText('0.0000123456789'),'0.0000123457');
  assert.notEqual(M.priceDisplayText('0.0000000123456789'),'0');
});

test('equal interval bounds display once and rounded unequal bounds retain uncertainty', () => {
  const equal={state:'interval',value:null,lower:2,upper:2};
  assert.equal(M.metricText(equal),'2R');
  assert.equal(M.metricDisplayText(equal),'2R');
  const bounded={state:'interval',value:null,lower:.20001,upper:.20002};
  assert.match(M.metricDisplayText(bounded),/区间/);
  assert.equal(M.metricDisplayText({state:'unknown',lower:2,upper:2}),'未知');
  assert.equal(M.metricDisplayText({state:'exact',value:1.234567}),'1.23R');
});

test('display operations preserve original JSON values, sources, and interval precision', () => {
  const r=record();r.values.actualR='0.17363240954580436';
  r.extensions.precision={rawPrice:'792.9912300',rawPercent:'88.88888888888889'};
  const before=JSON.stringify(r);
  M.rText(r.values.actualR);M.percentText(r.extensions.precision.rawPercent);M.priceDisplayText(r.extensions.precision.rawPrice);
  M.metricDisplayText({state:'interval',lower:1.001,upper:1.009});
  assert.equal(JSON.stringify(r),before);
});

test('every copied historical record can still normalize and validate without mutation or exception', () => {
  const feed=JSON.parse(fs.readFileSync(path.join(__dirname,'../data/review-imports-v2.json'),'utf8'));
  assert.ok(feed.records.length>=57);
  for(const raw of feed.records){
    const before=JSON.stringify(raw),r=M.normalize(raw);
    assert.doesNotThrow(()=>M.validate(r),raw.tradeId);
    assert.equal(JSON.stringify(raw),before,raw.tradeId);
  }
});
