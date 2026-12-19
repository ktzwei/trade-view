'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const M = require('../assets/review-template-model.js');
const E = require('../assets/review-template-engine.js');
const UI = require('../assets/review-template.js');

const root = path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'review-template.html'), 'utf8');

function makeTrade(id, values, extra = {}) {
  return M.normalize({
    schema: 'trade-review',
    version: 2,
    tradeId: id,
    values: { symbol: 'BTC/USDT', direction: 'Long', status: 'closed', entryTime: '2026-12-01T10:00:00', ...values },
    ...extra
  });
}

test('isTradeReviewed requires finalReview confirmation or explicit reviewState=reviewed (not bare self quality)', () => {
  assert.equal(UI.isTradeReviewed(makeTrade('G1', { quality: 'Good Win' })), false);
  assert.equal(UI.isTradeReviewed(makeTrade('G2', { reviewState: 'reviewed' })), true);
  assert.equal(UI.isTradeReviewed(makeTrade('G3', { didWell: '等到了位置', adherence: 'Followed Plan' })), false);
  assert.equal(UI.isTradeReviewed(makeTrade('G4', { quality: '' })), false);
  assert.equal(UI.isTradeReviewed(makeTrade('G5', {}, { extensions: { finalReview: { status: 'confirmed', quality: 'Good BE' } } })), true);
});

test('computeReviewInsights aggregates frameworks, alignment, signal completeness, execution methods, and reviewed progress accurately', () => {
  const trades = [
    makeTrade('T1', {
      entryTime: '2026-12-01T10:00:00',
      direction: 'Long',
      htfBias: 'Bullish',
      poi: ['Discount', 'OB'],
      quality: 'Good Win',
      adherence: 'Followed Plan',
      actualR: '2.5',
      reviewState: 'reviewed',
      didWell: '等到了关键位置；止损放得合理',
      mistake: 'None',
      psychology: ['无明显心理干扰'],
      reviewModels: ['HTF POI'],
      entryConditions: ['Sweep', 'Reaction', 'Displacement'],
      entryMethods: ['Reaction + Pullback'],
      nextAction: '继续等位置'
    }),
    makeTrade('T2', {
      entryTime: '2026-12-02T10:00:00',
      direction: 'Long',
      htfBias: 'Bearish',
      poi: ['Premium'],
      quality: 'Good Loss',
      adherence: 'Followed Plan',
      actualR: '-1.0',
      didWell: '严格按计划执行；等到了关键位置',
      mistake: '',
      reviewModels: ['直接小周期做'],
      entryConditions: ['Sweep', 'Reaction'],
      entryMethods: ['主动跟价入场']
    }),
    makeTrade('T3', {
      entryTime: '2026-12-03T10:00:00',
      quality: 'Bad Loss',
      adherence: 'Deviation',
      actualR: '',
      mistake: 'Front Run + 拿不住，提前跑了',
      psychology: ['急于回本'],
      reviewModels: ['Other'],
      entryConditions: [],
      entryMethods: ['Direct POI Entry'],
      nextAction: '不到位置坚决不提前下单'
    }),
    makeTrade('T4', {
      entryTime: '2026-12-04T10:00:00',
      quality: '',
      adherence: '',
      actualR: '1.2',
      mistake: 'Early Exit',
      reviewModel: 'ICT 2022',
      entryModel: 'Reaction + Pullback',
      nextAction: '少做临时起意单'
    })
  ];

  const all = UI.computeReviewInsights(trades);
  assert.equal(all.total, 4);
  assert.equal(all.reviewedCount, 1); // Only T1 has reviewState=reviewed; T2-T4 lack finalReview confirmation
  assert.equal(all.pendingCount, 3);
  assert.equal(all.ratedCount, 3);
  assert.equal(all.goodCount, 2);
  assert.equal(all.badCount, 1);
  assert.equal(all.qualityBreakdown['Good Win'], 1);
  assert.equal(all.qualityBreakdown['Good Loss'], 1);
  assert.equal(all.qualityBreakdown['Bad Loss'], 1);
  assert.equal(all.knownRCount, 3);
  assert.ok(Math.abs(all.totalR - 2.7) < 1e-9);
  assert.ok(Math.abs(all.avgR - 0.9) < 1e-9);

  assert.equal(all.topStrengths[0].label, '等到了关键位置');
  assert.equal(all.topStrengths[0].count, 2);

  const mistakeLabels = all.topMistakes.map(x => x.label);
  assert.ok(mistakeLabels.includes('没到位置提前进'));
  assert.ok(mistakeLabels.includes('拿不住，提前跑了'));
  assert.ok(mistakeLabels.includes('急于回本'));
  assert.ok(!mistakeLabels.includes('None'));
  assert.ok(!mistakeLabels.includes('无明显问题'));
  assert.ok(!mistakeLabels.includes('无明显心理干扰'));
  assert.equal(all.topMistakes.find(x => x.label === '拿不住，提前跑了').count, 2);

  assert.equal(all.entryModelStats.find(x => x.key === 'HTF POI').count, 2);
  assert.equal(all.entryModelStats.find(x => x.key === '直接小周期做').count, 1);
  assert.equal(all.entryModelStats.find(x => x.key === 'Other').count, 1);

  assert.equal(all.signalStats.find(x => x.key === 'full').count, 1);
  assert.equal(all.signalStats.find(x => x.key === 'partial').count, 1);
  assert.equal(all.signalStats.find(x => x.key === 'none').count, 2);

  assert.equal(all.executionStats.find(x => x.key === 'Reaction + Pullback').count, 2);
  assert.equal(all.executionStats.find(x => x.key === '主动跟价入场').count, 1);
  assert.equal(all.executionStats.find(x => x.key === 'Direct POI Entry').count, 1);

  // Alignment stats (T1 = trend_aligned + zone_aligned; T2 = trend_counter + zone_counter)
  assert.equal(all.alignmentStats.find(x => x.key === 'trend_aligned').count, 1);
  assert.equal(all.alignmentStats.find(x => x.key === 'trend_counter').count, 1);
  assert.equal(all.alignmentStats.find(x => x.key === 'zone_aligned').count, 1);
  assert.equal(all.alignmentStats.find(x => x.key === 'zone_counter').count, 1);
  assert.equal(all.alignmentUntaggedCount, 2);

  assert.deepEqual(all.nextActions.map(x => x.tradeId), ['T4', 'T3', 'T1']);

  const singleInsights = UI.computeReviewInsights([
    makeTrade('S1', { reviewModels: ['Single TF'], quality: 'Good Win', actualR: '1.5', executionTF: ['4H'] })
  ]);
  const singleRow = singleInsights.entryModelStats.find(x => x.key === 'Single TF');
  assert.equal(singleRow.count, 1);
  assert.equal(singleRow.label, '只看单一周期');
  assert.equal(singleRow.goodCount, 1);
});

test('single trade prompt excludes custom strategies and history while preserving trade facts and JSON', () => {
  const t = makeTrade('AI-1', {
    symbol: 'ETH/USDT',
    direction: 'Short',
    entry: '3200',
    initialSL: '3250',
    initialTP: '3050',
    actualR: '2.2',
    biasTF: ['1D'],
    executionTF: ['4H'],
    htfBias: 'Bearish',
    poi: ['Premium'],
    reviewModels: ['HTF POI'],
    entryLocation: ['OB'],
    originalPlan: '1D 溢价区看空到达前高 OB',
    entryConditions: ['Sweep', 'Reaction'],
    logicNotes: '4H 扫高点收长上影看跌吞没',
    entryMethods: ['Reaction + Pullback'],
    thesis: '回调挂空'
  });
  const history = [
    t,
    makeTrade('AI-0', { quality: 'Bad Loss', mistake: '拿不住，提前跑了', nextAction: '不到目标不乱平' })
  ];
  const prompt = UI.buildAiPrompt(t, history, '自定义规则：严格等信号 K');
  assert.doesNotMatch(prompt, /自定义规则：严格等信号 K/);
  assert.doesNotMatch(prompt, /拿不住，提前跑了/);
  assert.doesNotMatch(prompt, /不到目标不乱平/);
  assert.match(prompt, /ETH\/USDT/);
  assert.match(prompt, /大周期分析.*看空.*溢价区 Premium/);
  assert.match(prompt, /1D 溢价区看空到达前高 OB/);
  assert.match(prompt, /4H 扫高点收长上影看跌吞没/);
  assert.match(prompt, /流动性清扫 \+ 好信号 K 线/);
  assert.match(prompt, /```json/);

  const singlePrompt = UI.buildAiPrompt(makeTrade('AI-SINGLE', {
    symbol: 'BTC/USDT',
    direction: 'Long',
    executionTF: ['4H'],
    htfBias: 'Bullish',
    poi: ['Discount'],
    reviewModels: ['Single TF'],
    entryLocation: ['FVG'],
    originalPlan: '只看 4H 折价区回踩 FVG',
    entryConditions: ['Sweep', 'Reaction'],
    logicNotes: '4H 扫前低收长下影'
  }), history);
  assert.match(singlePrompt, /只看单一周期/);
  assert.match(singlePrompt, /单一周期 · 趋势与关键位置.*周期 4H/);
  assert.match(singlePrompt, /单一周期 · 盘面反应与触发.*周期 4H/);
});

test('parseAiEvaluation extracts fenced or inline JSON and normalizes Chinese/legacy values', () => {
  const reply = `
点评：这笔空单等到了 1D 关键位，4H 扫完前高出好信号 K 后回调限价进，执行非常标准。

\`\`\`json
{
  "adherence": "完全按计划",
  "quality": "好交易 · 盈利",
  "didWell": ["等到了关键位置", "等齐了信号才进"],
  "mistake": "None",
  "psychology": ["无明显心理干扰"],
  "cause": "",
  "nextAction": "继续保持耐心等待信号"
}
\`\`\`
`;
  const parsed = UI.parseAiEvaluation(reply);
  assert.equal(parsed.adherence, 'Followed Plan');
  assert.equal(parsed.quality, 'Good Win');
  assert.equal(parsed.didWell, '等到了关键位置；等齐了信号才进');
  assert.equal(parsed.mistake, 'None');
  assert.equal(parsed.psychology.length, 1);
  assert.equal(parsed.psychology[0], '无明显心理干扰');
  assert.equal(parsed.nextAction, '继续保持耐心等待信号');
  assert.match(parsed.summary, /点评：这笔空单等到了 1D 关键位/);

  const jsonSummary = UI.parseAiEvaluation('{"quality":"Good Win","summary":"直接总结"}');
  assert.equal(jsonSummary.summary, '直接总结');

  const legacyInline = UI.parseAiEvaluation('结论：{"adherence":"Deviation","quality":"Bad Loss","mistake":"Front Run + 拿不住，提前跑了"}');
  assert.equal(legacyInline.adherence, 'Deviation');
  assert.equal(legacyInline.quality, 'Bad Loss');
  assert.equal(legacyInline.mistake, '没到位置提前进 + 拿不住，提前跑了');

  assert.throws(() => UI.parseAiEvaluation('只有文字没有 JSON'), /JSON/);
  assert.throws(() => UI.parseAiEvaluation(''), /粘贴/);
});

test('review-template.html puts ② 技术分析 before ③ 风控与持仓管理 and keeps valid unique IDs/names', () => {
  for (const id of ['toggle-trade-drawer', 'trade-drawer', 'trade-search', 'prev-trade', 'next-unreviewed', 'strategy-fields', 'entry-location-fields', 'entry-condition-fields', 'logic-basic-fields', 'htf-zone-pills', 'htf-notes-field', 'ltf-notes-field', 'tf-bias-select', 'tf-exec-select', 'tf-quick-picks', 'copy-ai-prompt', 'ai-paste-input', 'apply-ai-paste', 'save-and-next', 'summary-dashboard', 'advanced-legacy-drawer']) {
    assert.ok(html.includes('id="' + id + '"'), 'missing id ' + id);
  }
  assert.ok(html.indexOf('id="section-3"') < html.indexOf('id="section-2"'), '#section-3 (② 技术分析) must come before #section-2 (③ 风控与持仓管理)');
  const sec2Start = html.indexOf('id="section-2"'), sec2End = html.indexOf('</section>', sec2Start);
  assert.ok(!html.slice(sec2Start, sec2End).includes('id="plan-category"'), '#plan-category must not be in #section-2');
  assert.ok(html.slice(html.indexOf('id="advanced-legacy-drawer"')).includes('id="plan-category"'));

  const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map(m => m[1]);
  assert.equal(new Set(ids).size, ids.length, 'duplicate id attributes found in HTML');

  const nonMultiNames = [];
  for (const tag of html.matchAll(/<(input|select|textarea)\b[^>]*>/g)) {
    const str = tag[0];
    if (/type="(?:checkbox|radio)"/.test(str)) continue;
    const m = str.match(/\bname="([^"]+)"/);
    if (m) nonMultiNames.push(m[1]);
  }
  assert.equal(new Set(nonMultiNames).size, nonMultiNames.length, 'duplicate non-checkbox field names in HTML');
});

test('model and engine exports stay intact on ReviewTemplate', () => {
  assert.equal(typeof UI.compactHistory, 'function');
  assert.equal(typeof UI.issueLevel, 'function');
  assert.equal(typeof UI.computeReviewInsights, 'function');
  assert.equal(typeof UI.buildAiPrompt, 'function');
  assert.equal(typeof UI.parseAiEvaluation, 'function');
  assert.equal(UI.normalize, M.normalize);
  assert.equal(typeof E.recalculate, 'function');
});

test('analysis mode is exclusive and selected choices have a visible state', () => {
  const js = fs.readFileSync(path.join(root, 'assets/review-template.js'), 'utf8');
  const css = fs.readFileSync(path.join(root, 'assets/review-template.css'), 'utf8');
  assert.match(js, /mount\('strategy-fields',[\s\S]*label:'分析方式'/);
  assert.match(js, /field\.name === 'reviewModels' && field\.checked && byId\('strategy-fields'\)\?\.contains\(field\)/);
  assert.match(css, /\.daily \.choices :checked\+span[^{]*\{[^}]*background:/);
});

test('timeframe selects bind input+change with stopPropagation and unnamed controls do not trigger form reset', () => {
  const js = fs.readFileSync(path.join(root, 'assets/review-template.js'), 'utf8');
  assert.match(js, /sel\.addEventListener\('input',\s*applyTfSelect\)/);
  assert.match(js, /sel\.addEventListener\('change',\s*applyTfSelect\)/);
  assert.match(js, /if \(event\) event\.stopPropagation\(\)/);
  assert.match(js, /if \(!field\.name && !field\.dataset\.rowField\) return;/);
});

test('opening operation and subsequent exits are directly visible in simple review mode', () => {
  const js = fs.readFileSync(path.join(root, 'assets/review-template.js'), 'utf8');
  const openingMatch = html.match(/id="opening-event"[^>]*>/);
  assert.ok(openingMatch, 'missing #opening-event');
  assert.doesNotMatch(openingMatch[0], /research-only/);
  assert.match(js, /操作 1 · 开仓/);
  assert.match(js, /最终清仓/);
});

test('operation cards provide 6 core 1-click reason pills and compact secondary select', () => {
  const js = fs.readFileSync(path.join(root, 'assets/review-template.js'), 'utf8');
  for (const key of ['原始SL', '原始TP', '分批止盈', '反向力度防御', '心理因素', '操作残余清理']) {
    assert.ok(js.includes(`['${key}'`), 'missing core event reason ' + key);
  }
  assert.match(js, /reason-more-select/);
  assert.match(js, /moreSel\.addEventListener\('input',\s*applyMoreReason\)/);
  assert.match(js, /moreSel\.addEventListener\('change',\s*applyMoreReason\)/);
});

test('trade prompt contains only current trade evidence and no strategy instructions', () => {
  const single = makeTrade('ONE-1', {
    symbol: 'HYPE/USDT',
    direction: 'Short',
    entryTime: '2026-12-04T22:32:11',
    entry: '63.801',
    quantity: '9',
    reviewModels: ['Single TF'],
    executionTF: ['4H'],
    htfBias: 'Bearish',
    poi: ['Premium'],
    didWell: '等到了位置',
    nextAction: '分批止盈后移动保本'
  }, {
    events: [
      { id: 'e1', kind: 'add', executionTime: '2026-12-06T15:28:44', price: '60.074', quantity: '5', note: '顺势加仓' },
      { id: 'e2', kind: 'exit', executionTime: '2026-12-06T18:54:33', price: '62.364', quantity: '14', reason: '主动锁定利润' }
    ]
  });
  const tradePrompt = UI.buildAiTradePrompt(single);
  assert.match(tradePrompt, /HYPE\/USDT/);
  assert.doesNotMatch(tradePrompt, /1UoOt9tHTsJ3NboL-jsAalbwu5hzbmlcY8FXE_XtY8R4/);
  assert.match(tradePrompt, /操作1（开仓）/);
  assert.match(tradePrompt, /操作2（加仓）/);
  assert.match(tradePrompt, /用户原始自评/);
  assert.doesNotMatch(tradePrompt, /我的近期复盘画像/);
  assert.doesNotMatch(tradePrompt, /好坏交易判定红线|分析手册|docs.google|ICT 为核心|Al Brooks|规则版本/);
});

test('AI prompt sits after the review and custom tags & add events are cleanly handled', () => {
  const js = fs.readFileSync(path.join(root, 'assets/review-template.js'), 'utf8');
  assert.ok(html.indexOf('name="nextAction"') < html.indexOf('id="copy-ai-prompt"'), '#copy-ai-prompt should appear after name="nextAction" in #section-6');
  assert.ok(html.indexOf('id="archive-card"') < html.indexOf('id="copy-ai-prompt"'));
  assert.doesNotMatch(html, /copy-ai-context|toggle-ai-rules|copy-archive-prompt|final-review-card/);
  for (const kind of ['locations','signals','good','mistakes']) assert.ok(html.includes('data-custom-kind="' + kind + '"'));
  assert.match(js, /function editCustomTag/);
  assert.match(js, /ADD_EVENT_NOTES/);
  assert.match(js, /event-add/);
  assert.match(js, /本次加仓 \+/);
});

test('conclusion has only self and AI reviews', () => {
  const js = fs.readFileSync(path.join(root, 'assets/review-template.js'), 'utf8');
  for (const id of ['self-review-card', 'ai-review-card', 'archive-card', 'ai-review-diff-badge', 'ai-review-display']) {
    assert.ok(html.includes('id="' + id + '"'), 'missing id ' + id);
  }
  assert.ok(html.indexOf('id="self-review-card"') < html.indexOf('id="ai-review-card"'));
  assert.ok(html.indexOf('id="ai-review-card"') < html.indexOf('id="archive-card"'));
  assert.match(js, /extensions\.aiReview/);
  const aiSyncJs = fs.readFileSync(path.join(root, 'assets/review-template-ai-sync.js'), 'utf8');
  assert.match(aiSyncJs, /'aiReview', 'finalReview', 'gdocArchive'/);
  assert.doesNotMatch(js, /confirm-ai-as-final/);
  assert.doesNotMatch(js, /edit-ai-in-final/);
  assert.doesNotMatch(js, /adopt-ai-review/);
  assert.match(js, /clear-ai-review/);
  assert.match(js, /与自评有分歧/);
});

test('interactive buttons have floating toast notifications and visual button state feedback', () => {
  const js = fs.readFileSync(path.join(root, 'assets/review-template.js'), 'utf8');
  const css = fs.readFileSync(path.join(root, 'assets/review-template.css'), 'utf8');
  for (const id of ['toast-stack', 'footer-save-status']) {
    assert.ok(html.includes('id="' + id + '"'), 'missing id ' + id);
  }
  assert.match(css, /\.toast-stack\s*\{/);
  assert.match(css, /\.is-btn-done/);
  assert.match(css, /\.is-btn-error/);
  assert.match(css, /\.is-btn-loading/);
  assert.match(css, /button:active:not\(:disabled\)/);
  const printBlock = css.slice(css.indexOf('@media print'));
  assert.match(printBlock, /\.toast-stack/);

  for (const fn of ['showToast', 'flashButton', 'setButtonLoading']) {
    assert.ok(js.includes('function ' + fn), 'missing helper ' + fn);
  }
  assert.match(js, /function notice\([\s\S]*showToast\(message,\s*kind/);
  assert.match(js, /copyTextWithFallback[\s\S]*flashButton\(/);
  for (const id of ['save-review', 'save-and-next', 'refresh-trades', 'export-json', 'recalculate', 'apply-ai-paste']) {
    assert.match(js, new RegExp(`byId\\('${id}'\\)\\.onclick[\\s\\S]*?(?:flashButton|goToNextUnreviewed)`), 'missing button feedback for ' + id);
  }
});

test('OKX candidate plan orders container and helpers exist for 1-click SL/TP confirmation', () => {
  const js = fs.readFileSync(path.join(root, 'assets/review-template.js'), 'utf8');
  const basic = html.slice(html.indexOf('id="section-1"'), html.indexOf('id="section-3"'));
  for (const name of ['initialSL', 'initialTP']) {
    assert.equal(html.split('name="' + name + '"').length, 2);
    assert.ok(basic.includes('name="' + name + '"'));
  }
  assert.match(basic, /id="sl-reference"[\s\S]*id="tp-reference"[\s\S]*id="plan-order-candidates"/);
  assert.ok(html.indexOf('id="ltf-detail-drawer"') > html.indexOf('id="advanced-legacy-drawer"'));
  assert.match(js, /candidatePlanOrders/);
  assert.match(js, /function renderPlanCandidates/);
  assert.match(js, /c\.cTime\.slice\(5, 16\)|fullTime\.slice\(5, 16\)/);
  assert.match(js, /全导 /);
  assert.match(js, /OKX 止盈单触发/);
});

test('explicit completion accepts self ratings independently of AI and legacy pending flags', () => {
  const values = { initialSL: '90', initialTP: '120', quality: 'Good Win' };
  const old = makeTrade('LEGACY', values, { extensions: { finalReview: { status: 'pending_verification' } } });
  assert.equal(UI.canCompleteReview(old), true);
  assert.equal(old.extensions.finalReview.status, 'pending_verification');
  assert.equal(UI.canCompleteReview(makeTrade('SELF', values)), true);
  assert.equal(UI.canCompleteReview(makeTrade('OPEN', { ...values, status: 'open' })), false);
  assert.equal(UI.canCompleteReview(makeTrade('AI', { ...values, quality: '' }, { extensions: { aiReview: { quality: 'Good Win' } } })), false);
});

test('OKX references never infer original prices from later orders or overwrite saved prices', () => {
  const opening = { isAtEntry: true, initialSl: '3751', latestSl: '3760', initialTp: '3644.8', modifiedBeforeFirstSeen: true };
  const later = { isAtEntry: false, initialTp: '3671.4' };
  const orders = [later, opening];
  assert.deepEqual(UI.entryReference(orders, 'initialSl'), { price: '3751', modified: true, canceled: false });
  assert.equal(UI.entryReference(orders, 'initialTp').price, '3644.8');
  assert.equal(UI.entryReference([later], 'initialTp'), null);
  assert.equal(UI.entryReference([opening, opening], 'initialSl'), null);
  assert.equal(UI.entryReference([{ ...opening, state: 'canceled' }], 'initialTp').canceled, true);
  assert.equal(UI.entryReference([{ ...opening, initialSl: '' }], 'initialSl'), null);
});

test('daily path keeps two text prompts, prices, risk choices and a single completion action per destination', () => {
  const main = html.slice(html.indexOf('id="section-1"'),html.indexOf('id="section-4"'));
  assert.match(main, /class="derived-grid"[\s\S]*id="target-r"[\s\S]*id="computed-risk"/);
  assert.deepEqual([...main.matchAll(/<textarea[^>]*name="(\w+)"/g)].map(m=>m[1]), ['thesis','nextAction']);
  for (const id of ['sl-basis-field','tp-basis-field','management-actions','issues-drawer']) assert.ok(main.includes('id="'+id+'"'));
  for (const id of ['history-select','entry-formula-preview','toggle-ai-paste','toggle-archive-panel']) assert.ok(!html.includes('id="'+id+'"'));
  const footer = html.match(/<footer class="editor-footer">([\s\S]*?)<\/footer>/)[1];
  assert.deepEqual([...footer.matchAll(/<button[^>]*id="([^"]+)"/g)].map(m=>m[1]), ['copy-ai-prompt','save-review','save-and-next']);
});

test('optional fields remain accessible under closed details', () => {
  const extras = html.slice(html.indexOf('id="extras"'),html.indexOf('id="ai-review-card"'));
  for (const token of ['name="marketCondition"','htf-dol-fields','htf-notes-field','ltf-notes-field','risk-stop-fields','psychology-fields','management-issue-fields','name="cause"']) {
    assert.ok(extras.includes(token),token);
  }
  for (const id of ['extras','archive-card','ai-review-card','manual-supplement','issues-drawer']) {
    const tag = html.match(new RegExp('<details [^>]*id="'+id+'"[^>]*>'))[0];
    assert.doesNotMatch(tag,/\bopen\b/);
  }
});

test('daily quality uses realized results and preserves legacy judgments', () => {
  for (const qualityChoice of ['Good', 'Bad']) {
    for (const [grossPnl, outcome] of [['2','Win'],['1','BE'],['0','Loss']]) {
      const r = makeTrade('daily', { grossPnl, fees: '-1', funding: '-10' }, { extensions: { daily: { qualityChoice } } });
      const rated = UI.applyDailyQuality(r);
      assert.equal(rated.values.quality, qualityChoice + ' ' + outcome);
      assert.equal(UI.canCompleteReview(rated), true);
    }
  }
  const old = makeTrade('legacy', { quality: 'Bad Loss', actualR: '2' });
  assert.equal(UI.applyDailyQuality(old).values.quality, 'Bad Loss');
  for (const [values, qualityChoice] of [[{actualR:'1'},'Pending'], [{},'Good'], [{grossPnl:'2'},'Good'], [{status:'open',actualR:'2'},'Bad']]) {
    const r = UI.applyDailyQuality(makeTrade('unknown', { ...values, reviewState:'reviewed', quality:'Good Win' }, { extensions:{daily:{qualityChoice}} }));
    assert.equal(r.values.quality, '');
    assert.equal(UI.canCompleteReview(r), false);
    assert.equal(UI.isTradeReviewed(r), false);
  }
});

test('daily user patches preserve management and rating choice across sync and re-import', () => {
  const older = makeTrade('sync', { actualR:'1' }, { updatedAt:'2026-12-01T00:00:00Z', extensions:{daily:{qualityChoice:'Good',actionsTaken:['推保本']}} });
  const newer = makeTrade('sync', { actualR:'1' }, { updatedAt:'2026-12-02T00:00:00Z', extensions:{daily:{qualityChoice:'Bad',actionsTaken:['全程未干预']}} });
  const payload = r => ({reviews:{sync:UI.extractReviewPatch(UI.applyDailyQuality(r))}});
  const patch = UI.mergeUserSyncPayloads(payload(older), payload(newer)).merged.reviews.sync;
  assert.deepEqual(patch.extensions.daily,newer.extensions.daily);
  assert.equal(patch.values.quality,'Bad Win');
  const refreshed = UI.mergeReview(patch, makeTrade('sync',{grossPnl:'-1',fees:'0'}));
  assert.equal(refreshed.values.quality,'Bad Loss');
  assert.deepEqual(refreshed.extensions.daily.actionsTaken,['全程未干预']);
});

test('basis comparison excludes unmarked and legacy observations and keeps distinct executions', () => {
  const marked = { extensions:{daily:{basisRecorded:true}} };
  const stats = UI.computeReviewInsights([
    makeTrade('1',{entryConditions:['Sweep'],actualR:'2',entryMethods:['Breakout Entry']},marked),
    makeTrade('2',{entryConditions:['LocationOnly'],actualR:'0',entryMethods:['Spontaneous']},marked),
    makeTrade('3',{entryConditions:[],actualR:'10'},marked),
    makeTrade('4',{entryConditions:['Reaction'],actualR:'10'}),
    makeTrade('5',{entryConditions:['Sweep'],status:'open',actualR:'10'},marked)
  ]);
  assert.equal(stats.basisStats.find(row=>row.key==='Sweep-used').avgR,2);
  assert.equal(stats.basisStats.find(row=>row.key==='Sweep-unselected').avgR,0);
  assert.equal(stats.basisStats.find(row=>row.key==='Reaction-unselected').count,2);
  for (const key of ['Spontaneous','Breakout Entry']) assert.equal(stats.executionStats.find(row=>row.key===key).count,1);
});

const setup = { reviewModels:['HTF POI'], biasTF:['4H'], executionTF:['1H'], entryMethods:['Reaction + Pullback'] };

test('entry groups split explicit pullbacks and use only closed trades with net R for the mean', () => {
  const trade = (id,pullback,netR,values={}) => makeTrade(id,{...setup,...values},{
    extensions:{daily:{pullback}}, research:{account:{netR,afterFeesR:7},simulation:{grossR:9}}
  });
  const stats = UI.computeReviewInsights([
    trade('1','主波段 50%',2),trade('2','信号 K 50%',0),trade('3','局部波段 50%',-1),
    trade('4','',null,{actualR:'6',entryLocation:['OTE']}),trade('5','OTE',4,{status:'open'}),
    trade('6','OTE',3,{biasTF:[]}),trade('7','OTE',3,{entryMethods:['Breakout Entry','Direct POI Entry']})
  ]);
  assert.deepEqual(stats.patternStats.map(r=>[r.label,r.count,r.knownRCount,r.avgR]),[['4H → 1H · 多 · 确认后回调挂单',4,3,1/3]]);
  assert.deepEqual(stats.pullbackStats.map(r=>r.avgR).sort(),[-1,0,2]);
});

test('reminder uses the latest earlier close with matching setup and personal action only', () => {
  const trade = (id,exitTime,values={},pullback='OTE') => makeTrade(id,{...setup,exitTime,nextAction:id,...values},{
    provenance:{userEditedKeys:['nextAction']}, extensions:{daily:{pullback}}
  });
  const current = trade('current','2026-12-01T12:00:00');
  const before = '2026-12-01T09:59:00';
  const archived = trade('import',before);
  archived.provenance.userEditedKeys = [];
  const excluded = [current,archived,trade('overlap','2026-12-01T10:01:00'),trade('unknown',''),
    trade('short',before,{direction:'Short'}),trade('tf',before,{biasTF:['1D']}),trade('other',before,{},'信号 K 50%'),
    trade('plan',before,{status:'pending'}),trade('different',before,{entryMethods:['Direct POI Entry']})];
  assert.equal(UI.previousAction(current,excluded),undefined);
  const last = trade('last','2026-12-01T01:30:00Z');
  assert.equal(UI.previousAction(current,[last,...excluded,trade('older','2026-12-01T09:00:00')]),last);
  assert.equal(UI.extractReviewPatch(last).extensions.daily.pullback,'OTE');
  assert.match(UI.buildAiTradePrompt(last),/挂单回调参考：OTE/);
  assert.doesNotMatch(UI.buildAiTradePrompt(trade('break',before,{entryMethods:['Breakout Entry']})),/挂单回调参考/);
});
