'use strict';

// Real import formats and timezone regression coverage, independent of browser DOM.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const M = require('../assets/review-template-model.js');
const root = path.resolve(__dirname, '..');
const read = relative => JSON.parse(fs.readFileSync(path.join(root, relative), 'utf8'));
const CL_ID = 'OKX-CL-USDT-SWAP-1796598595451';
// Minimal literals copied from the actual offline CL episode/research row.
// The regression suite must also run when large research caches are absent.
const rawCL = () => ({
  instrument: 'CL-USDT-SWAP', trade_id: CL_ID, side: 'Long', exchange: 'OKX',
  entry_ms: 1796598595451, entry_utc: '2026-12-06T23:09:55.451000+00:00',
  entry_price: '82.9', entry_reference: 82.9, entry_weighted: 82.9,
  final_exit_ms: 1796680077320, final_exit_utc: '2026-12-07T21:47:57.320000+00:00',
  closed: true, initial_sl: null, initial_tp: null, remaining_size: '0',
  fees: '-0.1440228', gross_realized_pnl: '-0.660', funding: null,
  entries: [{instId: 'CL-USDT-SWAP', billId: '4163977351748448260', ordId: '4163977351748448257',
    fillTime: '1796598595451', ts: '1796598595451', fillPx: '82.9', fillSz: '18',
    allocated_size: '18', side: 'buy', fee: '-0.07461', feeCcy: 'USDT', fillPnl: '0'}],
  exits: [], contract_metadata: {ctType: 'linear', ctVal: '0.1', ctMult: '1', settleCcy: 'USDT'},
});
const researchCL = () => ({
  instrument: 'CL-USDT-SWAP', trade_id: CL_ID, direction: 'Long', entry: 82.9,
  initial_sl: null, initial_tp: null, final_exit_ms: 1796680077320,
  calculated_asof_utc: '2026-12-09T04:18:03+00:00',
  actual: {start_ms: 1796598595451, end_ms: 1796680077320, position_open: false, open_asof: false},
});
const fixture = () => read('tests/fixtures/review-v2-cl.json');
const emptyTime = value => assert.ok(value === null || value === undefined || value === '', `unknown time became ${value}`);

test('real reconciled CL object maps exchange symbol, identity, prices, direction and Beijing timestamps', () => {
  const input = rawCL(), untouched = JSON.stringify(input), r = M.normalize(input);
  assert.equal(r.tradeId, CL_ID); assert.equal(r.values.tradeId, CL_ID);
  assert.equal(r.values.instrument, 'CL-USDT-SWAP'); assert.equal(r.values.symbol, 'CL/USDT');
  assert.equal(r.values.direction, 'Long'); assert.equal(Number(r.values.entry), 82.9);
  assert.equal(r.values.entryTime, '2026-12-07T07:09:55');
  assert.equal(r.values.exitTime, '2026-12-08T05:47:57');
  assert.equal(r.values.status, 'closed');
  assert.ok(r.values.initialSL === null || r.values.initialSL === undefined || r.values.initialSL === '', 'historical CL has no confirmed original SL');
  assert.equal(JSON.stringify(input), untouched);
});

test('raw ISO UTC fallback supports the actual six-digit fractional timestamp format', () => {
  const input = rawCL(); input.entry_ms = null;
  assert.equal(input.entry_utc, '2026-12-06T23:09:55.451000+00:00');
  assert.equal(M.normalize(input).values.entryTime, '2026-12-07T07:09:55');
});

test('research single-row JSON obtains the actual start, not entry price or calculation asof', () => {
  const input = researchCL(), r = M.normalize(input);
  assert.equal(r.values.symbol, 'CL/USDT'); assert.equal(r.tradeId, CL_ID);
  assert.equal(r.values.entryTime, '2026-12-07T07:09:55');
  assert.equal(Number(r.values.entry), 82.9);
  assert.notEqual(r.values.entryTime, '2026-12-09T12:18:03');
});

test('V2 ISO-Z times become Beijing datetime-local values without dropping identity or extras', () => {
  const input = fixture(); input.values.entryTime = '2026-12-06T23:09:55.451Z';
  input.values.exitTime = '2026-12-07T21:47:57.320+00:00';
  input.values.futureExtra = {kept: null};
  const r = M.normalize(input);
  assert.equal(r.values.entryTime, '2026-12-07T07:09:55');
  assert.equal(r.values.exitTime, '2026-12-08T05:47:57');
  assert.equal(r.values.symbol, 'CL/USDT'); assert.equal(r.tradeId, CL_ID);
  assert.deepEqual(r.values.futureExtra, {kept: null});
});

test('already-Beijing local values and explicit +08 times are not shifted another eight hours', () => {
  const input = fixture(); input.values.entryTime = '2026-12-07T07:09:55';
  input.values.exitTime = '2026-12-08T05:47:57+08:00';
  const r = M.normalize(input);
  assert.equal(r.values.entryTime, '2026-12-07T07:09:55');
  assert.equal(r.values.exitTime, '2026-12-08T05:47:57');
});

test('event and leg datetime-local fields also normalize explicit UTC without inventing signals', () => {
  const input = fixture();
  input.events[0].executionTime = '2026-12-07T15:09:53.491Z';
  input.events[0].forwardTime = '2026-12-07T13:00:00Z';
  input.events[0].reverseTime = '2026-12-07T14:00:00Z';
  input.events[0].signalTime = null;
  input.riskLegs[0].time = '2026-12-06T23:09:55.451Z';
  const r = M.normalize(input);
  assert.equal(r.events[0].executionTime, '2026-12-07T23:09:53');
  assert.equal(r.events[0].forwardTime, '2026-12-07T21:00:00');
  assert.equal(r.events[0].reverseTime, '2026-12-07T22:00:00');
  assert.equal(r.riskLegs[0].time, '2026-12-07T07:09:55');
  emptyTime(r.events[0].signalTime);
});

test('unknown, invalid and zero sentinel times do not become epoch dates or use entry-price numbers', () => {
  for (const value of [null, '', 'not-a-time', 0, '0']) {
    const input = fixture(); input.values.entryTime = value; input.values.exitTime = value;
    const r = M.normalize(input);
    emptyTime(r.values.entryTime); emptyTime(r.values.exitTime);
  }
  const input = rawCL(); input.entry_ms = null; input.entry_utc = null;
  emptyTime(M.normalize(input).values.entryTime);
});

test('calendar-only dates remain without a fabricated opening time', () => {
  const input = fixture(); input.values.entryTime = '2026-12-07';
  emptyTime(M.normalize(input).values.entryTime);
});

test('whole library / research-list JSON cannot silently import as an empty single record', () => {
  const library = {schema: 'trade-review-import-library', version: 2, records: [fixture()]};
  assert.throws(() => M.normalize(library));
  assert.throws(() => M.normalize({records: [fixture()]}));
  assert.throws(() => M.normalize({trades: [researchCL()]}));
  assert.throws(() => M.normalize([rawCL()]));
});

test('a single raw fill is not silently promoted into a whole position review', () => {
  const fill = rawCL().entries[0];
  assert.equal(fill.instId, 'CL-USDT-SWAP');
  assert.throws(() => M.normalize(fill));
});

test('localTime accepts real epoch milliseconds and explicit offsets independently of host timezone', () => {
  assert.equal(M.localTime(1796598595451), '2026-12-07T07:09:55');
  assert.equal(M.localTime('2026-12-06T23:09:55.451000+00:00'), '2026-12-07T07:09:55');
  assert.equal(M.localTime('2026-12-07T07:09:55+08:00'), '2026-12-07T07:09:55');
  assert.equal(M.localTime('2026-12-07T07:09'), '2026-12-07T07:09');
  for (const value of [null, undefined, '', 'bad-time', '2026-12-07', false, 0, '0']) assert.equal(M.localTime(value), '');
});

test('list sorting is newest first, unknown last, stable for equal instants, and does not mutate input', () => {
  const row = (id, time) => ({schema: 'trade-review', version: 2, tradeId: id, values: {tradeId: id, symbol: 'CL/USDT', entryTime: time}});
  const rows = [row('unknown-a', null), row('same-a', '2026-12-07T10:00:00'),
    row('old', '2026-12-06T10:00:00'), row('same-b', '2026-12-07T02:00:00Z'),
    row('new', '2026-12-08T10:00:00'), row('unknown-b', '')];
  const before = JSON.stringify(rows), sorted = M.sortRecords(rows);
  assert.deepEqual(sorted.map(r => r.tradeId), ['new', 'same-a', 'same-b', 'old', 'unknown-a', 'unknown-b']);
  assert.equal(JSON.stringify(rows), before); assert.notEqual(sorted, rows);
});

test('collection import recognizes libraries, raw arrays, research envelopes, and a single row', () => {
  const library = {schema: 'trade-review-import-library', version: 2, records: [fixture()]};
  assert.equal(M.importRecords(library)[0].tradeId, CL_ID);
  assert.equal(M.importRecords([rawCL()])[0].values.symbol, 'CL/USDT');
  assert.equal(M.importRecords({trades: [researchCL()]})[0].values.entryTime, '2026-12-07T07:09:55');
  assert.equal(M.importRecords(rawCL())[0].tradeId, CL_ID);
  assert.throws(() => M.importRecords({}));
  assert.throws(() => M.importRecords(rawCL().entries[0]));
});

test('archive imports unwrap historical records and include a distinct current draft', () => {
  const current = fixture(); current.tradeId = 'current-draft'; current.values.tradeId = current.tradeId;
  const input = {schema: 'trade-review-archive', version: 2,
    records: [{archivedAt: '2026-12-10T00:00:00Z', record: fixture()}], current};
  const rows = M.importRecords(input);
  assert.deepEqual(new Set(rows.map(r => r.tradeId)), new Set([CL_ID, 'current-draft']));
});

test('repeat normalization is idempotent for canonical Beijing values and preserves imported UTC origins', () => {
  const input = fixture(); input.values.entryTime = '2026-12-06T23:09:55.451Z';
  const once = M.normalize(input), twice = M.normalize(once);
  assert.equal(once.values.entryTime, '2026-12-07T07:09:55');
  assert.deepEqual(twice, once);
  assert.ok(JSON.stringify(twice.provenance).includes('2026-12-06T23:09:55.451Z'));
});

test('raw records are sorted by their mapped opening times rather than treated as all unknown', () => {
  const old = rawCL(), latest = {...rawCL(), trade_id: 'latest-raw', entry_ms: 1796729747627};
  const rows = [old, latest], before = JSON.stringify(rows);
  const sorted = M.sortRecords(rows);
  assert.deepEqual(sorted.map(r => r.tradeId || r.trade_id), ['latest-raw', CL_ID]);
  assert.equal(JSON.stringify(rows), before);
});

test('other datetime-local fields retain their original UTC precision in provenance', () => {
  const input = fixture(), time = '2026-12-05T19:23:11.123456Z';
  input.values.poiFormedTime = time;
  const result = M.normalize(input);
  assert.equal(result.values.poiFormedTime, '2026-12-06T03:23:11');
  assert.ok(JSON.stringify(result.provenance).includes(time), 'time conversion must not destroy the source timestamp');
});

test('explicitly cleared imported fields stay cleared after saving and restoring', () => {
  const r=M.normalize({trade_id:'CL-cleared',instrument:'CL-USDT-SWAP',side:'Long',entry_ms:1796598595451,entry_price:'82.9',closed:true});
  for(const key of ['symbol','entryTime','direction','entry','status'])r.values[key]='';
  const restored=M.normalize(JSON.parse(JSON.stringify(r)));
  for(const key of ['symbol','entryTime','direction','entry','status'])assert.equal(restored.values[key],'',key);
  assert.equal(restored.legacy.v1.entry_ms,1796598595451);
});

test('copying imported raw source structures preserves text rather than object placeholders', () => {
  const r=M.normalize({instrument:'CL-USDT-SWAP',entry_ms:1796598595451,entry_price:'82.9',entries:[{ordId:'one',fillSz:'18',fillPx:'82.9'}]});
  const text=M.recordText(r);
  assert.doesNotMatch(text,/\[object Object\]/);
  assert.match(text,/fillPx/);
});
