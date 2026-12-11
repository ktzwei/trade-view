'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const M=require('../assets/review-template-model'),E=require('../assets/review-template-engine');
const start=Date.parse('2026-12-07T00:00:00Z');
const clone=x=>JSON.parse(JSON.stringify(x));
function fixture(){
 const r=M.normalize({schema:'trade-review',version:2,tradeId:'AUTO-ONE',values:{tradeId:'AUTO-ONE',instrument:'TEST-USDT-SWAP',symbol:'TEST/USDT',exchange:'OKX',direction:'Long',entry:'100',initialSL:'90',initialTP:'130',slEvidence:'user',tpEvidence:'user',quantity:'10',quantityEvidence:'fills',pointValue:'1',contractEvidence:'metadata',contractType:'linear',entryComposition:'single',entryTime:M.bjTime(start),exitTime:M.bjTime(start+180000),status:'closed',fees:'-2',funding:null,grossPnl:'150',rBasis:'After Fees Before Funding'},events:[{id:'exit',kind:'exit',executionTime:M.bjTime(start+180000),price:'115',quantity:'10'}],provenance:{fills:[{billId:'1',ordId:'entry',role:'entry',executionTimeMs:start,fillPx:'100',allocated_size:'10',fee:'-1',fillPnl:'0'},{billId:'2',ordId:'exit',role:'exit',executionTimeMs:start+180000,fillPx:'115',allocated_size:'10',fee:'-1',fillPnl:'150'}]},extensions:{contractMetadata:{lotSz:'1'}}});
 const priceRows=[[start,100,110,98,108,60000],[start+60000,108,125,105,120,60000],[start+120000,120,122,114,115,60000]];
 return {r,market:{schema:'trade-review-market',version:1,exchange:'OKX',instrument:'TEST-USDT-SWAP',asofMs:start+180000,priceRows,markRows:clone(priceRows)}};
}
const dirty=(record)=>Object.entries(E.windowStates(record)).filter(([,x])=>x.state!=='current').map(([k])=>k);
test('automatic A/B/C calculation preserves independent price and real-size cost results',()=>{
 const {r,market}=fixture(),out=E.recalculate(r,market),s=out.research;
 assert.equal(s.actual.mfe.value,2.5);assert.equal(s.actual.mae.value,.2);
 assert.equal(s.actual.touches['0.5'],true);assert.equal(s.actual.touches['2.5'],true);
 assert.equal(s.account.grossR,1.5);assert.equal(s.account.afterFeesR,1.48);assert.equal(s.account.netR,null);
 assert.ok(s.account.peak.lower<2.5);assert.equal(s.simulation.outcome,'observing');assert.equal(s.simulation.touchStates['4'],'not_applicable');
 assert.deepEqual(dirty(out),[]);assert.deepEqual(out.research.updatedWindows,['actual','simulation','account']);
});
test('changing TP invalidates and recomputes only the plan simulation',()=>{
 const {r,market}=fixture(),out=E.recalculate(r,market);out.values.initialTP='120';
 assert.deepEqual(dirty(out),['simulation']);const next=E.recalculate(out,market);
 assert.deepEqual(next.research.updatedWindows,['simulation']);assert.deepEqual(next.research.actual,out.research.actual);assert.deepEqual(next.research.account,out.research.account);
});
test('fees invalidate only account metrics; actual price extrema remain current',()=>{
 const {r,market}=fixture(),out=E.recalculate(r,market);out.values.fees='-4';assert.deepEqual(dirty(out),['account']);
 assert.ok(M.summary(out).research.actual);assert.equal(M.summary(out).research.account,undefined);
});
test('strategy end changes actual and account windows but not original-plan simulation',()=>{
 const {r,market}=fixture(),out=E.recalculate(r,market);out.values.strategyExitTime=M.bjTime(start+120000);
 assert.deepEqual(dirty(out),['actual','account']);
});
test('SL changes R denominators in all windows',()=>{
 const {r,market}=fixture(),out=E.recalculate(r,market);out.values.initialSL='95';assert.deepEqual(dirty(out),['actual','simulation','account']);
});
test('identities, direction, fill changes and costs are actual dependencies',()=>{
 const {r,market}=fixture(),out=E.recalculate(r,market);
 for(const key of ['direction','instrument','exchange','entry','entryTime']){const x=clone(out);x.values[key]=key==='entry'?'101':key==='entryTime'?M.bjTime(start+1000):'changed';assert.equal(dirty(x).length,3,key);}
 const x=clone(out);x.provenance.fills[0].fee='-2';assert.deepEqual(dirty(x),['account']);
});
test('same-candle SL and TP order is unknown, never selected by final profit',()=>{
 const {r,market}=fixture();r.values.initialTP='110';market.priceRows=[[start,100,115,85,105,60000]];market.asofMs=start+60000;
 const result=E.simulate(r,market.priceRows,market.asofMs);assert.equal(result.grossR,null);assert.equal(result.reason,'same_candle_sl_tp_order_unknown');
});
test('finer candles resolve ambiguous coarse ordering when evidence exists',()=>{
 const {r}=fixture();r.values.initialTP='110';
 const rows=[[start,100,111,99,110,1000],[start+1000,110,112,85,90,1000]];
 const result=E.simulate(r,rows,start+2000);assert.equal(result.outcome,'tp');assert.equal(result.grossR,1);
});
test('incomplete actual history never confirms non-hit or invents zero MFE',()=>{
 const {r,market}=fixture(),rows=[market.priceRows[0]];const a=E.excursion(rows,start,start+180000,100,90,'Long');
 assert.equal(a.mfe.state,'interval');assert.equal(a.mfe.upper,null);assert.equal(a.touches['2'],null);assert.equal(a.completeness,'incomplete');
});
test('boundary extrema remain intervals',()=>{
 const {market}=fixture(),a=E.excursion(market.priceRows,start+1000,start+120000,100,90,'Long');
 assert.equal(a.mae.state,'interval');assert.equal(a.mae.lower,0);assert.equal(a.mae.upper,.2);
});
test('partial sizing respects contract lots and never changes trading rules',()=>{
 const {r,market}=fixture();r.values.quantity='6';const out=E.simulate(r,market.priceRows,market.asofMs,{targetR:2,fraction:.4});
 assert.equal(out.partialFraction,1/3);assert.equal(out.fills[0].kind,'partial');
 assert.equal(r.values.quality,undefined);
});
test('reimports deduplicate by trade ID and preserve subjective notes and management reasons',()=>{
 const {r}=fixture(),incoming=clone(r);r.values.thesis='my reason';r.values.psychology=['害怕少赚'];r.events[0].reason='主动锁定利润';incoming.values.exit='116';
 const merged=E.mergeRecord(r,incoming);assert.equal(merged.values.thesis,'my reason');assert.deepEqual(merged.values.psychology,['害怕少赚']);assert.equal(merged.events[0].reason,'主动锁定利润');assert.equal(merged.values.exit,'116');
 assert.equal(E.uniqueRecords([r,incoming]).length,1);
});
test('operation residue shortens strategy observation without dropping final execution costs',()=>{
 const {r,market}=fixture();r.events=[{id:'main',kind:'exit',executionTime:M.bjTime(start+120000),price:'120',quantity:'9'},{id:'cleanup',kind:'exit',reason:'操作残余清理',executionTime:M.bjTime(start+180000),price:'115',quantity:'1'}];
 assert.equal(E.strategyEnd(r,market.asofMs),start+120000);const out=E.recalculate(r,market);assert.equal(out.research.account.afterFeesR,1.48);
});
test('POI observed attention and objectively counted retests remain separate',()=>{
 const {r,market}=fixture();Object.assign(r.values,{poiLow:'106',poiHigh:'109',poiFormedTime:M.bjTime(start),entryTime:M.bjTime(start+180000),poiTouches:'当时未关注'});
 const result=E.poiTouches(r,market.priceRows);assert.equal(result.count,1);assert.equal(r.values.poiTouches,'当时未关注');
});
test('POI formation after entry and incomplete FVG evidence cannot produce a count',()=>{
 const {r,market}=fixture();r.values.poiLow='99';r.values.poiHigh='101';r.values.poiFormedTime=M.bjTime(start+1000);
 assert.equal(E.poiTouches(r,market.priceRows).state,'unknown');
 assert.throws(()=>E.setPoiFromCandle(r,{time:start,durationMs:60000,confirmed:true,low:98,high:110},market.priceRows,'FVG'),/开仓前/);
});
test('unconfirmed, future, wrong-direction or reversed references are not trusted',()=>{
 const {r,market}=fixture();r.events[0].forwardTime=M.bjTime(start+60000);r.events[0].reverseTime=M.bjTime(start);r.events[0].candleTF='1m';
 const effect=E.management(r,market)[0];assert.equal(effect.reference,null);assert.ok(effect.researchWarnings.some(x=>x.includes('早于')));
});
test('signal R, execution R and delay are derived from separate event facts',()=>{
 const {r,market}=fixture();r.events[0].signalTime=M.bjTime(start+120000);
 const e=E.management(r,market)[0];assert.equal(e.signalR,2);assert.equal(e.executionR,1.5);assert.equal(e.delayMs,60000);assert.equal(e.rChange,-.5);
});
test('invalid OHLC and wrong-contract data fail without mutating the source record',()=>{
 const {r,market}=fixture(),before=clone(r);market.instrument='WRONG-USDT-SWAP';assert.throws(()=>E.recalculate(r,market),/合约/);assert.deepEqual(r,before);
 assert.throws(()=>E.validRows([[start,100,90,95,105,60000]]),/OHLC/);
});
test('ATR requires past complete candles and never reads forward',()=>{
 const {market}=fixture();assert.equal(E.atr(market.priceRows,start,'1m',2),null);
 assert.equal(E.atr(market.priceRows,start+180000,'1m',2),(20+8)/2);
});
