'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const theme = require('../assets/theme.js');
const INS = require('../assets/review-template-insights.js');
const AIS = require('../assets/review-template-ai-sync.js');
const CARD = require('../assets/review-template-card.js');
const UI = require('../assets/review-template.js');

test('theme controller defaults to light and normalizes invalid values', () => {
  assert.equal(theme.STORAGE_KEY, 'tr-theme');
  assert.equal(theme.getTheme(), 'light');
  assert.equal(theme.normalizeTheme('dark'), 'dark');
  assert.equal(theme.normalizeTheme('light'), 'light');
  assert.equal(theme.normalizeTheme('sepia'), 'light');
  assert.equal(theme.normalizeTheme(null), 'light');
  assert.equal(typeof theme.applyTheme, 'function');
  assert.equal(typeof theme.toggleTheme, 'function');
  assert.equal(typeof theme.bindToggleButton, 'function');
});

test('modularized review-template sub-modules export cleanly and match UI facade', () => {
  assert.equal(UI.compactHistory, INS.compactHistory);
  assert.equal(UI.issueLevel, INS.issueLevel);
  assert.equal(UI.computeReviewInsights, INS.computeReviewInsights);
  assert.equal(UI.previousAction, INS.previousAction);
  assert.equal(UI.applyDailyQuality, INS.applyDailyQuality);
  assert.equal(UI.canCompleteReview, INS.canCompleteReview);
  assert.equal(UI.isTradeReviewed, INS.isTradeReviewed);

  assert.equal(UI.buildAiTradePrompt, AIS.buildAiTradePrompt);
  assert.equal(UI.buildAiPrompt, AIS.buildAiTradePrompt);
  assert.equal(UI.parseAiEvaluation, AIS.parseAiEvaluation);
  assert.equal(UI.encodeBase64Utf8, AIS.encodeBase64Utf8);
  assert.equal(UI.decodeBase64Utf8, AIS.decodeBase64Utf8);
  assert.equal(UI.extractReviewPatch, AIS.extractReviewPatch);
  assert.equal(UI.hasUserReviewContent, AIS.hasUserReviewContent);
  assert.equal(UI.normalizeUserSyncPayload, AIS.normalizeUserSyncPayload);
  assert.equal(UI.mergeReview, AIS.mergeReview);
  assert.equal(UI.mergeUserSyncPayloads, AIS.mergeUserSyncPayloads);

  for (const fn of ['entryModelSummaryText', 'displayValue', 'appendFacts', 'renderResearch', 'renderReach', 'renderCard', 'renderCompactCard']) {
    assert.equal(typeof CARD[fn], 'function', 'missing ReviewCard.' + fn);
  }
});

test('both index.html and review-template.html share design-tokens.css, theme.js, #theme-toggle, and cross-page links', () => {
  const indexHtml = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const reviewHtml = fs.readFileSync(path.join(root, 'review-template.html'), 'utf8');

  for (const [name, doc] of [['index.html', indexHtml], ['review-template.html', reviewHtml]]) {
    assert.ok(doc.includes('assets/design-tokens.css?v=4.1'), name + ' missing design-tokens.css');
    assert.ok(doc.includes('assets/theme.js?v=4.1'), name + ' missing theme.js');
    assert.ok(doc.includes('id="theme-toggle"'), name + ' missing #theme-toggle');
    assert.ok(doc.includes('data-theme="light"'), name + ' should default to light theme');
  }
  assert.ok(indexHtml.includes('href="review-template.html"'), 'index.html should link to review-template.html');
  assert.ok(reviewHtml.includes('href="index.html"'), 'review-template.html should link back to index.html');
});

test('design-tokens.css defines warm journal light and dark theme variables', () => {
  const tokens = fs.readFileSync(path.join(root, 'assets/design-tokens.css'), 'utf8');
  assert.match(tokens, /:root\[data-theme="light"\]/);
  assert.match(tokens, /:root\[data-theme="dark"\]/);
  for (const v of ['--bg-canvas', '--bg-paper', '--bg-subtle', '--ink', '--accent', '--multi', '--win', '--loss', '--ledger-bg']) {
    assert.ok(tokens.includes(v + ':'), 'missing token ' + v);
  }
});

test('review-template.js is meaningfully slimmed after modularization', () => {
  const lines = fs.readFileSync(path.join(root, 'assets/review-template.js'), 'utf8').split('\n').length;
  assert.ok(lines < 2800, `expected review-template.js < 2800 lines, got ${lines}`);
});

test('more-tools popover groups low-frequency backup and sync controls inside collapsed details', () => {
  const reviewHtml = fs.readFileSync(path.join(root, 'review-template.html'), 'utf8');
  const start = reviewHtml.indexOf('id="more-tools"');
  const end = reviewHtml.indexOf('id="catalog-feedback"');
  const panel = reviewHtml.slice(start, end);
  assert.ok(panel.includes('class="more-grid"'), 'missing .more-grid for frequent actions');
  assert.match(panel, /<details id="more-backup-box" class="more-sub">/);
  assert.match(panel, /<details id="github-sync-box" class="more-sub">/);
  for (const id of ['generate-bottom', 'github-sync-btn', 'copy-record', 'new-trade', 'refresh-trades', 'import-history', 'import-json', 'export-json', 'export-history', 'draft-history', 'restore-history', 'gh-sync-badge', 'gh-token']) {
    assert.ok(panel.includes('id="' + id + '"'), 'missing control ' + id + ' inside more-tools');
  }
});

test('renderSummaryDashboard outputs focus strip and switches across 3 focused tabs', () => {
  function makeEl(tag, cls = '', text) {
    const node = {
      tagName: tag.toUpperCase(),
      className: cls,
      textContent: text === undefined ? '' : String(text),
      attrs: {},
      children: [],
      style: {},
      append(...items) { this.children.push(...items.map(x => typeof x === 'string' ? makeEl('#text', '', x) : x)); },
      replaceChildren(...items) { this.children = []; this.append(...items); },
      setAttribute(k, v) { this.attrs[k] = String(v); },
      querySelector() { return null; }
    };
    return node;
  }
  const collectText = n => (n.textContent || '') + (n.children || []).map(collectText).join(' ');
  const collectClasses = n => [n.className || '', ...(n.children || []).flatMap(collectClasses)];
  const sample = [
    {
      schema: 'trade-review', version: 2, tradeId: 'T1',
      values: { symbol: 'BTC/USDT', direction: 'Long', status: 'closed', entryTime: '2026-12-10T10:00:00', quality: 'Bad Loss', adherence: 'Deviation', actualR: '-1.2', mistake: '提前入场', nextAction: '等收盘确认再进', reviewModels: ['HTF POI'], biasTF: ['4H'], executionTF: ['1H'], entryMethods: ['Reaction + Pullback'] }
    },
    {
      schema: 'trade-review', version: 2, tradeId: 'T2',
      values: { symbol: 'ETH/USDT', direction: 'Short', status: 'closed', entryTime: '2026-12-11T10:00:00', quality: 'Good Win', adherence: 'Followed Plan', actualR: '2.1', didWell: '等到了关键位置', reviewModels: ['Single TF'], executionTF: ['4H'], entryMethods: ['Direct POI Entry'] }
    }
  ];

  const box = makeEl('section');
  INS.renderSummaryDashboard({ box, catalog: sample, catalogLabel: '', summaryScope: 'all', setSummaryScope() {}, summaryTab: 'focus', setSummaryTab() {}, jumpToTrade() {}, fmt: n => Number(n).toFixed(2).replace(/\.?0+$/, ''), el: makeEl });
  const focusClasses = collectClasses(box).join(' ');
  const focusText = collectText(box);
  assert.match(focusClasses, /summary-hero/);
  assert.match(focusClasses, /summary-focus-strip/);
  assert.match(focusClasses, /summary-tabs/);
  assert.match(focusClasses, /summary-focus-grid/);
  assert.match(focusText, /当前最该先改/);
  assert.match(focusText, /开单前第一条提醒/);
  assert.match(focusText, /等收盘确认再进/);

  INS.renderSummaryDashboard({ box, catalog: sample, catalogLabel: '', summaryScope: 'all', setSummaryScope() {}, summaryTab: 'strategy', setSummaryTab() {}, jumpToTrade() {}, fmt: n => Number(n).toFixed(2).replace(/\.?0+$/, ''), el: makeEl });
  assert.match(collectClasses(box).join(' '), /summary-strategy-view/);
  assert.match(collectText(box), /分析方式/);

  INS.renderSummaryDashboard({ box, catalog: sample, catalogLabel: '', summaryScope: 'all', setSummaryScope() {}, summaryTab: 'research', setSummaryTab() {}, jumpToTrade() {}, fmt: n => Number(n).toFixed(2).replace(/\.?0+$/, ''), el: makeEl });
  assert.match(collectClasses(box).join(' '), /summary-research-grid/);
  assert.match(collectText(box), /自评与 AI 评级分歧/);
});

test('all Other options expose inline detail inputs, persist across merge/patch, and appear in AI prompt', () => {
  const E = require('../assets/review-template-engine.js');
  const M = require('../assets/review-template-model.js');
  const reviewHtml = fs.readFileSync(path.join(root, 'review-template.html'), 'utf8');
  const reviewJs = fs.readFileSync(path.join(root, 'assets/review-template.js'), 'utf8');

  for (const key of ['otherReason', 'otherSignalType', 'otherActualAction']) {
    assert.ok(E.EVENT_NOTES.includes(key), 'missing ' + key + ' in E.EVENT_NOTES');
  }
  assert.ok(reviewHtml.includes('id="screenshot-other-role"'), 'missing #screenshot-other-role');
  const shotOtherTag = reviewHtml.match(/<input[^>]*id="screenshot-other-role"[^>]*>/)?.[0] || '';
  assert.doesNotMatch(shotOtherTag, /\bname=/);

  for (const name of ['otherLocation', 'otherBasis', 'otherPullback', 'otherInvalidation', 'otherTpBasis', 'otherExchange', 'otherInstrumentType', 'otherTradeCategory', 'otherEntrySetupModel', 'otherReviewModel']) {
    assert.ok(reviewJs.includes(`inputName: '${name}'`), 'missing OTHER_FIELD_SPECS entry ' + name);
  }

  const trade = M.normalize({
    schema: 'trade-review',
    version: 2,
    tradeId: 'OTHER-1',
    values: {
      symbol: 'BTC/USDT',
      direction: 'Long',
      status: 'closed',
      entryTime: '2026-12-10T10:00:00',
      exitTime: '2026-12-10T12:00:00',
      entry: '100',
      initialSL: '95',
      initialTP: '110',
      reviewModels: ['Other'],
      entryLocation: ['其他关键位'],
      entryConditions: ['OtherBasis'],
      entryMethods: ['Reaction + Pullback'],
      invalidation: '其他',
      tpBasis: '其他'
    },
    events: [{
      id: 'ev-other',
      kind: 'exit',
      executionTime: '2026-12-10T11:30:00',
      price: '105',
      quantity: '1',
      reason: '其他',
      otherReason: '美盘前规避消息',
      signalType: '其他',
      otherSignalType: '大额异常挂单',
      actualAction: '其他',
      otherActualAction: '先减一半观望'
    }],
    extensions: {
      daily: {
        otherReviewModel: '事件驱动波段',
        otherLocation: '周线缺口',
        otherBasis: '订单流吸收',
        pullback: '其他',
        otherPullback: 'FVG 中轴',
        otherInvalidation: '1.5×ATR 外',
        otherTpBasis: '整数关口 110'
      }
    }
  });

  const patch = UI.extractReviewPatch(trade);
  assert.equal(patch.extensions.daily.otherBasis, '订单流吸收');
  assert.equal(patch.events[0].otherReason, '美盘前规避消息');
  assert.equal(patch.events[0].otherSignalType, '大额异常挂单');
  assert.equal(patch.events[0].otherActualAction, '先减一半观望');

  const prompt = UI.buildAiTradePrompt(trade);
  for (const expected of [
    '其他 / 临时试单（事件驱动波段）',
    '其他（周线缺口）',
    '其他（订单流吸收）',
    '挂单回调参考：其他（FVG 中轴）',
    'SL失效依据:其他（1.5×ATR 外）',
    'TP依据:其他（整数关口 110）',
    '其他（美盘前规避消息）',
    '信号类型:其他（大额异常挂单）',
    '实际动作:其他（先减一半观望）'
  ]) {
    assert.ok(prompt.includes(expected), 'missing in AI prompt: ' + expected);
  }
});

test('review-template CSS avoids ID-in-:is specificity override on pills and protects selected hover states', () => {
  const css = fs.readFileSync(path.join(root, 'assets/review-template.css'), 'utf8');
  assert.doesNotMatch(css, /:is\([^)]*#strategy-fields/);
  assert.doesNotMatch(css, /:is\([^)]*#entry-condition-fields/);
  assert.doesNotMatch(css, /:is\([^)]*#management-actions/);
  assert.match(css, /\.daily \.pills span,\s*\.daily :where\(#strategy-fields\) \.choices span/);
  assert.match(css, /\.daily \.choices :checked\+span/);
  assert.match(css, /\.daily \.tag-pill\[aria-pressed=true\]/);
  assert.match(css, /\.daily \.neutral-pill\[aria-pressed=true\]/);
  assert.match(css, /\.daily \.choices label:hover > input:not\(:checked\) \+ span/);
  assert.match(css, /\.tag-pill:not\(\[aria-pressed=true\]\):hover/);
  for (const val of ['Good', 'Bad', 'Pending']) {
    assert.match(css, new RegExp(`\\.daily \\.quality-pills input\\[value="${val}"\\]:checked \\+ span\\s*\\{[^}]*color:\\s*var\\(--accent-ink\\)`));
  }
  assert.match(css, /button\.primary\.is-btn-done\s*\{[^}]*color:\s*var\(--accent-ink\)\s*!important/);
});

test('dashboard CSS has no cyclic vars and keeps core trade/review layout classes', () => {
  const appCss = fs.readFileSync(path.join(root, 'assets/app.css'), 'utf8');
  const appJs = fs.readFileSync(path.join(root, 'assets/app.js'), 'utf8');
  assert.doesNotMatch(appCss, /(--[a-z0-9-]+)\s*:\s*var\(\1\)\s*;/i);
  for (const selector of ['.td-head .rr', '.kv', '.review-grid', '.rbox', '.phase-sub', '.chip.goodq', '.chip.badq', '.focusline.bad span', '.focusline.rule span', '.reasons']) {
    assert.ok(appCss.includes(selector), 'missing dashboard CSS selector ' + selector);
  }
  assert.match(appJs, /href="#\/weeks\//);
  assert.match(appJs, /case 'week':/);
  assert.match(appJs, /stroke="var\(--accent\)"/);
  assert.match(appJs, /stroke="var\(--border-strong\)"/);
});

test('review-template.js preserves Other focus, resets screenshot Other role, reads executionTime, and flushes pending save on pull', () => {
  const reviewJs = fs.readFileSync(path.join(root, 'assets/review-template.js'), 'utf8');
  assert.match(reviewJs, /function update\(r = read\(\), dailyOnly = false, focusSourceName = ''\)/);
  assert.match(reviewJs, /syncOtherInputs\(r, focusSourceName\);/);
  assert.match(reviewJs, /if \(picker\.dataset\.trade !== r\.tradeId && shotOtherInput\) shotOtherInput\.value = '';/);
  assert.match(reviewJs, /syncShotOtherRole\(false\);/);
  assert.match(reviewJs, /const exTime = ev\.executionTime \|\| ev\.time \|\| '';/);
  assert.match(reviewJs, /async function pullUserReviews\([\s\S]*?if \(savePending\) save\(\);/);
});
