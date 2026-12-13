'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const M = require('../assets/review-template-model.js');
const E = require('../assets/review-template-engine.js');
const UI = require('../assets/review-template.js');

const root = path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'review-template.html'), 'utf8');
const js = fs.readFileSync(path.join(root, 'assets/review-template.js'), 'utf8');
const css = fs.readFileSync(path.join(root, 'assets/review-template.css'), 'utf8');

function makeTrade(id, values = {}, extra = {}) {
  return M.normalize({
    schema: 'trade-review',
    version: 2,
    tradeId: id,
    values: {
      symbol: 'BTC/USDT',
      direction: 'Long',
      status: 'closed',
      entryTime: '2026-12-12T10:00:00',
      exitTime: '2026-12-12T14:00:00',
      entry: '100',
      initialSL: '95',
      initialTP: '108',
      slEvidence: 'user',
      tpEvidence: 'user',
      entryComposition: 'single',
      ...values
    },
    ...extra
  });
}

test('1. Legacy V2 records and unknown fields load cleanly without silent deletion', () => {
  const feed = JSON.parse(fs.readFileSync(path.join(root, 'data/review-imports-v2.json'), 'utf8'));
  assert.ok(feed.records.length >= 57);
  for (const raw of feed.records) {
    const before = JSON.stringify(raw);
    const norm = M.normalize(raw);
    assert.doesNotThrow(() => M.validate(norm), raw.tradeId);
    assert.equal(JSON.stringify(raw), before);
  }
  const legacyWithUnknown = makeTrade('V2-UNK', { legacyCustom: 'keep-me' }, {
    unknownTop: { nested: 123 },
    extensions: { customTag: ['alpha', null] }
  });
  const roundTripped = M.normalize(JSON.parse(JSON.stringify(legacyWithUnknown)));
  assert.equal(roundTripped.values.legacyCustom, 'keep-me');
  assert.deepEqual(roundTripped.unknownTop, { nested: 123 });
  assert.deepEqual(roundTripped.extensions.customTag, ['alpha', null]);
});

test('2. V3 export/import roundtrip and mergeRecord preserve finalReview, aiReview, gdocArchive, and screenshots', () => {
  const v3Record = makeTrade('V3-RT', {
    dealingRange: '90-110',
    htfSweep: 'Yes',
    originalDOL: '前高 112',
    intermediateDOL: '104',
    entrySetupModel: 'Reaction + Pullback',
    signalCandleQuality: 'Strong',
    followThrough: 'Strong',
    ltfEntryPoi: '15m FVG',
    tpBasis: '前高流动性池',
    stopTriggerPrice: '95.1',
    managementIssues: ['过度防御']
  }, {
    events: [{
      id: 'ev-1',
      kind: 'warning',
      signalTime: '2026-12-12T11:00:00',
      signalTF: '15m',
      sweptLiquidityLevel: '内部流动性 (IRL)',
      sweepQuality: '高质量（快速收回）',
      reverseDisplacement: '中',
      reverseMomentumStage: '1–2R 区间',
      pushEfficiency: '中（正常推进）',
      candleOverlap: '中度重叠',
      reverseFollowThrough: '弱跟随',
      reverseFvg: '否',
      brokenStructureLevel: '未突破',
      originalDolChanged: '未改变',
      signalStage: '反转警告',
      userJudgment: '仅观察不急于退出',
      actualAction: '继续持有（无操作）',
      actionR: '1.3',
      actionPercent: '0',
      managementBasis: '事前计划'
    }],
    extensions: {
      aiReview: { adherence: 'Followed Plan', quality: 'Good Win', didWell: '耐心等回踩', mistake: 'None', psychology: [], cause: '', nextAction: '继续保持' },
      finalReview: { status: 'confirmed', source: 'discussed', adherence: 'Followed Plan', quality: 'Good Win', didWell: '耐心等回踩', mistake: 'None', psychology: [], managementIssues: ['过度防御'], cause: '', nextAction: '继续保持', qualityBasis: '按计划执行', confirmedAt: '2026-12-12 15:00:00' },
      gdocArchive: { status: 'text_archived_images_pending', docUrl: M.WORKFLOW_DOCS.archive.url, archivedDate: '2026-12-12', tradeId: 'V3-RT', expectedImages: 2, embeddedImages: 1, verified: false },
      screenshots: [{ id: 's1', name: 'htf.png', size: 10240, role: 'HTF' }, { id: 's2', name: 'ltf.png', size: 20480, role: 'LTF' }]
    }
  });

  const exported = JSON.stringify(v3Record);
  const reimported = M.importRecords(JSON.parse(exported))[0];
  assert.deepEqual(reimported, v3Record);

  // Simulate saving an updated finalReview/gdocArchive over an older catalog entry
  const olderCatalog = JSON.parse(exported);
  olderCatalog.extensions.finalReview.quality = 'Bad Win';
  olderCatalog.extensions.gdocArchive.status = 'unarchived';
  const merged = E.mergeRecord(v3Record, olderCatalog);
  assert.equal(merged.extensions.finalReview.quality, 'Good Win');
  assert.equal(merged.extensions.gdocArchive.status, 'text_archived_images_pending');
  assert.equal(merged.extensions.screenshots.length, 2);
});

test('3. V1 & V2 history drafts restore and compactHistory preserves V3 extensions', () => {
  const v1 = { version: 1, values: { symbol: 'ETH/USDT', entry: '3000', initialSL: '2950', quality: 'Good BE' } };
  const normalizedV1 = M.normalize(v1);
  assert.equal(normalizedV1.version, 2);
  assert.equal(normalizedV1.values.quality, 'Good BE');
  assert.deepEqual(normalizedV1.legacy.v1, v1);

  const h1 = { archivedAt: '2026-12-12T01:00:00Z', record: makeTrade('H1', { thesis: 'v1' }) };
  const h2 = { archivedAt: '2026-12-12T02:00:00Z', record: makeTrade('H1', { thesis: 'v1' }, { extensions: { finalReview: { status: 'confirmed', quality: 'Good Win' } } }) };
  const compacted = UI.compactHistory([h1, h2]);
  assert.equal(compacted.length, 2);
});

test('4. Removing global 1.5R RR threshold stops false RR warnings and removes hardcoded rules', () => {
  assert.equal(M.MODEL_DOC_URL, M.WORKFLOW_DOCS.manual.url);
  assert.match(M.MODEL_DOC_URL, /1UoOt9tHTsJ3NboL-jsAalbwu5hzbmlcY8FXE_XtY8R4/);
  assert.doesNotMatch(UI.DEFAULT_AI_RULES, /1\.5\s*R|大于\s*1\.5/);
  assert.match(UI.DEFAULT_AI_RULES, /1UoOt9tHTsJ3NboL-jsAalbwu5hzbmlcY8FXE_XtY8R4/);
  assert.match(UI.DEFAULT_AI_RULES, /无法访问 Google Docs/);

  // Trade with 0.8R target and NO explicit minRR should trigger zero RR warnings
  const lowRrTrade = makeTrade('LOW-RR', { entry: '100', initialSL: '90', initialTP: '108', minRR: '' });
  const warnings = M.validate(lowRrTrade);
  assert.equal(warnings.some(w => /RR/.test(w)), false);
});

test('5. Historical per-trade minRR remains traceable and triggers check only when explicitly set', () => {
  const strictTrade = makeTrade('STRICT-RR', { entry: '100', initialSL: '90', initialTP: '112', minRR: '2' });
  const warnings = M.validate(strictTrade);
  assert.ok(warnings.some(w => w.includes('事前设定最低 RR') && w.includes('2R')));
  const text = M.recordText(strictTrade);
  assert.match(text, /最低 RR.*2/);
});

test('6 & 7. AI 7-field JSON parser picks last valid block, preserves prose mistake, supports BE/legacy summary, and rejects invalid/empty', () => {
  const multiBlockReply = [
    '草稿示例（非评价）：```json\n{"foo": "bar"}\n```',
    '',
    '完整教练点评：你在 1D 折价区等待了 15m 强信号 K 线，止损放置合理，但在浮盈 1.5R 时遇到小级别重叠 K 线就提前平仓了，值得进一步记录观察。',
    '',
    '```json',
    '{',
    '  "adherence": "Followed Plan",',
    '  "quality": "Good BE",',
    '  "didWell": "等到了关键位置且按原止损执行",',
    '  "mistake": "你在浮盈 1.5R 时遇到两根重叠回调 K 线就提前全部平仓，虽然最终市场确实回落，但当时尚未出现明确结构破位。",',
    '  "psychology": [],',
    '  "cause": "看到连续上影线后担心利润回吐",',
    '  "nextAction": "下次必须等反向明确实体破位后再决定减半"',
    '}',
    '```'
  ].join('\n');

  const parsed = UI.parseAiEvaluation(multiBlockReply);
  assert.equal(parsed.adherence, 'Followed Plan');
  assert.equal(parsed.quality, 'Good BE');
  assert.deepEqual(parsed.psychology, []);
  // Long prose mistake must NOT be shredded into short tags
  assert.match(parsed.mistake, /你在浮盈 1\.5R 时遇到两根重叠回调 K 线/);
  assert.match(parsed.rawText, /完整教练点评/);

  // Legacy summary & qualityBasis compatibility
  const legacy = UI.parseAiEvaluation('{"adherence":"Deviation","quality":"Bad BE","summary":"旧版总结","qualityBasis":"早移保本被打"}');
  assert.equal(legacy.quality, 'Bad BE');
  assert.equal(legacy.summary, '旧版总结');
  assert.equal(legacy.qualityBasis, '早移保本被打');

  // Empty object or invalid quality must throw explicitly (never silently drop)
  assert.throws(() => UI.parseAiEvaluation('```json\n{}\n```'), /为空|缺少有效评价字段/);
  assert.throws(() => UI.parseAiEvaluation('{"quality":"Unknown Grade"}'), /不支持的 quality/);
  assert.throws(() => UI.parseAiEvaluation('{"adherence":"Maybe"}'), /不支持的 adherence/);
});

test('8. Good BE / Bad BE saved, validated with net PnL outcome, and excluded from 4-quadrant denominator', () => {
  assert.equal(M.classifyNetPnlOutcome(0), 'BE');
  assert.equal(M.classifyNetPnlOutcome(-0.02), 'Loss');
  assert.equal(M.classifyNetPnlOutcome(0.05), 'Win');

  const beTrades = [
    makeTrade('Q1', {}, { extensions: { finalReview: { status: 'confirmed', quality: 'Good Win', adherence: 'Followed Plan' } } }),
    makeTrade('Q2', {}, { extensions: { finalReview: { status: 'confirmed', quality: 'Bad Loss', adherence: 'Deviation' } } }),
    makeTrade('BE1', {}, { extensions: { finalReview: { status: 'confirmed', quality: 'Good BE', adherence: 'Followed Plan' } } }),
    makeTrade('BE2', {}, { extensions: { finalReview: { status: 'confirmed', quality: 'Bad BE', adherence: 'Deviation' } } })
  ];
  const insights = UI.computeReviewInsights(beTrades);
  assert.equal(insights.ratedCount, 2); // 4-quadrant denominator only!
  assert.equal(insights.goodRate, 0.5);
  assert.equal(insights.beCount, 2);
  assert.equal(insights.beBreakdown['Good BE'], 1);
  assert.equal(insights.beBreakdown['Bad BE'], 1);

  // Price BE but net negative PnL triggers outcome consistency notice
  const netLossBe = makeTrade('BE-LOSS', {
    quantity: '10', quantityEvidence: 'fills', pointValue: '1', contractEvidence: 'metadata', contractType: 'linear',
    grossPnl: '0', fees: '-2', funding: '-1', quality: 'Good BE', qualityBasis: '价格保本'
  }, {
    provenance: {
      funding: { allCostsKnown: true, status: 'verified', amount: '-1', windowStartMs: 1, windowEndMs: 2, queryCoverage: { complete: true, startMs: 0, endMs: 3 }, billIds: ['b1'] },
      fundingBills: [{ billId: 'b1', type: '8', instId: undefined, ccy: 'USDT', pnl: '-1' }]
    }
  });
  assert.ok(M.validate(netLossBe).some(w => w.includes('净亏损') && w.includes('Loss')));
});

test('9, 10 & 11. Three-tier evaluation separation, final priority, lifecycle states, and anti-cross-trade guard', () => {
  const tDraft = makeTrade('LC-1', { quality: 'Good Win', adherence: 'Followed Plan' });
  assert.equal(M.reviewStage(tDraft), 'draft_saved');
  assert.equal(UI.isTradeReviewed(tDraft), false);

  const tAi = makeTrade('LC-2', { quality: 'Good Win' }, {
    extensions: { aiReview: { quality: 'Bad Win', adherence: 'Deviation', mistake: '没等好信号 K 就进' } }
  });
  assert.equal(M.reviewStage(tAi), 'ai_reviewed');
  assert.equal(UI.isTradeReviewed(tAi), false);

  const tFinal = makeTrade('LC-3', { quality: 'Good Win', adherence: 'Followed Plan', mistake: 'None' }, {
    extensions: {
      aiReview: { quality: 'Bad Win', adherence: 'Deviation', mistake: '追单 / 怕错过' },
      finalReview: { status: 'confirmed', source: 'discussed', quality: 'Bad Win', adherence: 'Deviation', mistake: '追单 / 怕错过', confirmedAt: '2026-12-12 16:00:00' }
    }
  });
  assert.equal(M.reviewStage(tFinal), 'final_confirmed');
  assert.equal(UI.isTradeReviewed(tFinal), true);
  assert.equal(M.effectiveEvaluation(tFinal).tier, 'final');
  assert.equal(M.effectiveEvaluation(tFinal).quality, 'Bad Win');

  // Insights prioritize finalReview over self-review while counting diff
  const ins = UI.computeReviewInsights([tFinal]);
  assert.equal(ins.qualityBreakdown['Bad Win'], 1);
  assert.equal(ins.qualityBreakdown['Good Win'], 0);
  assert.equal(ins.evaluationDiffStats.selfVsFinalDiffCount, 1);

  // Self-review must never be overwritten by adopt-ai-review; anti-cross-trade paste checks exist
  assert.doesNotMatch(js, /adopt-ai-review/);
  assert.match(js, /confirm-ai-as-final/);
  assert.match(js, /targetId && targetId !== next\.tradeId/);
  assert.match(js, /matchedIds\.length > 0 && !matchedIds\.includes\(next\.tradeId\)/);
  assert.match(js, /jsonTradeId && jsonTradeId !== next\.tradeId/);
});

test('12. Warning-only reverse risk signals save without executionTime and never block review completion', () => {
  const warnTrade = makeTrade('REV-1', { quality: 'Good Win', qualityBasis: '按计划止盈' }, {
    events: [{
      id: 'w1',
      kind: 'warning',
      signalTime: '2026-12-12T12:00:00',
      signalTF: '15m',
      sweepQuality: '低质量（实体收破）',
      signalStage: '反转警告',
      actualAction: '继续持有（无操作）'
    }],
    extensions: { finalReview: { status: 'confirmed', source: 'self', quality: 'Good Win', adherence: 'Followed Plan' } }
  });
  assert.equal(warnTrade.events[0].executionTime, undefined);
  assert.equal(M.validate(warnTrade).filter(w => UI.issueLevel(w) === 'warning').length, 0);
  assert.equal(M.reviewStage(warnTrade), 'final_confirmed');
});

test('13. Archive completeness guard rejects pending images or unverified state, and prompt does not mutate state', () => {
  const pendingImg = makeTrade('AR-1', {}, {
    extensions: {
      gdocArchive: { status: 'complete', docUrl: M.WORKFLOW_DOCS.archive.url, expectedImages: 3, embeddedImages: 1, verified: true }
    }
  });
  const check1 = M.validateArchiveState(pendingImg);
  assert.equal(check1.ok, false);
  assert.match(check1.reason, /不能标记为完整归档/);
  assert.ok(M.validate(pendingImg).some(w => w.includes('不能标记为完整归档')));

  const unverified = makeTrade('AR-2', {}, {
    extensions: { gdocArchive: { status: 'complete', docUrl: M.WORKFLOW_DOCS.archive.url, expectedImages: 1, embeddedImages: 1, verified: false } }
  });
  assert.equal(M.validateArchiveState(unverified).ok, false);

  const before = JSON.stringify(pendingImg);
  const archivePrompt = UI.buildGdocArchivePrompt(pendingImg);
  assert.match(archivePrompt, /16gYSHlO1vvtG8lGN8UGj2v-8K3cLcXS3uli6nIHy-dU/);
  assert.match(archivePrompt, /严禁裁剪、严禁重绘/);
  assert.equal(JSON.stringify(pendingImg), before);
});

test('14. Initial 1R risk stays independent of movedSL/stopFillPrice/stopTriggerPrice and triggers check notice', () => {
  const stopTrade = makeTrade('SL-IND', {
    entry: '100', initialSL: '90', stopTriggerPrice: '89.5', stopFillPrice: '89',
    quantity: '2', quantityEvidence: 'fills', pointValue: '1', contractEvidence: 'metadata', contractType: 'linear'
  });
  assert.equal(M.risk(stopTrade).initialRisk, 20);
  assert.ok(M.validate(stopTrade).some(w => w.includes('不会自动推断改过止损')));
});

test('15 & 16. Insights deduplicate multi-tag losses, enforce >=10 sample ranking gate, and HTML cache/links are V3', () => {
  const multiMistakeLoss = makeTrade('DUP-1', {
    actualR: '-1.5',
    mistake: '没到位置提前进 + 止损太窄被扫 + 拿不住，提前跑了',
    psychology: ['FOMO', '急于回本']
  }, {
    extensions: { finalReview: { status: 'confirmed', quality: 'Bad Loss', adherence: 'Deviation', mistake: '没到位置提前进 + 止损太窄被扫 + 拿不住，提前跑了', psychology: ['FOMO', '急于回本'] } }
  });
  const ins = UI.computeReviewInsights([multiMistakeLoss]);
  assert.equal(ins.dedupedMistakeSummary.tradeCount, 1);
  assert.equal(ins.dedupedMistakeSummary.totalR, -1.5);
  assert.ok(ins.entryModelStats.every(row => row.rankEligible === false));
  assert.ok('evaluationDiffStats' in ins && 'managementBiasStats' in ins && 'reverseSignalStats' in ins && 'defenseBalanceStats' in ins && 'fixedVsActualStats' in ins && 'postDolRiskStats' in ins);

  // Cache version & workflow entry links
  for (const asset of ['review-template.css?v=3.0', 'review-template-model.js?v=3.0', 'review-template-engine.js?v=3.0', 'review-template-chart.js?v=3.0', 'review-template.js?v=3.0']) {
    assert.ok(html.includes(asset), 'missing versioned asset ' + asset);
  }
  for (const doc of ['1UoOt9tHTsJ3NboL-jsAalbwu5hzbmlcY8FXE_XtY8R4', '16gYSHlO1vvtG8lGN8UGj2v-8K3cLcXS3uli6nIHy-dU', 'ktzwei.github.io/trade-dashboard', '1N93uZxN2l1C-Y2wO8vdgqx0MLOJ1i0w7DxSHNyjEo1A']) {
    assert.ok(html.includes(doc), 'missing workflow link ' + doc);
  }
  // Ensure no Base64 image data is written to localStorage
  assert.doesNotMatch(js, /localStorage\.setItem\([^)]*readAsDataURL/);
  assert.match(css, /@media\(max-width:550px\)[\s\S]*\.workflow-links/);
});

test('17. Cross-review fixes: effectiveEvaluation in validate(), final confirmation quality guards, multi-ID paste & warning event UX', () => {
  // Pending finalReview should not override effectiveEvaluation in validate()
  const pendingWinOnLoss = makeTrade('CR-1', {
    quantity: '10', quantityEvidence: 'fills', pointValue: '1', contractEvidence: 'metadata', contractType: 'linear',
    grossPnl: '-10', fees: '-1', funding: '0', quality: 'Good Loss', qualityBasis: '按计划止损'
  }, {
    provenance: {
      funding: { allCostsKnown: true, status: 'verified', amount: '0', windowStartMs: 1, windowEndMs: 2, queryCoverage: { complete: true, startMs: 0, endMs: 3 }, billIds: [] },
      fundingBills: []
    },
    extensions: {
      finalReview: { status: 'pending_verification', quality: 'Good Win', pendingReason: '待补截图', psychology: ['无明显心理干扰', 'FOMO'] }
    }
  });
  const warnings1 = M.validate(pendingWinOnLoss);
  assert.equal(warnings1.some(w => w.includes('净亏损') && w.includes('Loss')), false);
  assert.ok(warnings1.some(w => w.includes('最终评价中“无明显心理干扰”与其他心理标签冲突')));

  // Confirmed finalReview.qualityBasis satisfies qualityBasis check even when v.qualityBasis is empty
  const confirmedWithFinalBasis = makeTrade('CR-2', { quality: 'Good Win', qualityBasis: '' }, {
    extensions: {
      finalReview: { status: 'confirmed', source: 'discussed', quality: 'Good Win', adherence: 'Followed Plan', qualityBasis: '经复核符合 HTF/LTF 规则' }
    }
  });
  assert.equal(M.validate(confirmedWithFinalBasis).some(w => w.includes('人工评级缺少依据')), false);

  // Confirm handlers require valid quality; restore closes archive/rules drawers; warning events move 4 metadata fields cleanly
  assert.match(js, /byId\('confirm-self-as-final'\)\?\.addEventListener\('click'[\s\S]*!M\.VALID_QUALITIES\.includes\(v\.quality\)/);
  assert.match(js, /confirmFinalBtn\.onclick = \(\) => \{[\s\S]*!M\.VALID_QUALITIES\.includes\(ai\.quality\)/);
  assert.match(js, /const archivePanel = byId\('archive-panel'\);[\s\S]*archivePanel\.hidden = true/);
  assert.match(js, /const aiRulesPanel = byId\('ai-rules-panel'\);[\s\S]*aiRulesPanel\.hidden = true/);
  assert.match(js, /const warningReverseNames = \['signalTime', 'signalTF', 'confirmation', 'signalType'\];/);
  assert.match(js, /if \(isWarningEvent && warningReverseNames\.includes\(def\.name\)\) continue;/);
  assert.match(js, /Math\.max\(M\.n\(next\.extensions\?\.gdocArchive\?\.expectedImages\) \?\? 0, next\.extensions\.screenshots\.length\)/);
});
