'use strict';

// Independent domain acceptance examples. Run: node --test tests/review-template-v2.test.cjs
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const M = require('../assets/review-template-model.js');
const root = path.resolve(__dirname, '..');
const fixture = name => JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', `review-v2-${name}.json`), 'utf8'));
const copy = value => JSON.parse(JSON.stringify(value));
const cl = () => M.normalize(fixture('cl'));
const zec = () => M.normalize(fixture('zec'));
const close = (actual, expected, tolerance = 1e-10) => {
  assert.equal(typeof actual, 'number');
  assert.ok(Math.abs(actual - expected) <= tolerance, `${actual} != ${expected}`);
};
function synthetic(quantity = '10') {
  return M.normalize({schema: 'trade-review', version: 2, tradeId: 'synthetic', values: {
    tradeId: 'synthetic', status: 'open', direction: 'Long', entry: '100', initialSL: '90',
    slEvidence: 'user', entryComposition: 'single', quantity, quantityEvidence: 'fills',
    pointValue: '1', contractEvidence: 'metadata', contractType: 'linear',
    entryTime: '2026-12-07T10:00:00', funding: null, fees: '0',
  }, events: [], targets: [], riskLegs: []});
}

test('CL real executions: initial eighteen, subjective sixteen, intentional two, then final exit', () => {
  const r = cl(), [first, second] = M.eventStats(r);
  assert.equal(r.values.quantity, '18');
  assert.equal(r.values.positionRemainder, 'intentional');
  assert.equal(r.events[0].intentionalRemainder, 'yes');
  assert.equal(r.events[0].preplannedPercent, 'no');
  assert.equal(first.before, 18); assert.equal(first.remaining, 2);
  close(first.initialPercent, 16 / 18 * 100); close(first.remainingPercent, 16 / 18 * 100);
  assert.equal(second.before, 2); assert.equal(second.remaining, 0);
  close(second.initialPercent, 2 / 18 * 100); assert.equal(second.remainingPercent, 100);
  assert.equal(r.events[1].reason, '原始SL');
  assert.notEqual(r.events[1].reason, '操作残余清理');
  assert.equal(r.values.stopFillPrice, '81.12');
  assert.notEqual(r.values.stopFillPrice, r.values.initialSL);
});

test('CL strength is an approximate high-low comparison with an unknown denominator', () => {
  const r = cl(), e = r.events[0], result = M.strength(e);
  assert.equal(e.measure, 'range'); assert.equal(e.confirmation, '收盘确认');
  assert.equal(e.signalTime, null); assert.equal(e.forwardTime, null); assert.equal(e.reverseTime, null);
  assert.equal(result.state, 'interval-estimate');
  close(result.forwardPercent, 1.6); close(result.reversePercent, 2); close(result.ratio, 1.25);
  assert.equal(result.denominatorKnown, false);
  assert.ok(M.validate(r).some(w => w.includes('分母未记录')));
});

test('actual risk uses user-confirmed original SL, archived quantity and contract metadata', () => {
  const r = cl(), risk = M.risk(r);
  close(risk.distance, 1.47); close(risk.initialRisk, 2.646);
  assert.equal(r.values.slEvidence, 'user');
  assert.ok(M.validate(r).some(w => w.includes('不等同原始委托')));
});

test('missing planned entry never borrows actual entry for planned RR', () => {
  const r = zec();
  assert.equal(r.values.plannedEntry, null);
  const target = M.risk(r).targets[0];
  assert.equal(target.planned, null);
  close(target.actual, 140.01 / 12.99);
});

test('unknown funding leaves net R unknown even when a net label was selected', () => {
  const r = zec(); r.values.rBasis = 'Net Including Funding';
  const costs = M.cost(r);
  close(costs.beforeFunding, 0.1353291 / 0.7794);
  assert.equal(costs.net, null); assert.equal(costs.allCostsKnown, false);
  assert.equal(costs.basis, '成本未核实');
  assert.ok(M.validate(r).some(w => w.includes('不能称为') && w.includes('净 R')));
});

test('ZEC retains exact research MFE/MAE and after-fee-before-funding result', () => {
  const r = zec();
  close(r.research.actual.mfe.value, 4.828329484218629);
  close(r.research.actual.mae.value, 0.22940723633564405);
  close(Number(r.values.actualR), 0.17363240954580436);
  assert.equal(r.values.rBasis, 'After Fees Before Funding');
  close(M.cost(r).beforeFunding, 0.17363240954580436);
  assert.equal(M.cost(r).net, null);
  assert.notEqual(r.research.actual.endTime, r.research.simulation.endTime);
  assert.equal(r.research.simulation.outcome, 'sl');
});

test('ZEC warning time remains unknown and does not consume or imply an actual exit', () => {
  const r = zec(), warning = r.events.find(e => e.kind === 'warning');
  const exit = r.events.find(e => e.kind === 'exit');
  assert.equal(warning.signalTime, null); assert.equal(warning.executionTime, null);
  assert.equal(warning.quantity, null); assert.equal(warning.price, null);
  assert.equal(exit.executionTime, '2026-12-07T11:29:51');
  assert.equal(exit.signalTime, null); assert.equal(exit.quantity, '6');
  const stats = M.eventStats(r);
  assert.equal(stats[0].remaining, 6); assert.equal(stats[0].valid, false);
  assert.equal(stats[1].remaining, 0); assert.equal(stats[1].remainingPercent, 100);
});

test('ZEC psychology never derives a Good/Bad rating or reuses the old document grade', () => {
  const r = zec();
  assert.deepEqual(r.values.psychology, ['害怕少赚', '缺乏管理规则']);
  assert.equal(r.values.quality, null);
  M.summary(r); M.recordText(r, 'acceptance-test');
  assert.equal(r.values.quality, null);
});

test('numeric unknown, zero, signed cashflows and booleans remain distinct', () => {
  for (const value of [null, undefined, '', ' ', false, true, 'Infinity', 'NaN']) assert.equal(M.n(value), null);
  assert.equal(M.n(0), 0); assert.equal(M.n('0'), 0); assert.equal(M.n('-0.0476709'), -0.0476709);
  assert.equal(M.metric(0).state, 'exact'); assert.equal(M.metric(0).value, 0);
  assert.equal(M.metric().state, 'unknown');
});

test('V1 migration preserves source values, unknown fields, and the complete original draft', () => {
  const original = {version: 1, values: {symbol: 'CL/USDT', entry: '82.90', futureField: {x: null}}, custom: {keep: ['0', null]}};
  const untouched = copy(original), migrated = M.normalize(original);
  assert.equal(migrated.version, 2); assert.equal(migrated.values.entry, '82.90');
  assert.deepEqual(migrated.values.futureField, {x: null});
  assert.deepEqual(migrated.legacy.v1, original); assert.deepEqual(migrated.custom, original.custom);
  assert.deepEqual(original, untouched);
});

test('V2 JSON round trip retains unknown extensions, original strings, nulls, and false touches', () => {
  const original = zec();
  original.extensions.future = {decimal: '0.1000', empty: null, zero: 0, bool: false};
  original.values.extra = ['unknown-tag', null]; original.events[0].future = {time: null};
  original.someFutureTopLevel = {a: 1};
  const imported = M.normalize(JSON.parse(JSON.stringify(original)));
  assert.deepEqual(imported, original);
});

test('future versions and mismatched research IDs are rejected without mutating the draft', () => {
  assert.throws(() => M.normalize({schema: 'trade-review', version: 3, values: {entry: '100'}}), /版本/);
  const r = zec(), original = copy(r);
  assert.throws(() => M.mergeResearch(r, {tradeId: 'another-trade'}, r.tradeId), /Trade ID/);
  assert.throws(() => M.mergeResearch(r, {tradeId: r.tradeId}, 'another-trade'), /Trade ID/);
  assert.deepEqual(r, original);
  r.research.tradeId = 'another-trade';
  assert.deepEqual(M.summary(r).research, {});
});

test('interval research never becomes a midpoint and touch states are tri-state', () => {
  const r = zec(), interval = M.metric(null, 1.5, 2.5, 'bounded-source');
  assert.deepEqual(interval, {state: 'interval', value: null, lower: 1.5, upper: 2.5, source: 'bounded-source'});
  r.research.actual.mfe = interval;
  r.research.actual.touches = {'1': true, '2': null, '3': false};
  const preserved = M.normalize(JSON.parse(JSON.stringify(r))).research.actual;
  assert.equal(preserved.mfe.value, null); assert.match(M.metricText(preserved.mfe), /区间/);
  assert.deepEqual(preserved.touches, {'1': true, '2': null, '3': false});
});

test('historical OHLC fills explicitly unknown cells after the user selects both exact candle times', () => {
  const r = cl(), bundle = r.extensions.candles, [a, b] = bundle.candles;
  r.events[0].forwardTime = M.bjTime(a.time); r.events[0].reverseTime = M.bjTime(b.time);
  const original = copy(r), imported = M.applyCandles(r, bundle);
  assert.equal(imported.count, 2);
  for (const [prefix, candle] of [['forward', a], ['reverse', b]]) {
    for (const name of ['Open', 'High', 'Low', 'Close']) close(Number(imported.record.events[0][prefix + name]), Number(candle[name.toLowerCase()]));
  }
  assert.deepEqual(r, original);
  assert.equal(imported.record.events[0].signalTime, null, 'choosing an OHLC candle does not invent a signal time');
});

test('conflicting OHLC is retained and logged; unknown candle times never get guessed', () => {
  const r = cl(), bundle = r.extensions.candles;
  assert.equal(M.applyCandles(r, bundle).count, 0);
  r.events[0].forwardTime = M.bjTime(bundle.candles[0].time); r.events[0].forwardOpen = '999';
  const imported = M.applyCandles(r, bundle);
  assert.equal(imported.count, 0); assert.equal(imported.record.events[0].forwardOpen, '999');
  assert.equal(imported.record.provenance.candleConflicts[0].eventId, r.events[0].id);
});

test('unconfirmed candles are ignored and different contracts are rejected', () => {
  const r = cl(), bundle = copy(r.extensions.candles);
  r.events[0].forwardTime = M.bjTime(bundle.candles[0].time);
  bundle.candles[0].confirmed = false;
  assert.equal(M.applyCandles(r, bundle).count, 0);
  assert.throws(() => M.applyCandles(r, {...bundle, instrument: 'ZEC-USDT-SWAP'}), /合约/);
});

test('insufficient and unknown positions do not generate trustworthy exit percentages', () => {
  const r = synthetic('2');
  r.events = [{kind: 'exit', quantity: '3', executionTime: '2026-12-07T11:00:00'}];
  let stats = M.eventStats(r)[0];
  assert.equal(stats.valid, false); assert.equal(stats.remaining, null); assert.equal(stats.initialPercent, null);
  r.values.quantity = null; r.events[0].quantity = '1'; stats = M.eventStats(r)[0];
  assert.equal(stats.before, null); assert.equal(stats.remaining, null); assert.equal(stats.remainingPercent, null);
  r.values.quantity = '0'; assert.equal(M.eventStats(r)[0].valid, false);
});

test('chronological additions affect then-current size without redefining the initial position', () => {
  const r = synthetic('10');
  r.events = [{kind: 'add', quantity: '5', executionTime: '2026-12-07T11:00:00'},
    {kind: 'exit', quantity: '15', executionTime: '2026-12-07T12:00:00'}];
  const stats = M.eventStats(r);
  assert.equal(stats[0].remaining, 15); assert.equal(stats[1].before, 15); assert.equal(stats[1].remaining, 0);
  assert.equal(stats[1].initialPercent, 150); assert.equal(stats[1].remainingPercent, 100);
  r.events.reverse(); assert.equal(M.eventStats(r)[1].orderKnown, false);
});

test('an addition before the initial entry is invalid, not a historical position increase', () => {
  const r = synthetic();
  r.events = [{kind: 'add', quantity: '5', executionTime: '2026-12-07T09:00:00'}];
  assert.equal(M.eventStats(r)[0].valid, false);
  assert.ok(M.validate(r).some(w => w.includes('早于开仓') || w.includes('仓位顺序')));
});

test('multiple-entry risk is per evidenced leg and is never inferred from final quantity', () => {
  const r = synthetic(); r.values.entryComposition = 'multiple';
  r.riskLegs = [{entry: '100', sl: '90', quantity: '2', pointValue: '.5', evidence: 'user', quantityEvidence: 'fills', contractEvidence: 'metadata'},
    {entry: '110', sl: null, quantity: '3', pointValue: '.5', evidence: null, quantityEvidence: 'fills', contractEvidence: 'metadata'}];
  const risks = M.risk(r);
  assert.equal(risks.initialRisk, null); assert.deepEqual(risks.legs, [10, null]);
  r.riskLegs[0].sl = '120'; assert.equal(M.risk(r).legs[0], null);
});

test('multiple-entry cost uses first-leg 1R when initial SL is reliable', () => {
  const r = synthetic('10');
  Object.assign(r.values, {
    entryComposition: 'multiple',
    entry: '100',
    initialSL: '90',
    slEvidence: 'user',
    pointValue: '1',
    grossPnl: '205',
    fees: '-5',
    funding: '10',
    rBasis: 'Net Including Funding',
  });
  r.provenance = {
    funding: { allCostsKnown: true, status: 'verified', amount: '10', windowStartMs: 1, windowEndMs: 2, queryCoverage: { complete: true, startMs: 0, endMs: 3 }, billIds: ['b1'] },
    fundingBills: [{ billId: 'b1', type: '8', instId: r.values.instrument, ccy: 'USDT', pnl: '10' }],
  };
  const rk = M.risk(r);
  assert.equal(rk.initialRisk, null);
  assert.equal(rk.firstLegRisk, 100);
  const c = M.cost(r);
  assert.equal(c.riskBasis, 'first_leg');
  close(c.beforeFunding, 2);
  close(c.net, 2.1);

  r.values.slEvidence = 'estimate';
  assert.equal(M.risk(r).firstLegRisk, null);
  assert.equal(M.cost(r).beforeFunding, null);

  r.values.slEvidence = 'user';
  r.values.status = 'pending';
  assert.equal(M.risk(r).firstLegRisk, null);
  assert.equal(M.cost(r).beforeFunding, null);

  r.values.status = 'closed';
  r.values.contractType = 'inverse';
  assert.equal(M.risk(r).firstLegRisk, null);
  assert.equal(M.cost(r).beforeFunding, null);
});

test('guessed quantity or contract evidence cannot authorize a leg risk calculation', () => {
  const r = synthetic(); r.values.entryComposition = 'multiple';
  r.riskLegs = [{entry: '100', sl: '90', quantity: '2', pointValue: '.5', evidence: 'user', quantityEvidence: 'guess', contractEvidence: 'metadata'}];
  assert.equal(M.risk(r).legs[0], null);
  r.riskLegs[0].quantityEvidence = 'fills'; r.riskLegs[0].contractEvidence = 'guess';
  assert.equal(M.risk(r).legs[0], null);
});

test('inverse contracts never use the linear point-value formula for leg risks', () => {
  const r = synthetic(); r.values.entryComposition = 'multiple'; r.values.contractType = 'inverse';
  r.riskLegs = [{entry: '100', sl: '90', quantity: '2', pointValue: '.5', evidence: 'user', quantityEvidence: 'fills', contractEvidence: 'metadata'}];
  assert.equal(M.risk(r).initialRisk, null); assert.equal(M.risk(r).legs[0], null);
});

test('long/short targets require correct direction, reliable evidence, and a real fill', () => {
  const r = zec(); r.values.direction = 'Short'; r.values.entry = '100'; r.values.initialSL = '110';
  r.targets = [{price: '80', evidence: 'user'}];
  close(M.risk(r).targets[0].actual, 2);
  r.values.initialSL = '90'; assert.equal(M.risk(r).targets[0].actual, null);
  r.values.initialSL = '110'; r.values.slEvidence = 'estimate'; assert.equal(M.risk(r).targets[0].actual, null);
  r.values.slEvidence = 'user'; r.values.status = 'pending';
  assert.equal(M.risk(r).initialRisk, null); assert.equal(M.cost(r).beforeFunding, null);
  assert.equal(M.risk(r).targets[0].actual, null); assert.deepEqual(M.summary(r).research, {});
});

test('research basis reflects the old calculation rather than silently adopting a newly entered SL', () => {
  const r = cl();
  assert.equal(r.values.initialSL, '81.43'); assert.equal(r.research.basis.initialSL, null);
  assert.equal(r.research.actual.mfe.state, 'unknown'); assert.equal(r.research.actual.mae.state, 'unknown');
  assert.equal(r.research.actual.timeframe, '1m');
  const original = zec();
  assert.equal(original.research.basis.initialSL, original.values.initialSL);
  original.values.initialSL = '700';
  const summary = M.summary(original);
  assert.deepEqual(summary.research, {});
  assert.ok(summary.warnings.some(w => w.includes('回算') && /不同|过期|改变|不匹配|重新回算/.test(w)));
});

test('current import feed deduplicates episodes and retains sourced user amendments', () => {
  const library = JSON.parse(fs.readFileSync(path.join(root, 'data/review-imports-v2.json'), 'utf8'));
  assert.ok(library.records.length >= 54); assert.equal(new Set(library.records.map(r => r.tradeId)).size, library.records.length);
  for (const row of library.records) {assert.equal(row.tradeId, row.values.tradeId); assert.equal(row.tradeId, row.research.tradeId);}
  const historicalCL = library.records.find(r => r.tradeId === cl().tradeId);
  assert.equal(historicalCL.values.initialSL, '81.43'); assert.equal(historicalCL.provenance.userTask.source, 'user-task-2026-12-10');
  assert.equal(cl().research.basis.initialSL, null, 'the original acceptance source was not retroactively recalculated');
  assert.equal(cl().provenance.userTask.source, 'user-task-2026-12-10');
  assert.equal(zec().provenance.userTask.source, 'user-task-2026-12-10');
});

test('exact exchange fill time and record time are distinct while same-order exits are grouped', () => {
  const r = zec(), exits = r.provenance.fills.filter(f => f.role === 'exit');
  assert.equal(exits.length, 2); assert.ok(exits.every(f => f.fillTime === '1796614191186' && f.ts === '1796614191187'));
  const event = r.events.find(e => e.kind === 'exit');
  assert.equal(event.executionTimeMs, 1796614191186); assert.equal(event.fillBillIds.length, 2);
  close(Number(event.fees), -0.0238812);
});

test('CL/ZEC reference bundles contain complete, ordered, same-contract 1H bars only', () => {
  for (const [name, count] of [['cl', 23], ['zec', 15]]) {
    const r = fixture(name), bundle = r.extensions.candles;
    assert.equal(bundle.instrument, r.values.instrument); assert.equal(bundle.timeframe, '1H');
    assert.equal(bundle.candles.length, count); assert.deepEqual(bundle.excludedIncompleteHours, []);
    for (const [i, c] of bundle.candles.entries()) {
      assert.equal(c.confirmed, true); assert.equal(Date.parse(c.time) % 3600000, 0);
      assert.ok(Number(c.low) <= Math.min(Number(c.open), Number(c.close)));
      assert.ok(Number(c.high) >= Math.max(Number(c.open), Number(c.close)));
      if (i) assert.equal(Date.parse(c.time) - Date.parse(bundle.candles[i - 1].time), 3600000);
    }
    assert.ok(r.provenance.candleInputPaths.length > 0);
  }
});
