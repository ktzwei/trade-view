/* 交易复盘系统 V4 · 分析统计、日常质量评级、历史去重与小结看板渲染模块 */
(function (root) {
  'use strict';

  const M = typeof module === 'object' && module.exports ? require('./review-template-model.js') : root.ReviewModel;
  const E = typeof module === 'object' && module.exports ? require('./review-template-engine.js') : root.ReviewEngine;

  const PLAIN_ENTRY_MODELS = [
    { value: 'HTF POI', label: '大小周期联动', short: '多周期', summary: '大周期定趋势和关键位 → 切小周期看反应再进' },
    { value: 'Single TF', label: '只看单一周期', short: '单周期', summary: '全程只看一个周期（如只看 4H / 1H / 1D），同周期看趋势、关键位与信号' },
    { value: '直接小周期做', label: '直接小周期交易', short: '直接小周期', summary: '不靠大周期关键位，直接看小周期扫流动性 + 信号 K' },
    { value: 'Other', label: '其他 / 临时试单', short: '其他/试单', summary: '消息面、试探新手法，或没按固定框架进' }
  ];
  const PLAIN_MODEL_DISPLAY = {
    ...Object.fromEntries(PLAIN_ENTRY_MODELS.map(x => [x.value, x.label])),
    'Reaction Pullback': '反应后回调（旧）',
    'Strict LTF Pullback': '结构确认后回调（旧）',
    'LTF Confirmation': '低周期确认（旧）',
    '看到信号直接进': '直接小周期做',
    'Direct POI Entry': '到位提前挂单',
    'Reaction + Pullback': '回调挂限价单',
    'Structure Confirmation': '结构确认后回踩（旧）',
    'Breakout Entry': '突破时跟进',
    '主动跟价入场': '直接市价进',
    'Strong Candle + HH': '强阳 + 新高后回调'
  };
  const PLAIN_LOCATIONS = [
    ['前高/前低', '前高/低'],
    ['OB', 'OB'],
    ['FVG', 'FVG/IMB'],
    ['OTE', 'OTE'],
    ['支撑阻力转换', '支撑阻力转换'],
    ['其他关键位', '其他']
  ];
  const PLAIN_LOCATION_DISPLAY = {
    ...Object.fromEntries(PLAIN_LOCATIONS),
    IMB: '失衡区 IMB',
    Breaker: '破坏块 Breaker',
    '信号K线最高点': '信号 K 线高点',
    '信号K线最低点': '信号 K 线低点',
    '信号K线50%': '信号 K 线 50%',
    '结构位': '结构位',
    '其他': '其他'
  };
  const PLAIN_SETUP_SIGNAL_DISPLAY = {
    Sweep: '流动性清扫',
    Displacement: '强势位移 / 大K',
    StructureBreak: '结构破位',
    KeyLevelTouch: '到达关键位',
    OtherSetup: '其他'
  };
  const PLAIN_SIGNAL_DISPLAY = {
    Reaction: '好信号 K 线', Sweep: '流动性清扫', Displacement: '强势位移',
    FollowThrough: '后续跟随良好', Structure: '结构突破 / 转变', BreakRetest: '突破回踩',
    LocationOnly: '仅依据关键位置', OtherBasis: '其他'
  };
  const PLAIN_EXECUTIONS = [
    { value: 'Direct POI Entry', label: '提前挂单', summary: '到预设位置成交，无需额外确认' },
    { value: '主动跟价入场', label: '确认后直接入场', summary: '出现信号后直接进场' },
    { value: 'Reaction + Pullback', label: '确认后回调挂单', summary: '出现信号后等待回调成交' },
    { value: 'Breakout Entry', label: '突破触发入场', summary: '突破指定价格触发' },
    { value: 'Spontaneous', label: '临时入场', summary: '无明确预设条件，临时决定' }
  ];
  const PLAIN_EXECUTION_DISPLAY = Object.fromEntries(PLAIN_EXECUTIONS.map(x => [x.value, x.label]));
  const CORE_SIGNALS = ['Sweep', 'Reaction', 'Displacement'];

  const GOOD_TAGS = ['等到了关键位置', '等齐了信号才进', '止损放得合理', '严格按计划执行', '及时保护了利润', '心态稳没乱动', '成交前重验了逻辑', '按结构变化退出'];
  const MISTAKE_GROUPS = [
    { group: '方向', items: ['趋势判断错误', '逆势交易'] },
    { group: '位置', items: ['位置不好', '回调不充分', '混淆主次波段', '追涨杀跌'] },
    { group: '清扫', items: ['清扫不明显', '清扫对象选择错误'] },
    { group: '信号', items: ['信号弱', '确认不足', '把内部突破当反转', '信号出现太晚'] },
    { group: '入场', items: ['提前入场', '入场太晚', '错过最佳位置', '反向位移后未重验'] },
    { group: '风控', items: ['止损太近', '止损依据不足', '目标不合理'] },
    { group: '管理', items: ['过早推保本', '过早止盈', '随意移动止损', '计划外加仓', '退出未清仓'] },
    { group: '心态', items: ['FOMO', '主观猜测', '赌行情延续'] },
    { group: '执行', items: ['手机看图不完整', '未按计划执行'] },
    { group: '无问题', items: [{ value: 'None', label: '无明显问题' }] }
  ];
  const LEGACY_MISTAKE_MAP = {
    'Front Run': '没到位置提前进',
    'Early Entry': '没等好信号 K 就进',
    'Weak MSB': '没等好信号 K 就进',
    'Internal MSB Only': '没等好信号 K 就进',
    '没等确认急着进': '没等好信号 K 就进',
    'SL Too Tight': '止损太窄被扫',
    'SL Too Wide': '乱改止损 / 扛单',
    'Poor RR': '盈亏比不好还硬做',
    'Early Exit': '拿不住，提前跑了',
    'Poor Risk Management': '乱改止损 / 扛单',
    'Revenge Trade': '急于回本',
    'None': '无明显问题',
    '确认无主要问题': '无明显问题'
  };
  const CATEGORY_DISPLAY = {
    '未分类': '未分类',
    'ICT/SMC主策略': '主策略',
    'PA尝试': '试单 (PA)',
    '消息驱动': '消息驱动',
    '其他': '其他'
  };
  const ZONE_DISPLAY = {
    Discount: '折价区 Discount',
    Premium: '溢价区 Premium',
    Equilibrium: '均衡附近'
  };
  const BIAS_DISPLAY = {
    Bullish: '看多',
    Bearish: '看空',
    Neutral: '震荡',
    Unclear: '不明确'
  };
  const ADHERENCE_DISPLAY = {
    'Followed Plan': '完全按计划',
    'Deviation': '有偏离',
    Partial: '部分偏离',
    Severe: '严重偏离',
    Unknown: '无法确认',
    'Unplanned': '临时起意（没计划）'
  };
  const QUALITY_DISPLAY = {
    'Good Win': '好交易 · 赚了',
    'Good Loss': '好交易 · 亏了',
    'Bad Win': '坏交易 · 赚了',
    'Bad Loss': '坏交易 · 亏了',
    'Good BE': '好交易 · 保本',
    'Bad BE': '坏交易 · 保本',
    'N/A': '不适用'
  };

  function adherenceDiffers(self, ai) {
    if (!self || !ai || self === 'Unknown') return false;
    return (['Partial', 'Severe'].includes(self) ? 'Deviation' : self) !== ai;
  }

  // Pure UI helpers keep the V2 archive envelope and data precision unchanged.
  function compactHistory(history, limit = 40) {
    if (!Array.isArray(history)) throw Error('历史草稿必须为数组。');
    const ordered = history.map((item, index) => {
      const r = item?.record;
      if (!r || typeof r !== 'object' || Array.isArray(r) || !Object.keys(r).length) throw Error('历史草稿结构无效。');
      M.normalize(r);
      return { item, index, time: Date.parse(item.archivedAt || r.updatedAt || '') };
    }).sort((a, b) => Number.isFinite(a.time) && Number.isFinite(b.time) ? a.time - b.time || a.index - b.index : a.index - b.index);
    const seen = new Set(), out = [];
    for (const { item } of ordered.reverse()) {
      const { updatedAt, research, ...snapshot } = item.record, key = E.stable(snapshot);
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(item);
      if (out.length >= limit) break;
    }
    return out.reverse();
  }

  function issueLevel(message) {
    return /SL 来源为用户|人工评级缺少依据|尚未结束.*评级|图示估算|多次建仓逐腿|幅度为原始百分比估算|当前 Entry.*旧回算|回算.*待|心理标签冲突|大小周期联动|止损触发价或实际止损成交价|净盈亏.*归类/.test(message) ? 'info' : 'warning';
  }

  function splitTokens(text, pattern) {
    return String(text || '').split(pattern).map(s => s.trim()).filter(Boolean);
  }

  function isProseMistake(raw) {
    const text = String(raw || '').trim();
    if (!text) return false;
    if (['None', '无', '无明显问题', '确认无主要问题'].includes(text)) return false;
    if (text.includes(' + ')) return false;
    return /[。，！？\n]/.test(text) || text.length > 26;
  }

  function plainMistakeList(raw) {
    if (!raw) return [];
    const text = String(raw).trim();
    if (!text || ['None', '无', '无明显问题', '确认无主要问题'].includes(text)) return [];
    if (isProseMistake(text)) return [text];
    return splitTokens(text, /\s*\+\s*|[；;、]+/).filter(x => x && x !== 'None' && x !== '无明显问题' && x !== '确认无主要问题' && x !== 'other').map(x => LEGACY_MISTAKE_MAP[x] || x);
  }

  function plainMistakeText(raw) {
    if (!raw) return '';
    const text = String(raw).trim();
    if (!text) return '';
    if (['None', '无', '无明显问题', '确认无主要问题'].includes(text)) return '无明显问题';
    if (isProseMistake(text)) return text;
    const tokens = splitTokens(text, /\s*\+\s*|[；;、]+/);
    if (tokens.length === 1 && (tokens[0] === 'None' || tokens[0] === '无明显问题' || tokens[0] === '确认无主要问题')) return '无明显问题';
    return tokens.filter(x => x !== 'other').map(x => LEGACY_MISTAKE_MAP[x] || x).join(' + ');
  }

  function bucketEntryModel(record) {
    const selected = M.entrySelections(record, 'reviewModels');
    const explicit = selected.filter(key => PLAIN_ENTRY_MODELS.some(x => x.value === key));
    if (explicit.length) return explicit;
    const candidates = [...selected, record.values?.reviewModel, record.values?.entryModel, record.values?.entrySetupModel].filter(Boolean);
    const buckets = new Set();
    for (const item of candidates) {
      if (['HTF POI', 'HTF POI Touch', 'Direct POI Entry', 'Reaction Pullback', 'Strict LTF Pullback', 'LTF Confirmation', 'Reaction + Pullback', 'Structure Confirmation', 'Strong Candle + HH'].includes(item)) buckets.add('HTF POI');
      else if (item === 'Single TF' || item === 'Single TF Confirmation') buckets.add('Single TF');
      else if (['直接小周期做', '看到信号直接进', 'Breakout Entry', '主动跟价入场'].includes(item)) buckets.add('直接小周期做');
      else if (item === 'Other') buckets.add('Other');
    }
    if (!buckets.size) buckets.add('未标注');
    return [...buckets];
  }

  function bucketSignalCompleteness(record) {
    const conds = M.entrySelections(record, 'entryConditions');
    const coreHits = CORE_SIGNALS.filter(k => conds.includes(k)).length;
    if (coreHits === 3) return 'full';
    if (coreHits >= 1 || conds.length >= 1) return 'partial';
    return 'none';
  }

  function bucketExecutionMethods(record) {
    const methods = M.entrySelections(record, 'entryMethods');
    const buckets = new Set();
    for (const m of methods) {
      if (m === 'Reaction + Pullback' || m === 'Structure Confirmation') buckets.add('Reaction + Pullback');
      else if (PLAIN_EXECUTION_DISPLAY[m]) buckets.add(m);
    }
    if (!buckets.size) buckets.add('未标注');
    return [...buckets];
  }

  function limitEntry(r) {
    const methods = M.entrySelections(r, 'entryMethods');
    return methods.length === 1 && ['Direct POI Entry', 'Reaction + Pullback'].includes(methods[0]);
  }

  function entryPattern(r) {
    const { reviewModels, entryMethods, direction, biasTF, executionTF } = r.values;
    if (reviewModels?.length !== 1 || entryMethods?.length !== 1 || executionTF?.length !== 1) return '';
    const model = PLAIN_ENTRY_MODELS.slice(0, 3).find(m => m.value === reviewModels[0]);
    const method = PLAIN_EXECUTION_DISPLAY[entryMethods[0]], multi = model?.value === 'HTF POI';
    if (!model || !method || !['Long', 'Short'].includes(direction) || (multi && biasTF?.length !== 1)) return '';
    const period = (multi ? biasTF[0] + ' → ' : model.short + ' ') + executionTF[0];
    return [period, direction === 'Long' ? '多' : '空', method].join(' · ');
  }

  function previousAction(current, records) {
    const pattern = entryPattern(current), start = M.epoch(current.values.entryTime);
    if (!pattern || !Number.isFinite(start)) return;
    let previous, latest = -Infinity;
    for (const r of records) {
      const v = r.values;
      if (r.tradeId === current.tradeId || v.status !== 'closed' || !v.nextAction?.trim() ||
          r.extensions?.daily?.pullback !== current.extensions?.daily?.pullback ||
          !r.provenance.userEditedKeys?.includes('nextAction') || entryPattern(r) !== pattern) continue;
      const exit = M.epoch(v.exitTime);
      if (exit < start && exit > latest) { previous = r; latest = exit; }
    }
    return previous;
  }

  function supplementText(r) {
    const d = r.extensions?.daily || {};
    return [d.reportedR && d.reportedR + 'R', d.reportedFee && '手续费 ' + d.reportedFee + ' USDT',
      d.reportedFunding && '资金费 ' + d.reportedFunding + ' USDT', d.reportedFacts].filter(Boolean).join(' · ');
  }

  function dailyResult(r) {
    const v = r.values;
    if (v.status !== 'closed' || M.noFill(v)) return { outcome: 'unknown', basis: '等待平仓' };
    const gross = M.n(v.grossPnl), fees = M.n(v.fees);
    if (gross !== null && fees !== null) {
      const verified = M.fundingVerified(r);
      return {
        outcome: M.classifyNetPnlOutcome(gross + fees + (verified ? M.n(v.funding) : 0)),
        basis: verified ? '含手续费和资金费' : '扣手续费，未含资金费'
      };
    }
    const recorded = M.n(v.actualR) ?? M.n(r.extensions?.daily?.reportedR);
    return { outcome: M.classifyNetPnlOutcome(recorded), basis: recorded === null ? '盈亏未知' : M.n(v.actualR) === null ? '按手动补录 R' : '按已记录 R' };
  }

  // Recompute only opt-in ratings. Imported six-way ratings retain their original meaning.
  function applyDailyQuality(r) {
    const choice = r.extensions?.daily?.qualityChoice;
    if (!choice) return r;
    const { outcome } = dailyResult(r);
    const quality = ['Good', 'Bad'].includes(choice) && outcome !== 'unknown' ? choice + ' ' + outcome : '';
    return { ...r, values: { ...r.values, quality, ...(!quality ? { reviewState: 'needs_info' } : {}) } };
  }

  function reviewStage(r) {
    const v = r.values;
    if (r.extensions?.daily?.qualityChoice && v.status === 'closed') {
      if (!v.quality || v.qualityPending || v.questions) return 'pending_verification';
      if (r.extensions.finalReview?.status !== 'confirmed') return 'draft_saved';
    }
    if (r.extensions?.finalReview?.status !== 'pending_verification') return M.reviewStage(r);
    return M.reviewStage({ ...r, extensions: { ...r.extensions, finalReview: undefined } });
  }

  function canCompleteReview(r) {
    const stage = reviewStage(r);
    return stage === 'non_applicable' || stage === 'final_confirmed' ||
      (stage !== 'open' && stage !== 'pending_verification' && M.VALID_QUALITIES.includes(r.values.quality));
  }

  function tradeReviewState(r) {
    const v = r.values || {}, stage = reviewStage(r);
    if (stage === 'final_confirmed') return 'reviewed';
    if (v.reviewState === 'reviewed' && !v.questions && !v.qualityPending) return 'reviewed';
    if (stage === 'pending_verification') return 'needs_info';
    return 'unreviewed';
  }

  function isTradeReviewed(r) {
    const v = r?.values || {};
    if (r.extensions?.daily?.qualityChoice && !v.quality) return false;
    if (M.isFinalizedReview(r)) return true;
    if (v.reviewState === 'reviewed') return true;
    return false;
  }

  function computeReviewInsights(records, { scope = 'all' } = {}) {
    const sorted = M.sortRecords((records || []).map(r => applyDailyQuality(M.normalize(r))));
    let filtered = sorted;
    if (scope === 'rated') filtered = sorted.filter(r => { const q = M.effectiveEvaluation(r).quality; return M.QUADRANT_QUALITIES.includes(q) || M.BE_QUALITIES.includes(q); });
    else if (scope === 'recent10') filtered = sorted.slice(0, 10);
    else if (scope === 'recent20') filtered = sorted.slice(0, 20);

    const qualityBreakdown = { 'Good Win': 0, 'Good Loss': 0, 'Bad Win': 0, 'Bad Loss': 0 };
    const beBreakdown = { 'Good BE': 0, 'Bad BE': 0 };
    let reviewedCount = 0, pendingCount = 0, needsInfoCount = 0, unreviewedCount = 0;
    let finalConfirmedCount = 0, aiReviewedCount = 0, legacySelfOnlyCount = 0, draftOnlyCount = 0, pendingVerificationCount = 0, openCount = 0, nonApplicableCount = 0;
    let ratedCount = 0, beCount = 0, goodCount = 0, badCount = 0, beGoodCount = 0, beBadCount = 0;
    let adherenceCount = 0, followedCount = 0;
    let knownRCount = 0, totalR = 0;
    const strengthMap = new Map(), mistakeMap = new Map(), selfMistakeMap = new Map(), aiMistakeMap = new Map(), finalMistakeMap = new Map(), hypothesisMap = new Map();
    const basisMap = new Map(), patternMap = new Map(), pullbackMap = new Map();
    const modelMap = new Map(), signalMap = new Map(), execMap = new Map(), alignMap = new Map(), reverseSignalMap = new Map(), mgmtBiasMap = new Map();
    for (const m of PLAIN_ENTRY_MODELS) modelMap.set(m.value, { key: m.value, label: m.label, short: m.short, count: 0, ratedCount: 0, goodCount: 0, knownRCount: 0, totalR: 0 });
    for (const [k, label] of [['full', '3 个核心信号全齐（扫流动性 + 好信号 K + 后续 K 强）'], ['partial', '满足 1–2 个信号'], ['none', '未标注信号']]) signalMap.set(k, { key: k, label, count: 0, ratedCount: 0, goodCount: 0, knownRCount: 0, totalR: 0 });
    for (const ex of PLAIN_EXECUTIONS) execMap.set(ex.value, { key: ex.value, label: ex.label, count: 0, ratedCount: 0, goodCount: 0, knownRCount: 0, totalR: 0 });
    execMap.set('未标注', { key: '未标注', label: '未标注下单方式', count: 0, ratedCount: 0, goodCount: 0, knownRCount: 0, totalR: 0 });
    for (const [k, label] of [['trend_aligned', '顺大周期趋势'], ['trend_counter', '逆大周期 / 震荡'], ['zone_aligned', '顺区间（折价做多 / 溢价做空）'], ['zone_counter', '逆区间（溢价做多 / 折价做空）']]) {
      alignMap.set(k, { key: k, label, count: 0, ratedCount: 0, goodCount: 0, knownRCount: 0, totalR: 0 });
    }
    let alignmentUntaggedCount = 0;
    const nextActions = [], evalDiffs = [], postDolTrades = [];
    const dedupedMistakeTrades = new Map();
    const overDefenseTrades = new Map(), underDefenseTrades = new Map();
    let selfVsAiTotal = 0, selfVsAiDiffCount = 0, selfVsFinalTotal = 0, selfVsFinalDiffCount = 0, aiVsFinalTotal = 0, aiVsFinalDiffCount = 0;
    let actualKnownCount = 0, fixedResolvedCount = 0, bothCompareCount = 0, actualCompareGrossSum = 0, fixedCompareGrossSum = 0, actualWinCount = 0, fixedWinCount = 0;
    let postDolTotalEvents = 0, postDolWarningOnlyCount = 0, postDolExitCount = 0, postDolAdjustCount = 0;

    const addTokenCount = (map, label, kind, info, hasR, actualR) => {
      const entry = map.get(label) || { label, kind, count: 0, knownRCount: 0, totalR: 0, trades: [] };
      entry.count++;
      if (hasR) { entry.knownRCount++; entry.totalR += actualR; }
      entry.trades.push(info);
      map.set(label, entry);
    };

    for (const r of filtered) {
      const v = r.values || {}, s = M.summary(r), account = s.research?.account || {}, sim = s.research?.simulation || {}, actualWin = s.research?.actual || {};
      const ev = M.effectiveEvaluation(r), stage = reviewStage(r);
      const ai = r.extensions?.aiReview || null, fr = r.extensions?.finalReview || null;
      const actualR = account.netR ?? account.afterFeesR ?? s.cost?.net ?? s.cost?.beforeFunding ?? M.n(v.actualR);
      const hasR = actualR !== null && actualR !== undefined && Number.isFinite(actualR);
      const symbol = v.symbol === 'other' ? (v.customSymbol || '其他') : (v.symbol || v.instrument || '未命名');
      const activeQ = ev.quality || '', activeAdh = ev.adherence || '';
      const info = { tradeId: r.tradeId, symbol, direction: v.direction || '', entryTime: v.entryTime || '', quality: activeQ, evaluationTier: ev.tier, actualR: hasR ? actualR : null };

      if (stage === 'final_confirmed') finalConfirmedCount++;
      else if (stage === 'ai_reviewed') aiReviewedCount++;
      else if (stage === 'draft_saved') draftOnlyCount++;
      else if (stage === 'pending_verification') pendingVerificationCount++;
      else if (stage === 'open') openCount++;
      else if (stage === 'non_applicable') nonApplicableCount++;
      else unreviewedCount++;
      if (ev.tier === 'legacy_self') legacySelfOnlyCount++;

      if (isTradeReviewed(r)) reviewedCount++;
      else pendingCount++;
      const st = tradeReviewState(r);
      if (st === 'needs_info') needsInfoCount++;

      if (hasR) { knownRCount++; totalR += actualR; }
      const isQuadrant = Object.hasOwn(qualityBreakdown, activeQ);
      const isBe = Object.hasOwn(beBreakdown, activeQ);
      if (isQuadrant) {
        qualityBreakdown[activeQ]++;
        ratedCount++;
        if (activeQ === 'Good Win' || activeQ === 'Good Loss') goodCount++;
        else badCount++;
      } else if (isBe) {
        beBreakdown[activeQ]++;
        beCount++;
        if (activeQ === 'Good BE') beGoodCount++;
        else beBadCount++;
      }
      if (['Followed Plan', 'Deviation', 'Partial', 'Severe', 'Unplanned'].includes(activeAdh)) {
        adherenceCount++;
        if (activeAdh === 'Followed Plan') followedCount++;
      }

      const strengths = [...new Set(splitTokens(ev.didWell, /[；;、+\n]+/).filter(x => !['无', '未记录', '无明显', 'none', 'None'].includes(x)))];
      for (const label of strengths) {
        const entry = strengthMap.get(label) || { label, count: 0, trades: [] };
        entry.count++;
        entry.trades.push(info);
        strengthMap.set(label, entry);
      }

      const selfMistakesList = [...new Set(plainMistakeList(v.mistake))];
      for (const label of selfMistakesList) addTokenCount(selfMistakeMap, label, 'self_mistake', info, hasR, actualR);
      if (ai?.mistake) {
        for (const label of [...new Set(plainMistakeList(ai.mistake))]) addTokenCount(aiMistakeMap, label, 'ai_mistake', info, hasR, actualR);
      }
      if (fr?.status === 'confirmed' && fr.mistake) {
        for (const label of [...new Set(plainMistakeList(fr.mistake))]) addTokenCount(finalMistakeMap, label, 'final_mistake', info, hasR, actualR);
      }
      const mgmtTags = [...new Set([...(Array.isArray(ev.managementIssues) ? ev.managementIssues : []), ...(Array.isArray(v.managementIssues) ? v.managementIssues : [])].filter(x => x && x !== '无明显管理问题'))];
      for (const label of mgmtTags) addTokenCount(hypothesisMap, label, 'management_hypothesis', info, hasR, actualR);
      if (ai && (!fr || fr.status !== 'confirmed')) {
        for (const p of (Array.isArray(ai.psychology) ? ai.psychology : []).filter(x => x && x !== '无明显心理干扰')) {
          addTokenCount(hypothesisMap, 'AI 提示心理：' + p, 'ai_hypothesis', info, hasR, actualR);
        }
      }

      const mistakes = [...new Set(plainMistakeList(ev.mistake))];
      const psychs = [...new Set((Array.isArray(ev.psychology) ? ev.psychology : []).filter(x => x && x !== '无明显心理干扰' && x !== '缺乏管理规则'))];
      const combinedIssues = [
        ...mistakes.map(label => ({ label, kind: 'mistake' })),
        ...psychs.filter(label => !mistakes.includes(label)).map(label => ({ label, kind: 'psychology' }))
      ];
      if (combinedIssues.length && !dedupedMistakeTrades.has(r.tradeId)) {
        dedupedMistakeTrades.set(r.tradeId, { hasR, actualR: hasR ? actualR : 0 });
      }
      for (const issue of combinedIssues) addTokenCount(mistakeMap, issue.label, issue.kind, info, hasR, actualR);

      for (const key of bucketEntryModel(r)) {
        const row = modelMap.get(key) || { key, label: '未标注框架', short: '未标注', count: 0, ratedCount: 0, goodCount: 0, knownRCount: 0, totalR: 0 };
        row.count++;
        if (isQuadrant) { row.ratedCount++; if (activeQ === 'Good Win' || activeQ === 'Good Loss') row.goodCount++; }
        if (hasR) { row.knownRCount++; row.totalR += actualR; }
        modelMap.set(key, row);
      }

      const pattern = v.status === 'closed' && entryPattern(r);
      if (pattern) {
        const net = account.netR ?? s.cost.net, anchor = r.extensions?.daily?.pullback;
        const anchorText = anchor === '其他' && r.extensions?.daily?.otherPullback?.trim()
          ? `其他（${r.extensions.daily.otherPullback.trim()}）`
          : anchor;
        const add = (map, label) => addTokenCount(map, label, 'pattern', { ...info, actualR: net }, Number.isFinite(net), net);
        add(patternMap, pattern);
        if (anchor && limitEntry(r)) add(pullbackMap, pattern + ' · ' + anchorText);
      }
      const bases = M.entrySelections(r, 'entryConditions');
      if (r.extensions?.daily?.basisRecorded && bases.length && v.status === 'closed') {
        for (const signal of ['Sweep', 'Reaction']) {
          const used = bases.includes(signal);
          const key = signal + (used ? '-used' : '-unselected');
          const row = basisMap.get(key) || { key, label: PLAIN_SIGNAL_DISPLAY[signal] + (used ? ' · 已选' : ' · 未选'), count: 0, ratedCount: 0, goodCount: 0, knownRCount: 0, totalR: 0 };
          row.count++;
          if (isQuadrant) { row.ratedCount++; if (activeQ.startsWith('Good')) row.goodCount++; }
          if (hasR) { row.knownRCount++; row.totalR += actualR; }
          basisMap.set(key, row);
        }
      }
      const sigKey = bucketSignalCompleteness(r), sigRow = signalMap.get(sigKey);
      sigRow.count++;
      if (isQuadrant) { sigRow.ratedCount++; if (activeQ === 'Good Win' || activeQ === 'Good Loss') sigRow.goodCount++; }
      if (hasR) { sigRow.knownRCount++; sigRow.totalR += actualR; }

      for (const exKey of bucketExecutionMethods(r)) {
        const exRow = execMap.get(exKey);
        exRow.count++;
        if (isQuadrant) { exRow.ratedCount++; if (activeQ === 'Good Win' || activeQ === 'Good Loss') exRow.goodCount++; }
        if (hasR) { exRow.knownRCount++; exRow.totalR += actualR; }
      }

      const alignKeys = [];
      if (['Long', 'Short'].includes(v.direction)) {
        if (['Bullish', 'Bearish', 'Neutral'].includes(v.htfBias)) {
          const isTrend = (v.direction === 'Long' && v.htfBias === 'Bullish') || (v.direction === 'Short' && v.htfBias === 'Bearish');
          alignKeys.push(isTrend ? 'trend_aligned' : 'trend_counter');
        }
        const pois = Array.isArray(v.poi) ? v.poi : [];
        if (pois.includes('Discount') || pois.includes('Premium')) {
          if ((v.direction === 'Long' && pois.includes('Discount')) || (v.direction === 'Short' && pois.includes('Premium'))) alignKeys.push('zone_aligned');
          else alignKeys.push('zone_counter');
        }
      }
      if (!alignKeys.length) alignmentUntaggedCount++;
      for (const aKey of alignKeys) {
        const aRow = alignMap.get(aKey);
        aRow.count++;
        if (isQuadrant) { aRow.ratedCount++; if (activeQ === 'Good Win' || activeQ === 'Good Loss') aRow.goodCount++; }
        if (hasR) { aRow.knownRCount++; aRow.totalR += actualR; }
      }

      if (v.quality && ai?.quality) { selfVsAiTotal++; if (v.quality !== ai.quality) selfVsAiDiffCount++; }
      if (v.quality && fr?.status === 'confirmed' && fr.quality) { selfVsFinalTotal++; if (v.quality !== fr.quality) selfVsFinalDiffCount++; }
      if (ai?.quality && fr?.status === 'confirmed' && fr.quality) { aiVsFinalTotal++; if (ai.quality !== fr.quality) aiVsFinalDiffCount++; }
      if ((v.quality && ai?.quality && v.quality !== ai.quality) || (v.quality && fr?.status === 'confirmed' && fr.quality && v.quality !== fr.quality) || adherenceDiffers(v.adherence, ai?.adherence)) {
        evalDiffs.push({ tradeId: r.tradeId, symbol, entryTime: v.entryTime || '', selfQuality: v.quality || '', aiQuality: ai?.quality || '', finalQuality: fr?.status === 'confirmed' ? (fr.quality || '') : '', selfAdherence: v.adherence || '', aiAdherence: ai?.adherence || '', finalAdherence: fr?.status === 'confirmed' ? (fr.adherence || '') : '' });
      }

      for (const tag of mgmtTags) addTokenCount(mgmtBiasMap, tag, 'management_tag', info, hasR, actualR);
      const grossDiff = M.n(s.research?.managementComparison?.grossRDifference);
      if (mgmtTags.some(t => ['过度防御', '过早移至保本', '止损移动过紧'].includes(t))) {
        overDefenseTrades.set(r.tradeId, { hasR, actualR: hasR ? actualR : 0, grossDiff });
      }
      if (mgmtTags.some(t => ['低估反向风险', '反向信号后延迟处理'].includes(t))) {
        underDefenseTrades.set(r.tradeId, { hasR, actualR: hasR ? actualR : 0, grossDiff });
      }

      for (const e of r.events || []) {
        const hasReverseInfo = e.sweepQuality || e.reverseDisplacement || e.signalStage || e.actualAction || e.reverseMomentumStage || e.originalDolChanged;
        if (hasReverseInfo) {
          const sq = e.sweepQuality || '未知', act = e.actualAction || (e.kind === 'warning' ? '继续持有（无操作）' : e.kind === 'adjust' ? '移动止损保护' : e.reason || '未记录');
          const key = sq + ' → ' + act;
          const row = reverseSignalMap.get(key) || { key, sweepQuality: sq, action: act, count: 0, ratedCount: 0, goodCount: 0, knownRCount: 0, totalR: 0 };
          row.count++;
          if (isQuadrant) { row.ratedCount++; if (activeQ === 'Good Win' || activeQ === 'Good Loss') row.goodCount++; }
          if (hasR) { row.knownRCount++; row.totalR += actualR; }
          reverseSignalMap.set(key, row);
        }
        if (['反向力度防御', '结构破位防御', '反向信号后延迟退出', '心理因素', '移动止损'].includes(e.reason)) {
          addTokenCount(mgmtBiasMap, '事件：' + e.reason, 'event_reason', info, hasR, actualR);
        }
        if (e.reverseMomentumStage === '近期 DOL 兑现后' || e.originalDolChanged === '已兑现') {
          postDolTotalEvents++;
          if (e.kind === 'warning') postDolWarningOnlyCount++;
          else if (e.kind === 'exit') postDolExitCount++;
          else if (e.kind === 'adjust') postDolAdjustCount++;
          if (!postDolTrades.some(x => x.tradeId === r.tradeId)) postDolTrades.push(info);
        }
      }

      const actGross = M.n(account.grossR), simGross = M.n(sim.grossR);
      if (actualWin.mfe?.state && actualWin.mfe.state !== 'unknown') actualKnownCount++;
      if (['sl', 'tp'].includes(sim.outcome)) fixedResolvedCount++;
      if (actGross !== null && simGross !== null && ['sl', 'tp'].includes(sim.outcome) && v.status === 'closed') {
        bothCompareCount++;
        actualCompareGrossSum += actGross;
        fixedCompareGrossSum += simGross;
        if (actGross > 0) actualWinCount++;
        if (simGross > 0) fixedWinCount++;
      }

      const nextText = String(ev.nextAction || '').trim();
      if (nextText) nextActions.push({ ...info, text: nextText });
    }

    const finalizeStats = map => [...map.values()].map(row => ({
      ...row,
      goodRate: row.ratedCount ? row.goodCount / row.ratedCount : null,
      avgR: row.knownRCount ? row.totalR / row.knownRCount : null,
      rankEligible: row.knownRCount >= 10
    }));
    const sortByCount = map => [...map.values()].sort((a, b) => b.count - a.count || a.totalR - b.totalR);
    const summarizeDefenseMap = map => {
      const vals = [...map.values()];
      const knownR = vals.filter(x => x.hasR);
      const diffs = vals.filter(x => x.grossDiff !== null);
      return {
        tradeCount: vals.length,
        knownRCount: knownR.length,
        totalR: knownR.length ? knownR.reduce((s, x) => s + x.actualR, 0) : null,
        avgGrossDiff: diffs.length ? diffs.reduce((s, x) => s + x.grossDiff, 0) / diffs.length : null
      };
    };
    const dedupedKnown = [...dedupedMistakeTrades.values()].filter(x => x.hasR);

    return {
      scope,
      total: filtered.length,
      reviewedCount,
      pendingCount,
      needsInfoCount,
      unreviewedCount,
      finalConfirmedCount,
      aiReviewedCount,
      legacySelfOnlyCount,
      draftOnlyCount,
      pendingVerificationCount,
      openCount,
      nonApplicableCount,
      ratedCount,
      beCount,
      goodCount,
      badCount,
      beGoodCount,
      beBadCount,
      goodRate: ratedCount ? goodCount / ratedCount : null,
      qualityBreakdown,
      beBreakdown,
      adherenceCount,
      followedCount,
      adherenceRate: adherenceCount ? followedCount / adherenceCount : null,
      knownRCount,
      totalR: knownRCount ? totalR : null,
      avgR: knownRCount ? totalR / knownRCount : null,
      topStrengths: [...strengthMap.values()].sort((a, b) => b.count - a.count),
      topMistakes: sortByCount(mistakeMap),
      selfMistakes: sortByCount(selfMistakeMap),
      aiMistakes: sortByCount(aiMistakeMap),
      finalMistakes: sortByCount(finalMistakeMap),
      researchHypotheses: sortByCount(hypothesisMap),
      dedupedMistakeSummary: {
        tradeCount: dedupedMistakeTrades.size,
        knownRCount: dedupedKnown.length,
        totalR: dedupedKnown.length ? dedupedKnown.reduce((s, x) => s + x.actualR, 0) : null
      },
      entryModelStats: finalizeStats(modelMap),
      signalStats: finalizeStats(signalMap),
      patternStats: finalizeStats(patternMap).sort((a, b) => b.count - a.count),
      pullbackStats: finalizeStats(pullbackMap).sort((a, b) => b.count - a.count),
      basisStats: finalizeStats(basisMap),
      executionStats: finalizeStats(execMap),
      alignmentStats: finalizeStats(alignMap),
      alignmentUntaggedCount,
      evaluationDiffStats: { selfVsAiTotal, selfVsAiDiffCount, selfVsFinalTotal, selfVsFinalDiffCount, aiVsFinalTotal, aiVsFinalDiffCount, diffs: evalDiffs },
      managementBiasStats: sortByCount(mgmtBiasMap),
      reverseSignalStats: finalizeStats(reverseSignalMap),
      defenseBalanceStats: { overDefense: summarizeDefenseMap(overDefenseTrades), underDefense: summarizeDefenseMap(underDefenseTrades) },
      fixedVsActualStats: {
        actualKnownCount,
        fixedResolvedCount,
        bothCompareCount,
        actualAvgGrossR: bothCompareCount ? actualCompareGrossSum / bothCompareCount : null,
        fixedAvgGrossR: bothCompareCount ? fixedCompareGrossSum / bothCompareCount : null,
        avgGrossRDifference: bothCompareCount ? (actualCompareGrossSum - fixedCompareGrossSum) / bothCompareCount : null,
        actualWinCount,
        fixedWinCount
      },
      postDolRiskStats: { totalEvents: postDolTotalEvents, warningOnlyCount: postDolWarningOnlyCount, exitCount: postDolExitCount, adjustCount: postDolAdjustCount, trades: postDolTrades },
      nextActions
    };
  }

  function renderSummaryDashboard({ box, catalog, catalogLabel, summaryScope, setSummaryScope, summaryTab = 'focus', setSummaryTab, jumpToTrade, fmt, el }) {
    if (!box) return;
    box.replaceChildren();
    const activeTab = ['focus', 'strategy', 'research'].includes(summaryTab) ? summaryTab : 'focus';
    const switchTab = tab => { if (typeof setSummaryTab === 'function') setSummaryTab(tab); };

    // 1. 顶部总览卡：标题 + 范围筛选 + 4 项精炼 KPI + 内嵌四象限分布条
    const hero = el('section', 'summary-hero');
    const heroHead = el('div', 'summary-hero-head');
    const titleWrap = el('div');
    titleWrap.append(
      el('h2', '', '复盘小结'),
      el('p', 'hint', '先看重点与开单前提醒，再按需切到策略或研究视图')
    );
    const scopeBar = el('div', 'scope-pills');
    for (const [key, label] of [['all', '全部交易'], ['recent10', '最近 10 笔'], ['recent20', '最近 20 笔'], ['rated', '只看已评级']]) {
      const btn = el('button', 'scope-pill', label);
      btn.type = 'button';
      btn.setAttribute('aria-pressed', String(summaryScope === key));
      btn.onclick = () => setSummaryScope(key);
      scopeBar.append(btn);
    }
    heroHead.append(titleWrap, scopeBar);
    hero.append(heroHead);

    if (!catalog.length) {
      box.append(hero, el('p', 'empty-state', catalogLabel));
      return;
    }
    const stats = computeReviewInsights(catalog, { scope: summaryScope });

    const kpis = el('div', 'summary-kpis');
    const totalRText = stats.totalR === null ? '未知' : (stats.totalR > 0 ? '+' : '') + fmt(stats.totalR) + 'R';
    const goodPct = stats.goodRate === null ? '待评级' : fmt(stats.goodRate * 100) + '%';
    const adhPct = stats.adherenceRate === null ? '未记录' : fmt(stats.adherenceRate * 100) + '%';
    for (const [title, val, sub, cls] of [
      ['已知实际 R', totalRText, stats.knownRCount ? `${stats.knownRCount} 笔 · 均 ${stats.avgR > 0 ? '+' : ''}${fmt(stats.avgR)}R` : '暂无已知 R', stats.totalR > 0 ? 'is-win' : stats.totalR < 0 ? 'is-loss' : ''],
      ['好交易占比', goodPct, `好 ${stats.goodCount} · 坏 ${stats.badCount}${stats.beCount ? ` · BE ${stats.beCount}` : ''}`, stats.goodRate !== null ? 'is-accent' : ''],
      ['按计划执行', adhPct, stats.adherenceCount ? `${stats.followedCount} / ${stats.adherenceCount} 笔完全按计划` : '写复盘时点选执行度即可统计', ''],
      ['复盘进度', `${stats.reviewedCount} / ${stats.total}`, `待复盘 ${stats.pendingCount}${stats.needsInfoCount ? ` · 待补充 ${stats.needsInfoCount}` : ''}`, '']
    ]) {
      const card = el('div', 'summary-kpi-card');
      card.append(el('span', 'kpi-label', title), el('strong', 'kpi-value ' + cls, val), el('small', 'kpi-sub', sub));
      kpis.append(card);
    }
    hero.append(kpis);

    if (stats.ratedCount > 0 || stats.beCount > 0) {
      const qStrip = el('div', 'quadrant-strip');
      if (stats.ratedCount > 0) {
        const bar = el('div', 'quadrant-bar');
        const legend = el('div', 'quadrant-legend');
        for (const [key, label, cls] of [
          ['Good Win', '好·赚', 'q-gw'],
          ['Good Loss', '好·亏', 'q-gl'],
          ['Bad Win', '坏·赚', 'q-bw'],
          ['Bad Loss', '坏·亏', 'q-bl']
        ]) {
          const cnt = stats.qualityBreakdown[key] || 0;
          if (cnt > 0) {
            const seg = el('div', 'quadrant-seg ' + cls);
            seg.style.width = (cnt / stats.ratedCount * 100) + '%';
            seg.title = `${label} ${cnt} 笔`;
            bar.append(seg);
          }
          const item = el('span', 'quadrant-item ' + cls);
          item.append(el('i', 'q-dot'), el('span', '', `${label} ${cnt}`));
          legend.append(item);
        }
        if (stats.beCount > 0) {
          legend.append(el('span', 'quadrant-be-note', `另：保本 Good BE ${stats.beBreakdown['Good BE'] || 0} / Bad BE ${stats.beBreakdown['Bad BE'] || 0}`));
        }
        qStrip.append(bar, legend);
      } else {
        const legend = el('div', 'quadrant-legend');
        legend.append(el('span', 'quadrant-be-note', `当前仅含保本单：Good BE ${stats.beBreakdown['Good BE'] || 0} / Bad BE ${stats.beBreakdown['Bad BE'] || 0}`));
        qStrip.append(legend);
      }
      hero.append(qStrip);
    }
    box.append(hero);

    function tradeLinks(trades, max = 3) {
      const links = el('div', 'trade-jumps');
      for (const t of trades.slice(0, max)) {
        const b = el('button', 'trade-jump', t.symbol.replace('/USDT', '') + ' ' + (t.entryTime || '').slice(5, 10) + (t.actualR == null ? '' : ' ' + (t.actualR > 0 ? '+' : '') + fmt(t.actualR) + 'R'));
        b.type = 'button';
        b.onclick = () => jumpToTrade(t.tradeId);
        links.append(b);
      }
      return links;
    }

    // 2. 当前最该抓的重点（2 栏高亮聚焦卡）
    const focusStrip = el('div', 'summary-focus-strip');
    const topIssue = stats.topMistakes[0];
    const issueFocus = el('div', 'focus-card is-warn');
    issueFocus.append(el('span', 'focus-kicker', '当前最该先改'));
    if (topIssue) {
      const d = stats.dedupedMistakeSummary;
      const head = el('div', 'focus-main');
      head.append(el('strong', '', topIssue.label), el('span', 'focus-badge', `${topIssue.count} 次`));
      const metaParts = [];
      if (d.tradeCount) metaParts.push(`全部问题去重共涉及 ${d.tradeCount} 笔`);
      if (d.knownRCount) metaParts.push(`合计 ${d.totalR > 0 ? '+' : ''}${fmt(d.totalR)}R`);
      issueFocus.append(head);
      if (metaParts.length) issueFocus.append(el('p', 'focus-meta', metaParts.join(' · ')));
      if (topIssue.trades?.length) issueFocus.append(tradeLinks(topIssue.trades, 3));
    } else {
      issueFocus.append(el('p', 'focus-empty', '当前范围内暂无重复踩坑记录，继续保持。'));
    }

    const latestAction = stats.nextActions[0];
    const actionFocus = el('div', 'focus-card is-accent');
    actionFocus.append(el('span', 'focus-kicker', '开单前第一条提醒'));
    if (latestAction) {
      actionFocus.append(el('p', 'focus-quote', latestAction.text));
      const meta = el('div', 'focus-action-foot');
      const dateStr = latestAction.entryTime ? latestAction.entryTime.slice(0, 10) : '日期未知';
      meta.append(el('span', '', `${dateStr} · ${latestAction.symbol.replace('/USDT', '')}`));
      const jump = el('button', 'trade-jump', '查看原单');
      jump.type = 'button';
      jump.onclick = () => jumpToTrade(latestAction.tradeId);
      meta.append(jump);
      actionFocus.append(meta);
    } else {
      actionFocus.append(el('p', 'focus-empty', '暂无改进提醒。复盘末尾写一句「再遇到…，我会…」，这里会自动置顶。'));
    }
    focusStrip.append(issueFocus, actionFocus);
    box.append(focusStrip);

    // 3. 三段式子标签切换条（一次只看一个主题）
    const activeCount = rows => rows.filter(r => r.key !== '未标注' && r.key !== 'none' && r.count > 0).length;
    const strategyGroups = activeCount(stats.patternStats) + activeCount(stats.entryModelStats) + activeCount(stats.alignmentStats) + activeCount(stats.basisStats) + activeCount(stats.executionStats);
    const tabsBar = el('div', 'summary-tabs');
    tabsBar.setAttribute('role', 'tablist');
    tabsBar.setAttribute('aria-label', '小结视图切换');
    for (const [key, label, count] of [
      ['focus', '核心复盘', stats.topMistakes.length + stats.nextActions.length],
      ['strategy', '策略与入场', strategyGroups],
      ['research', '进阶研究', 5 + (stats.reverseSignalStats.length ? 1 : 0)]
    ]) {
      const btn = el('button', 'summary-tab');
      btn.type = 'button';
      btn.setAttribute('role', 'tab');
      btn.setAttribute('aria-selected', String(activeTab === key));
      btn.append(el('span', '', label));
      if (count > 0) btn.append(el('span', 'summary-tab-count', String(count)));
      btn.onclick = () => switchTab(key);
      tabsBar.append(btn);
    }
    box.append(tabsBar);

    const buildRankedPanel = (title, items, { good, footnote, limit = 5, emptyText = '暂无记录' }) => {
      const panel = el('section', 'summary-panel ' + (good ? 'is-good' : 'is-issue'));
      const head = el('div', 'summary-panel-head');
      head.append(el('h3', '', title));
      if (items.length) head.append(el('span', 'summary-panel-meta', `${items.length} 项`));
      panel.append(head);
      if (footnote) panel.append(el('p', 'compare-footnote', footnote));
      if (!items.length) {
        panel.append(el('p', 'empty-state', emptyText));
        return panel;
      }
      const list = el('div', 'insight-list');
      const renderItem = item => {
        const row = el('div', 'insight-row');
        const rowHead = el('div', 'insight-head');
        rowHead.append(el('strong', '', item.label), el('span', good ? 'insight-count' : 'insight-count bad-count', item.count + ' 次'));
        const bar = el('div', 'insight-bar');
        const fill = el('div', good ? 'insight-fill good-fill' : 'insight-fill bad-fill');
        fill.style.width = Math.max(8, Math.round(item.count / items[0].count * 100)) + '%';
        bar.append(fill);
        row.append(rowHead, bar, tradeLinks(item.trades, 3));
        return row;
      };
      items.slice(0, limit).forEach(item => list.append(renderItem(item)));
      panel.append(list);
      if (items.length > limit) {
        const more = el('details', 'summary-more');
        more.append(el('summary', 'summary-expand-btn', `展开剩余 ${items.length - limit} 项`));
        const rest = el('div', 'insight-list mt-xs');
        items.slice(limit).forEach(item => rest.append(renderItem(item)));
        more.append(rest);
        panel.append(more);
      }
      return panel;
    };

    const buildCompareCard = (title, rows, emptyHint) => {
      const sec = el('section', 'summary-panel');
      const head = el('div', 'summary-panel-head');
      head.append(el('h3', '', title));
      sec.append(head);
      const untagged = rows.find(r => r.key === '未标注' || r.key === 'none');
      const activeRows = rows.filter(r => r.key !== '未标注' && r.key !== 'none' && r.count > 0);
      if (!activeRows.length) {
        sec.append(el('p', 'empty-state', emptyHint));
        if (untagged && untagged.count > 0) sec.append(el('p', 'compare-footnote', `当前有 ${untagged.count} 笔暂未标注此项。`));
        return sec;
      }
      const list = el('div', 'compare-list');
      for (const row of activeRows) {
        const line = el('div', 'compare-row');
        const titleWrapRow = el('div', 'compare-name-wrap');
        titleWrapRow.append(el('strong', 'compare-name', row.label));
        if (row.knownRCount < 10) titleWrapRow.append(el('span', 'sample-flag', '样本<10'));
        const metrics = el('div', 'compare-metrics');
        metrics.append(el('span', 'metric-pill', `${row.count} 笔`));
        if (row.goodRate !== null) metrics.append(el('span', 'metric-pill is-accent', `好 ${fmt(row.goodRate * 100)}%`));
        if (row.knownRCount > 0) {
          const rCls = row.totalR > 0 ? 'is-win' : row.totalR < 0 ? 'is-loss' : '';
          metrics.append(el('span', 'metric-pill ' + rCls, `均 ${row.avgR > 0 ? '+' : ''}${fmt(row.avgR)}R`));
        }
        line.append(titleWrapRow, metrics);
        list.append(line);
      }
      sec.append(list);
      if (untagged && untagged.count > 0) sec.append(el('p', 'compare-footnote', `另有 ${untagged.count} 笔暂未标注（未计入对比）。`));
      return sec;
    };

    if (activeTab === 'focus') {
      const grid = el('div', 'summary-focus-grid');
      const leftCol = el('div', 'summary-col');
      const d = stats.dedupedMistakeSummary;
      const issueFoot = d.tradeCount ? `去重涉及 ${d.tradeCount} 笔交易${d.knownRCount ? `，已知实际 R 合计 ${d.totalR > 0 ? '+' : ''}${fmt(d.totalR)}R` : ''}` : '';
      leftCol.append(
        buildRankedPanel('主要问题', stats.topMistakes, { good: false, footnote: issueFoot, limit: 5, emptyText: '暂无问题记录。' }),
        buildRankedPanel('做对的事', stats.topStrengths, { good: true, limit: 5, emptyText: '暂无优点记录。' })
      );

      const actionPanel = el('section', 'summary-panel is-actions');
      const aHead = el('div', 'summary-panel-head');
      aHead.append(el('h3', '', '开单前行动清单'));
      if (stats.nextActions.length) aHead.append(el('span', 'summary-panel-meta', `${stats.nextActions.length} 条`));
      actionPanel.append(aHead);
      if (!stats.nextActions.length) {
        actionPanel.append(el('p', 'empty-state', '暂无已记录的「下次只改一件事」。每笔复盘末尾留一句具体改进动作，开单前扫一眼最管用。'));
      } else {
        const list = el('div', 'next-action-list');
        const renderAction = item => {
          const card = el('div', 'next-action-item');
          const meta = el('div', 'next-action-meta');
          const dateStr = item.entryTime ? item.entryTime.slice(0, 10) : '日期未知';
          meta.append(el('span', '', `${dateStr} · ${item.symbol.replace('/USDT', '')} ${item.direction === 'Long' ? '做多' : item.direction === 'Short' ? '做空' : ''}`.trim()));
          if (item.quality) meta.append(el('span', 'quality-badge', QUALITY_DISPLAY[item.quality] || item.quality));
          const jump = el('button', 'trade-jump', '查看');
          jump.type = 'button';
          jump.onclick = () => jumpToTrade(item.tradeId);
          meta.append(jump);
          card.append(meta, el('p', '', item.text));
          return card;
        };
        stats.nextActions.slice(0, 6).forEach(item => list.append(renderAction(item)));
        actionPanel.append(list);
        if (stats.nextActions.length > 6) {
          const more = el('details', 'summary-more');
          more.append(el('summary', 'summary-expand-btn', `展开其余 ${stats.nextActions.length - 6} 条提醒`));
          const rest = el('div', 'next-action-list mt-xs');
          stats.nextActions.slice(6, 25).forEach(item => rest.append(renderAction(item)));
          more.append(rest);
          actionPanel.append(more);
        }
      }

      grid.append(leftCol, actionPanel);
      box.append(grid);
      return;
    }

    if (activeTab === 'strategy') {
      const wrap = el('div', 'summary-strategy-view');
      if (stats.patternStats.length) {
        const patterns = buildCompareCard('入场组合（已平仓 · 均值仅计已知净 R）', stats.patternStats, '暂无完整入场组合记录。');
        if (stats.pullbackStats.length) {
          const detail = el('details', 'summary-more mt-sm');
          detail.append(el('summary', 'summary-expand-btn', `按回调位置细分（${stats.pullbackStats.length} 组）`), buildCompareCard('已标注回调', stats.pullbackStats, '暂无'));
          patterns.append(detail);
        }
        wrap.append(patterns);
      }
      const grid1 = el('div', 'summary-compare-grid');
      const alignSec = buildCompareCard('趋势与价格区间', stats.alignmentStats, '暂无趋势与区间记录。');
      if (stats.alignmentUntaggedCount > 0 && !alignSec.querySelector('.compare-footnote')) {
        alignSec.append(el('p', 'compare-footnote', `另有 ${stats.alignmentUntaggedCount} 笔暂未标注趋势背景或价格区间。`));
      }
      grid1.append(buildCompareCard('分析方式', stats.entryModelStats, '暂无记录。'), alignSec);
      wrap.append(grid1);

      const grid2 = el('div', 'summary-compare-grid');
      grid2.append(
        buildCompareCard('入场依据对比（仅新版平仓）', stats.basisStats, '暂无标注入场依据的新版平仓记录。'),
        buildCompareCard('入场方式对比', stats.executionStats, '选择入场方式后可对比各组平均 R。')
      );
      wrap.append(grid2, el('p', 'compare-footnote', '说明：「未选」仅表示未勾选该依据。各组平均 R 仅计已知实际 R，资金费缺失时可能采用扣手续费后 R；样本不足 10 笔暂不参与排名。'));
      box.append(wrap);
      return;
    }

    // Tab 3: 进阶研究
    const diff = stats.evaluationDiffStats;
    const fva = stats.fixedVsActualStats;
    const defBal = stats.defenseBalanceStats;
    const postDol = stats.postDolRiskStats;
    const researchGrid = el('div', 'summary-research-grid');
    for (const [title, value, detail] of [
      ['自评与 AI 评级分歧', `${diff.selfVsAiDiffCount} / ${diff.selfVsAiTotal}`, '有分歧的样本可回看 AI 评测逐项对照'],
      ['待验证研究假设 & 管理偏差', `${stats.researchHypotheses.length} 类 · ${stats.managementBiasStats.length} 类`, '汇总自管理研究标签与 AI 未确认心理提示'],
      ['过度防御 vs 防御不足', `${defBal.overDefense.tradeCount} 笔 / ${defBal.underDefense.tradeCount} 笔`, `过度 ${defBal.overDefense.totalR === null ? 'R未知' : fmt(defBal.overDefense.totalR) + 'R'} · 不足 ${defBal.underDefense.totalR === null ? 'R未知' : fmt(defBal.underDefense.totalR) + 'R'}`],
      ['实际 vs 固定 SL/TP 对照', `${fva.bothCompareCount} 笔同口径`, `均毛R 实际 ${fva.actualAvgGrossR === null ? '未知' : fmt(fva.actualAvgGrossR) + 'R'} · 固定 ${fva.fixedAvgGrossR === null ? '未知' : fmt(fva.fixedAvgGrossR) + 'R'}`],
      ['近期 DOL 兑现后反向风险', `${postDol.totalEvents} 条信号`, `仅观察 ${postDol.warningOnlyCount} · 减仓 ${postDol.exitCount} · 移损 ${postDol.adjustCount}`]
    ]) {
      const card = el('section', 'summary-panel research-stat-card');
      card.append(el('span', 'kpi-label', title), el('strong', 'research-stat-val', value), el('small', 'kpi-sub', detail));
      researchGrid.append(card);
    }
    box.append(researchGrid);
    if (stats.reverseSignalStats.length) {
      box.append(buildCompareCard('反向 Sweep 质量 × 实际管理决策', stats.reverseSignalStats.map(x => ({ ...x, label: x.key })), '暂无反向风险信号样本。'));
    }
  }

  const api = {
    GOOD_TAGS, MISTAKE_GROUPS, LEGACY_MISTAKE_MAP,
    CATEGORY_DISPLAY, ZONE_DISPLAY, BIAS_DISPLAY, ADHERENCE_DISPLAY, QUALITY_DISPLAY,
    PLAIN_MODEL_DISPLAY, PLAIN_LOCATION_DISPLAY, PLAIN_SETUP_SIGNAL_DISPLAY, PLAIN_SIGNAL_DISPLAY, PLAIN_EXECUTION_DISPLAY,
    adherenceDiffers, compactHistory, issueLevel, splitTokens, isProseMistake,
    plainMistakeList, plainMistakeText, bucketEntryModel, bucketSignalCompleteness,
    bucketExecutionMethods, limitEntry, entryPattern, previousAction, supplementText,
    dailyResult, applyDailyQuality, reviewStage, canCompleteReview, tradeReviewState,
    isTradeReviewed, computeReviewInsights, renderSummaryDashboard
  };

  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.ReviewInsights = api;
})(typeof globalThis !== 'undefined' ? globalThis : window);
