'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const M = require('../assets/review-template-model.js');
const UI = require('../assets/review-template.js');

const root = path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'review-template.html'), 'utf8');
const js = fs.readFileSync(path.join(root, 'assets/review-template.js'), 'utf8');

test('encodeBase64Utf8 and decodeBase64Utf8 roundtrip Chinese text, punctuation, and newlines', () => {
  const sample = '{\n  "didWell": "等到了关键位置；止损放得合理！",\n  "note": "4H → 1H 回调入场 — 100% 严格执行"\n}\n';
  const encoded = UI.encodeBase64Utf8(sample);
  assert.equal(typeof encoded, 'string');
  assert.ok(encoded.length > 0);
  // GitHub contents API wraps base64 lines with \n
  const wrapped = encoded.match(/.{1,60}/g).join('\n') + '\n';
  assert.equal(UI.decodeBase64Utf8(wrapped), sample);
});

test('hasUserReviewContent filters untouched records and retains edited fields, AI reviews, archive state, and event reasons', () => {
  const untouched = UI.extractReviewPatch(M.normalize({
    schema: 'trade-review',
    version: 2,
    tradeId: 'EMPTY-1',
    values: { symbol: 'BTC/USDT', direction: 'Long', status: 'closed', entry: '90000' },
    events: [{ id: 'e1', kind: 'exit', price: '91000', quantity: '1' }]
  }));
  assert.equal(UI.hasUserReviewContent(untouched), false);

  const edited = UI.extractReviewPatch(M.normalize({
    schema: 'trade-review',
    version: 2,
    tradeId: 'EDITED-1',
    values: { quality: 'Good Win', didWell: '严格按计划执行' },
    provenance: { userEditedKeys: ['quality', 'didWell'] }
  }));
  assert.equal(UI.hasUserReviewContent(edited), true);

  const aiOnly = UI.extractReviewPatch(M.normalize({
    schema: 'trade-review',
    version: 2,
    tradeId: 'AI-1',
    extensions: { aiReview: { quality: 'Good Loss', summary: '执行合规' } }
  }));
  assert.equal(UI.hasUserReviewContent(aiOnly), true);

  const archiveOnly = UI.extractReviewPatch(M.normalize({
    schema: 'trade-review',
    version: 2,
    tradeId: 'ARCH-1',
    extensions: { gdocArchive: { status: 'complete', verified: true } }
  }));
  assert.equal(UI.hasUserReviewContent(archiveOnly), true);

  const eventReasonOnly = UI.extractReviewPatch(M.normalize({
    schema: 'trade-review',
    version: 2,
    tradeId: 'EV-1',
    events: [{ id: 'e1', kind: 'exit', reason: '反向力度防御' }]
  }));
  assert.equal(UI.hasUserReviewContent(eventReasonOnly), true);
});

test('normalizeUserSyncPayload validates schema and strips empty patches while deduplicating customTags', () => {
  const empty = UI.normalizeUserSyncPayload(null);
  assert.equal(empty.schema, 'trade-review-user-sync');
  assert.deepEqual(empty.reviews, {});
  assert.deepEqual(empty.customTags, { locations: [], signals: [], good: [], mistakes: [] });

  assert.throws(() => UI.normalizeUserSyncPayload({ schema: 'wrong-schema' }), /schema/);

  const cleaned = UI.normalizeUserSyncPayload({
    schema: 'trade-review-user-sync',
    version: 1,
    reviews: {
      'EMPTY-1': { tradeId: 'EMPTY-1', values: {} },
      'KEEP-1': { tradeId: 'KEEP-1', values: { quality: 'Good Win' }, updatedAt: '2026-12-17T10:00:00Z' }
    },
    customTags: {
      locations: [' 流动性扫荡 ', '流动性扫荡', ''],
      good: ['等到了关键位置']
    }
  });
  assert.deepEqual(Object.keys(cleaned.reviews), ['KEEP-1']);
  assert.deepEqual(cleaned.customTags.locations, ['流动性扫荡']);
  assert.deepEqual(cleaned.customTags.good, ['等到了关键位置']);
});

test('mergeUserSyncPayloads resolves disjoint merges, newer-wins conflicts, explicit clears, tag unions, and no-ops', () => {
  const remote = {
    schema: 'trade-review-user-sync',
    version: 1,
    updatedAt: '2026-12-17T10:00:00Z',
    reviews: {
      'T1': {
        tradeId: 'T1',
        values: { quality: 'Bad Loss', didWell: '止损坚决', reviewModels: ['HTF POI'] },
        provenance: { subjectivePatch: true, userEditedKeys: ['quality', 'didWell', 'reviewModels'] },
        updatedAt: '2026-12-17T10:00:00Z'
      },
      'T2': {
        tradeId: 'T2',
        values: { quality: 'Good Win' },
        provenance: { subjectivePatch: true, userEditedKeys: ['quality'] },
        updatedAt: '2026-12-17T09:00:00Z'
      }
    },
    customTags: { locations: ['前高共振'], signals: [], good: ['等耐心'], mistakes: [] }
  };
  const local = {
    schema: 'trade-review-user-sync',
    version: 1,
    updatedAt: '2026-12-17T11:00:00Z',
    reviews: {
      'T1': {
        tradeId: 'T1',
        values: { quality: 'Good Loss', reviewModels: [] },
        extensions: { aiReview: { quality: 'Good Loss', summary: '按计划止损' } },
        provenance: { subjectivePatch: true, userEditedKeys: ['quality', 'reviewModels'] },
        updatedAt: '2026-12-17T11:00:00Z'
      },
      'T3': {
        tradeId: 'T3',
        values: { nextAction: '等 15m 收盘再进' },
        provenance: { subjectivePatch: true, userEditedKeys: ['nextAction'] },
        updatedAt: '2026-12-17T11:00:00Z'
      }
    },
    customTags: { locations: ['前高共振', '真空回补'], signals: ['双底反转'], good: [], mistakes: [] }
  };

  const { merged, changedFromRemote, changedFromLocal } = UI.mergeUserSyncPayloads(local, remote);
  assert.equal(changedFromRemote, true);
  assert.equal(changedFromLocal, true);
  assert.deepEqual(Object.keys(merged.reviews).sort(), ['T1', 'T2', 'T3']);
  // Newer local edit wins on quality, preserves explicit clear of reviewModels, keeps non-conflicting didWell from remote
  assert.equal(merged.reviews.T1.values.quality, 'Good Loss');
  assert.deepEqual(merged.reviews.T1.values.reviewModels, []);
  assert.equal(merged.reviews.T1.values.didWell, '止损坚决');
  assert.equal(merged.reviews.T1.extensions.aiReview.summary, '按计划止损');
  // Custom tags union-deduped
  assert.deepEqual(merged.customTags.locations, ['前高共振', '真空回补']);
  assert.deepEqual(merged.customTags.signals, ['双底反转']);
  assert.deepEqual(merged.customTags.good, ['等耐心']);

  // No-op when merging identical payloads
  const noop = UI.mergeUserSyncPayloads(merged, merged);
  assert.equal(noop.changedFromRemote, false);
  assert.equal(noop.changedFromLocal, false);
});

test('normalizing data/user-reviews.json preserves all synced reviews', () => {
  const filePath = path.join(root, 'data/user-reviews.json');
  assert.ok(fs.existsSync(filePath), 'missing data/user-reviews.json');
  const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
  const normalized = UI.normalizeUserSyncPayload(parsed);
  assert.equal(normalized.schema, 'trade-review-user-sync');
  assert.deepEqual(JSON.parse(JSON.stringify(normalized)), parsed);
});

test('HTML includes GitHub sync controls without name attributes and JS never exports GH_SYNC_KEY', () => {
  for (const id of ['github-sync-btn', 'github-sync-box', 'gh-repo', 'gh-branch', 'gh-path', 'gh-token', 'gh-auto-sync', 'save-gh-config', 'run-gh-sync', 'clear-gh-token', 'export-user-sync', 'gh-sync-status']) {
    assert.ok(html.includes('id="' + id + '"'), 'missing id ' + id);
  }
  const tokenTag = html.match(/<input[^>]*id="gh-token"[^>]*>/)?.[0] || '';
  assert.match(tokenTag, /type="password"/);
  assert.doesNotMatch(tokenTag, /\bname=/);
  for (const id of ['gh-repo', 'gh-branch', 'gh-path', 'gh-auto-sync']) {
    const tag = html.match(new RegExp(`<input[^>]*id="${id}"[^>]*>`))?.[0] || '';
    assert.doesNotMatch(tag, /\bname=/);
  }
  const exportHistoryBody = js.slice(js.indexOf("byId('export-history')"), js.indexOf("byId('restore-history')"));
  assert.doesNotMatch(exportHistoryBody, /GH_SYNC_KEY|gh-token/);
  const exportUserBody = js.slice(js.indexOf("byId('export-user-sync')"), js.indexOf("renderGhConfigControls()"));
  assert.doesNotMatch(exportUserBody, /GH_SYNC_KEY|gh-token/);
});
