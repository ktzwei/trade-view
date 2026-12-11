'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const M = require('../assets/review-template-model.js');
const E = require('../assets/review-template-engine.js');
const start = Date.parse('2026-12-07T00:00:00Z');
function record() {
  return M.normalize({version: 2, tradeId: 'independent-math-audit', values: {
    tradeId: 'independent-math-audit', instrument: 'TEST-USDT-SWAP', exchange: 'OKX',
    direction: 'Long', entry: '100', initialSL: '90', initialTP: '130',
    slEvidence: 'user', tpEvidence: 'user', quantity: '10', quantityEvidence: 'fills',
    pointValue: '1', contractEvidence: 'metadata', contractType: 'linear',
    entryComposition: 'single', entryTime: M.bjTime(start), exitTime: M.bjTime(start + 120000), status: 'closed',
  }, extensions: {contractMetadata: {lotSz: '1'}}});
}
test('partial-exit simulation cannot value the pre-trim size at a high beyond its guaranteed trim', () => {
  const r = record();
  const rows = [[start, 100, 125, 100, 120, 60000], [start + 60000, 120, 120, 90, 90, 60000]];
  const result = E.simulate(r, rows, start + 120000, {targetR: 1.5, fraction: .4});
  // Price must pass 115 and execute 40% before reaching 125.
  // Thus max equity = .4*1.5R + .6*2.5R = 2.1R, not 2.5R.
  assert.equal(result.equityPeak.state, 'exact');
  assert.ok(Math.abs(result.equityPeak.value - 2.1) < 1e-10);
  assert.ok(Math.abs(result.giveback.value - 2.1) < 1e-10);
});
test('negative terminal equity uses all interval-ratio corners for profit retention', () => {
  const r = record();
  Object.assign(r.values, {quantity: '1', status: 'open', strategyExitTime: M.bjTime(start + 150000)});
  r.provenance.fills = [
    {billId: '1', role: 'entry', executionTimeMs: start, fillPx: '100', allocated_size: '1', fee: '0', fillPnl: '0'},
    {billId: '2', role: 'exit', executionTimeMs: start + 30000, fillPx: '100', allocated_size: '.5', fee: '0', fillPnl: '0'},
  ];
  const rows = [[start, 100, 120, 100, 100, 60000], [start + 60000, 100, 120, 100, 100, 60000],
    [start + 120000, 90, 90, 80, 85, 60000]];
  const result = E.account(r, rows, start + 150000);
  assert.deepEqual(result.peakCashBounds, [10, 20]);
  assert.deepEqual(result.endCashBounds, [-10, -5]);
  // Four corners: -10/10, -10/20, -5/10, -5/20.
  assert.deepEqual(result.retentionPercentBounds, [-100, -25]);
});

function fundedRecord() {
  const r = record();
  Object.assign(r.values, {quantity: '1', grossPnl: '5', fees: '-.2', funding: '.25', rBasis: 'Net Including Funding'});
  r.provenance.funding = {amount: '.25', status: 'verified', allCostsKnown: true, windowStartMs: start, windowEndMs: start + 120000,
    billIds: ['funding-one'], queryCoverage: {complete: true, terminalShortPage: true, startMs: start - 1000, endMs: start + 180000}};
  r.provenance.fundingBills = [{billId: 'funding-one', instId: r.values.instrument, ts: String(start + 60000), type: '8', subType: '174', ccy: 'USDT', pnl: '.25', balChg: '0'}];
  return r;
}

test('closed-position accounting includes the true final fill milliseconds, not the rounded UI second', () => {
  const r = record(); Object.assign(r.values, {quantity: '1', entryTime: M.bjTime(start + 500), exitTime: M.bjTime(start + 120500)});
  r.provenance.fills = [
    {billId: 'one', role: 'entry', executionTimeMs: start + 500, fillPx: '100', allocated_size: '1', fee: '-.1', fillPnl: '0'},
    {billId: 'two', role: 'exit', executionTimeMs: start + 120500, fillPx: '105', allocated_size: '1', fee: '-.1', fillPnl: '5'},
  ];
  assert.equal(E.tradeTime(r, 'entryTime'), start + 500); assert.equal(E.tradeTime(r, 'exitTime'), start + 120500);
  const rows = [[start, 100, 110, 100, 105, 60000], [start + 60000, 105, 110, 105, 105, 60000], [start + 120000, 105, 106, 104, 105, 60000]];
  const result = E.account(r, rows, start + 180000);
  assert.equal(result.remaining, 0);
  assert.ok(result.endCashBounds.every(value => Math.abs(value - 4.8) < 1e-10));
});

test('subsecond entry stays a boundary candle and cannot falsely confirm a prior extreme or TP', () => {
  const r = record(); Object.assign(r.values, {quantity: '1', initialTP: '120', entryTime: M.bjTime(start + 500), exitTime: M.bjTime(start + 2500)});
  r.provenance.fills = [
    {billId: 'one', role: 'entry', executionTimeMs: start + 500, fillPx: '100', allocated_size: '1', fee: '0', fillPnl: '0'},
    {billId: 'two', role: 'exit', executionTimeMs: start + 2500, fillPx: '100', allocated_size: '1', fee: '0', fillPnl: '0'},
  ];
  const rows = [[start, 100, 120, 100, 100, 1000], [start + 1000, 100, 100, 100, 100, 1000], [start + 2000, 100, 100, 100, 100, 1000]];
  const out = E.recalculate(r, {schema: 'trade-review-market', version: 1, instrument: r.values.instrument, exchange: 'OKX', asofMs: start + 3000, priceRows: rows, markRows: rows});
  assert.equal(out.research.actual.mfe.state, 'interval');
  assert.equal(out.research.actual.mfe.lower, 0); assert.equal(out.research.actual.mfe.upper, 2);
  assert.equal(out.research.simulation.grossR, null); assert.equal(out.research.simulation.reason, 'boundary_order_unknown');
});

test('audited strategy-exit milliseconds include its partial fill while excluding later cleanup', () => {
  const r = record(); r.values.strategyExitTime = M.bjTime(start + 60500);
  r.provenance.fieldSources = {strategyExitTime: {executionTimeMs: start + 60500}};
  r.provenance.fills = [
    {billId: 'one', role: 'entry', executionTimeMs: start, fillPx: '100', allocated_size: '10', fee: '0', fillPnl: '0'},
    {billId: 'two', role: 'exit', executionTimeMs: start + 60500, fillPx: '120', allocated_size: '9', fee: '0', fillPnl: '180'},
    {billId: 'three', role: 'exit', executionTimeMs: start + 120500, fillPx: '200', allocated_size: '1', fee: '0', fillPnl: '100'},
  ];
  const rows = [[start, 100, 130, 99, 120, 60000], [start + 60000, 120, 121, 119, 120, 60000]];
  assert.equal(E.strategyEnd(r, start + 180000), start + 60500);
  const result = E.account(r, rows, start + 180000);
  assert.equal(result.remaining, 1);
  assert.ok(result.endCashBounds[0] >= 198 && result.endCashBounds[1] <= 202);
  assert.equal(result.timeline.some(e => e.fillId === 'three'), false);
});

test('a funding flag alone and changed amount cannot claim complete net R', () => {
  const r = fundedRecord(); assert.equal(M.fundingVerified(r), true);
  assert.ok(Math.abs(M.cost(r).net - .505) < 1e-10);
  const fake = record(); fake.values.funding = '.25'; fake.provenance.funding = {allCostsKnown: true};
  assert.equal(M.fundingVerified(fake), false); assert.equal(M.cost(fake).net, null);
  r.values.funding = '.5'; assert.equal(M.fundingVerified(r), false); assert.equal(M.cost(r).net, null);
});

test('cleared subjective fields and event reasons remain cleared through two reimports', () => {
  const current = record(); current.values.thesis = ''; current.provenance.userEditedKeys = ['thesis'];
  current.events = [{id: 'exit', kind: 'exit', reason: '', userEditedKeys: ['reason'], executionTime: M.bjTime(start + 120000), price: '105', quantity: '10'}];
  const incoming = record(); incoming.values.thesis = 'old source logic';
  incoming.events = [{id: 'exit', kind: 'exit', reason: '原始SL', executionTime: M.bjTime(start + 120000), price: '105', quantity: '10'}];
  const once = E.mergeRecord(current, incoming), twice = E.mergeRecord(once, incoming);
  assert.equal(twice.values.thesis, ''); assert.equal(twice.events[0].reason, '');
});

test('explicitly edited strength estimates and their unknown denominator survive two refreshes', () => {
  const current = record(), incoming = record();
  current.events = [{id: 'exit', kind: 'exit', forwardPercent: '', reversePercent: '2.5', estimateDenominator: '',
    userEditedKeys: ['forwardPercent', 'reversePercent', 'estimateDenominator']}];
  incoming.events = [{id: 'exit', kind: 'exit', forwardPercent: '1.6', reversePercent: '2', estimateDenominator: 'open'}];
  const twice = E.mergeRecord(E.mergeRecord(current, incoming), incoming);
  assert.equal(twice.events[0].forwardPercent, '');
  assert.equal(twice.events[0].reversePercent, '2.5');
  assert.equal(twice.events[0].estimateDenominator, '');
});

test('price and mark changes invalidate only the windows that use those rows; funding proof is C-only', () => {
  const r = fundedRecord(); r.provenance.fills = [
    {billId: 'one', role: 'entry', executionTimeMs: start, fillPx: '100', allocated_size: '1', fee: '-.1', fillPnl: '0'},
    {billId: 'two', role: 'exit', executionTimeMs: start + 120000, fillPx: '105', allocated_size: '1', fee: '-.1', fillPnl: '5'},
  ];
  const rows = [[start, 100, 110, 100, 105, 60000], [start + 60000, 105, 115, 100, 105, 60000], [start + 120000, 105, 119, 100, 105, 60000]];
  const pack = {schema: 'trade-review-market', version: 1, instrument: r.values.instrument, exchange: 'OKX', asofMs: start + 180000, priceRows: rows, markRows: structuredClone(rows)};
  const calculated = E.recalculate(r, pack);
  let changed = structuredClone(pack); changed.priceRows[2][2] = 120;
  assert.deepEqual(E.recalculate(calculated, changed).research.updatedWindows, ['simulation']);
  changed = structuredClone(pack); changed.priceRows[0][2] = 111;
  assert.deepEqual(E.recalculate(calculated, changed).research.updatedWindows, ['actual', 'simulation']);
  changed = structuredClone(pack); changed.markRows[0][2] = 111;
  assert.deepEqual(E.recalculate(calculated, changed).research.updatedWindows, ['account']);
  const invalidProof = structuredClone(calculated); invalidProof.provenance.funding.queryCoverage.complete = false;
  assert.deepEqual(Object.entries(E.windowStates(invalidProof)).filter(([, s]) => s.state === 'pending').map(([name]) => name), ['account']);
});

test('reach probability excludes unknown, observing and not-applicable records from its denominator', () => {
  const states = ['hit', 'miss', 'unknown', 'observing', 'not_applicable'];
  const rows = states.map((state, index) => {
    const r = record(); r.tradeId = r.values.tradeId = 'reach-' + index;
    r.research = {tradeId: r.tradeId, asofMs: start + 120000, marketFingerprints: {}, dependencies: {},
      actual: {touchStates: {'1': state}, touches: {'1': state === 'hit' ? true : state === 'miss' ? false : null}}};
    for (const name of ['actual', 'simulation', 'account']) r.research.dependencies[name] = E.stable(E.dependencies(r, name, r.research.asofMs));
    return r;
  });
  const result = E.reachSummary(rows, 'actual').find(r => r.level === '1');
  assert.deepEqual(result, {level: '1', hit: 1, miss: 1, unknown: 1, observing: 1, notApplicable: 1, samples: 2, probability: .5});
  assert.equal(E.reachSummary([], 'actual')[0].probability, null);
});
