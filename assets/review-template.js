(function (root) {
  'use strict';
  const M = typeof module === 'object' && module.exports ? require('./review-template-model.js') : root.ReviewModel;
  const E = typeof module === 'object' && module.exports ? require('./review-template-engine.js') : root.ReviewEngine;

  const PLAIN_ENTRY_MODELS = [
    { value: 'HTF POI', label: '大小周期联动', short: '大小周期联动', summary: '大周期定趋势和关键位 → 切小周期看反应再进' },
    { value: 'Single TF', label: '只看单一周期', short: '只看单一周期', summary: '全程只看一个周期（如只看 4H / 1H / 1D），同周期看趋势、关键位与信号' },
    { value: '直接小周期做', label: '直接小周期做', short: '直接小周期做', summary: '不靠大周期关键位，直接看小周期扫流动性 + 信号 K' },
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
  const TF_PRESETS = [
    { label: '1D → 4H', bias: ['1D'], exec: ['4H'] },
    { label: '4H → 1H', bias: ['4H'], exec: ['1H'] },
    { label: '1H → 15m', bias: ['1H'], exec: ['15m'] },
    { label: '单周期 1D', bias: [], exec: ['1D'] },
    { label: '单周期 4H', bias: [], exec: ['4H'] },
    { label: '单周期 1H', bias: [], exec: ['1H'] }
  ];
  const PLAIN_LOCATIONS = [
    ['前高/前低', '前高 / 前低'],
    ['OB', '订单块 OB'],
    ['FVG', '缺口 FVG / IMB'],
    ['OTE', 'OTE 回调区'],
    ['其他关键位', '其他关键位']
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
  const PLAIN_SIGNAL_DISPLAY = {
    Sweep: '扫了流动性',
    Reaction: '出现好信号 K',
    Displacement: '后续 K 线够强',
    Structure: '小周期结构转强'
  };
  const PLAIN_EXECUTIONS = [
    { value: 'Reaction + Pullback', label: '回调挂限价单', summary: '等价格回踩再接' },
    { value: '主动跟价入场', label: '直接市价进', summary: '看到信号直接进' },
    { value: 'Direct POI Entry', label: '到位提前挂单', summary: '到关键位直接挂限价，不等小周期确认' }
  ];
  const PLAIN_EXECUTION_DISPLAY = Object.fromEntries(PLAIN_EXECUTIONS.map(x => [x.value, x.label]));
  const CORE_SIGNALS = ['Sweep', 'Reaction', 'Displacement'];
  const CORE_EVENT_REASONS = [
    ['原始SL', '打止损'],
    ['原始TP', '到止盈'],
    ['分批止盈', '分批止盈'],
    ['反向力度防御', '防反向 / 破位'],
    ['心理因素', '心态提前跑'],
    ['操作残余清理', '清零头残仓']
  ];
  const EXTRA_EVENT_REASONS = [
    ['结构破位防御', '结构破位'],
    ['反向信号后延迟退出', '反向信号延迟出'],
    ['主动锁定利润', '主动锁利'],
    ['到达结构支撑或阻力', '到支撑 / 阻力'],
    ['移动止损', '移动止损'],
    ['其他', '其他']
  ];
  const CORE_EVENT_REASON_KEYS = new Set(CORE_EVENT_REASONS.map(([k]) => k));
  const ADD_EVENT_NOTES = ['顺势加仓', '回踩补仓', '扛单摊成本', '临时起意加仓'];
  const GOOD_TAGS = ['等到了关键位置', '等齐了信号才进', '止损放得合理', '严格按计划执行', '及时保护了利润', '心态稳没乱动'];
  const MISTAKE_GROUPS = [
    { group: '进场', items: ['没到位置提前进', '没等好信号 K 就进', '追单 / 怕错过', '盈亏比不好还硬做', '逆势硬扛'] },
    { group: '止损', items: ['止损太窄被扫', '乱改止损 / 扛单'] },
    { group: '出场', items: ['拿不住，提前跑了', '赚了很多又吐回去', '该走没走'] },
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
    'FOMO': '追单 / 怕错过',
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
    Neutral: '震荡'
  };
  const ADHERENCE_DISPLAY = {
    'Followed Plan': '完全按计划',
    'Deviation': '有偏离',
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
      else if (m === '主动跟价入场' || m === 'Breakout Entry') buckets.add('主动跟价入场');
      else if (m === 'Direct POI Entry') buckets.add('Direct POI Entry');
    }
    if (!buckets.size) buckets.add('未标注');
    return [...buckets];
  }
  // An old pending confirmation has no editor now. Preserve it in exports
  // and let current self-review fields determine whether more input is needed.
  function reviewStage(r) {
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
    if (M.isFinalizedReview(r)) return true;
    if (v.reviewState === 'reviewed') return true;
    return false;
  }
  function computeReviewInsights(records, { scope = 'all' } = {}) {
    const sorted = M.sortRecords((records || []).map(r => M.normalize(r)));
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
      if (['Followed Plan', 'Deviation', 'Unplanned'].includes(activeAdh)) {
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
      if ((v.quality && ai?.quality && v.quality !== ai.quality) || (v.quality && fr?.status === 'confirmed' && fr.quality && v.quality !== fr.quality) || (v.adherence && ai?.adherence && v.adherence !== ai.adherence)) {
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

  function formatTradeFactsLines(r) {
    const v = r.values || {}, s = M.summary(r), a = s.research?.actual || {}, c = s.research?.account || {};
    const actualR = c.netR ?? c.afterFeesR ?? s.cost?.net ?? s.cost?.beforeFunding ?? M.n(v.actualR);
    const sym = v.symbol === 'other' ? (v.customSymbol || '其他') : (v.symbol || v.instrument || '未命名');
    const dir = v.direction === 'Long' ? '做多 Long' : v.direction === 'Short' ? '做空 Short' : '未记录';
    const biasTf = v.biasTF?.join('/') || '未选', poiTf = v.poiTF?.join('/') || '未选', execTf = v.executionTF?.join('/') || '未选';
    const selectedModels = M.entrySelections(r, 'reviewModels');
    const isSingleTf = selectedModels.includes('Single TF') && !selectedModels.includes('HTF POI');
    const frameworks = selectedModels.map(x => PLAIN_MODEL_DISPLAY[x] || x).join(' + ') || '未选';
    const singleTf = execTf !== '未选' ? execTf : biasTf;
    const trend = BIAS_DISPLAY[v.htfBias] || '未记录';
    const mktCond = v.marketCondition || '未记录';
    const zones = (v.poi || []).filter(x => ZONE_DISPLAY[x]).map(x => ZONE_DISPLAY[x]).join(' + ') || '未选';
    const locations = (v.entryLocation || []).map(x => PLAIN_LOCATION_DISPLAY[x] || x).join(' + ') || '未选';
    const signals = M.entrySelections(r, 'entryConditions').map(x => PLAIN_SIGNAL_DISPLAY[x] || x).join(' + ') || '未选';
    const methods = M.entrySelections(r, 'entryMethods').map(x => PLAIN_EXECUTION_DISPLAY[x] || x).join(' + ') || '未选';
    const targetRR = s.risk?.targets?.[0]?.actual, plannedRR = s.risk?.targets?.[0]?.planned;
    const eventStats = M.eventStats(r);
    const hasOpening = !M.noFill(v) && Boolean(v.entryTime);
    const opLines = [];
    if (hasOpening) {
      opLines.push(`  - 操作1（开仓）: ${M.displayTime(v.entryTime)} @ ${M.str(v.entry)} 数量 ${M.str(v.quantity)}`);
    }
    (r.events || []).forEach((e, i) => {
      const st = eventStats[i];
      const opNo = i + (hasOpening ? 2 : 1);
      const kindText = e.kind === 'add' ? '加仓' : e.kind === 'adjust' ? '调整止损' : e.kind === 'warning' ? '风险观察（无操作）' : (st?.valid && st.remaining === 0 ? '最终清仓' : '减仓/退出');
      const remText = st?.valid ? `（剩余 ${st.remaining}）` : '';
      const revDetails = M.REVERSE_SIGNAL.filter(f => e[f.name] !== undefined && e[f.name] !== null && e[f.name] !== '').map(f => `${f.label}:${e[f.name]}`).join('，');
      const sigMeta = [e.signalTime ? `信号时间 ${M.displayTime(e.signalTime)}` : '', e.signalTF ? `信号周期 ${e.signalTF}` : '', revDetails].filter(Boolean).join('；');
      opLines.push(`  - 操作${opNo}（${kindText}）: ${e.kind === 'warning' ? '无成交执行' : `${M.displayTime(e.executionTime)} @ ${e.price || '未知'} 数量 ${e.quantity || '未知'}`}${remText} ${e.reason || ''} ${e.note || ''}${sigMeta ? ' ｜ 风险信号：' + sigMeta : ''}`.trim());
    });
    const requiredText = Array.isArray(v.required) && v.required.length ? v.required.map(x => M.ENTRY_LABELS.required[x] || x).join(' + ') : '未设定强制条件';
    const htfExtra = [poiTf !== '未选' ? `POI周期:${poiTf}` : '', v.dealingRange ? `Dealing Range:${v.dealingRange}` : '', v.htfSweep ? `HTF Sweep:${v.htfSweep}` : '', v.originalDOL ? `原始DOL:${v.originalDOL}` : '', v.intermediateDOL ? `中间DOL:${v.intermediateDOL}` : ''].filter(Boolean).join(' ｜ ');
    const ltfExtra = [v.entrySetupModel ? `入场模型:${v.entrySetupModel}` : '', `原计划必需确认:${requiredText}`, v.sweep ? `Sweep:${v.sweep}` : '', v.signalCandleQuality ? `信号K:${v.signalCandleQuality}` : '', v.displacement ? `Displacement:${v.displacement}` : '', v.followThrough ? `Follow Through:${v.followThrough}` : '', Array.isArray(v.structure) && v.structure.length ? `结构:${v.structure.join('+')}` : '', v.breakLevel ? `突破级别:${v.breakLevel}` : '', v.ltfEntryPoi ? `LTF POI:${v.ltfEntryPoi}` : '', v.trigger ? `触发:${v.trigger}` : ''].filter(Boolean).join(' ｜ ');
    const slMeta = [v.invalidation ? `SL失效依据:${v.invalidation}` : '', v.tpBasis ? `TP依据:${v.tpBasis}` : '', v.stopTriggerPrice ? `止损触发价:${v.stopTriggerPrice}` : '', v.movedSL ? `调整后SL:${v.movedSL}` : '', v.stopFillPrice ? `实际止损成交价:${v.stopFillPrice}` : '', M.n(v.minRR) > 0 ? `事前强制最低RR:${v.minRR}R` : ''].filter(Boolean).join(' ｜ ');
    return [
      `- 交易标识：${r.tradeId}`,
      `- 交易：${sym} · ${dir}（${v.status || '未知状态'}）`,
      `- 时间：${M.displayTime(v.entryTime)} → ${v.exitTime ? M.displayTime(v.exitTime) : '未平仓/未知'}`,
      `- 分析方式：${frameworks}`,
      ...(isSingleTf ? [
        `- 【单一周期 · 趋势与关键位置】周期 ${singleTf} ｜ 趋势背景：${trend} ｜ 市场环境：${mktCond} ｜ 价格区间：${zones} ｜ 关键位置：${locations}`,
        ...(htfExtra ? [`- 【单一周期 · 区间与目标】${htfExtra}`] : []),
        `- 【单一周期 · 盘面情况描述】${v.originalPlan || '无'}`,
        `- 【单一周期 · 盘面反应与触发】周期 ${singleTf} ｜ 盘面反应：${signals}`,
        ...(ltfExtra ? [`- 【单一周期 · 结构与 PA 观察】${ltfExtra}`] : []),
        `- 【单一周期 · 反应补充描述】${v.logicNotes || '无'}`
      ] : [
        `- 【大周期分析】周期 ${biasTf} ｜ 趋势背景：${trend} ｜ 市场环境：${mktCond} ｜ 价格区间：${zones} ｜ 关键位置：${locations}`,
        ...(htfExtra ? [`- 【大周期区间与流动性目标】${htfExtra}`] : []),
        `- 【大周期情况描述】${v.originalPlan || '无'}`,
        `- 【小周期反应】周期 ${execTf} ｜ 盘面反应：${signals}`,
        ...(ltfExtra ? [`- 【小周期结构与 PA 观察】${ltfExtra}`] : []),
        `- 【小周期情况描述】${v.logicNotes || '无'}`
      ]),
      `- 【入场与风控计划】下单方式：${methods} ｜ 实际Entry ${M.str(v.entry)} ｜ 原始 SL ${M.str(v.initialSL)} ｜ 原始 TP ${M.str(v.initialTP)} ｜ 实际出场 ${M.str(v.exit)}`,
      ...(slMeta ? [`- 【SL/TP 依据与止损核对】${slMeta}`] : []),
      `- 风险与结果：计划 RR ${plannedRR ? M.displayNumber(plannedRR) + 'R' : '未确认'} ｜ 目标盈亏比 ${targetRR ? M.displayNumber(targetRR) + 'R' : '未确认'} ｜ 初始风险 ${s.risk?.initialRisk ? M.priceText(s.risk.initialRisk) + ' USDT' : '待确认'} ｜ 实际净 R ${actualR !== null && actualR !== undefined ? M.displayNumber(actualR) + 'R' : '未知'} ｜ 最高浮盈/浮亏 ${M.metricDisplayText(a.mfe)} / ${M.metricDisplayText(a.mae)}`,
      `- 入场理由 / 计划补充：${v.thesis || '无'}`,
      ...(opLines.length ? ['- 完整操作与持仓管理（含反向风险观察）：\n' + opLines.join('\n')] : [])
    ];
  }

  function buildAiTradePrompt(record) {
    const r = M.normalize(record), v = r.values || {};
    const screenshots = Array.isArray(r.extensions?.screenshots) ? r.extensions.screenshots : [];
    const screenshotText = screenshots.length
      ? `已登记 ${screenshots.length} 张原始截图（${screenshots.map(s => `${s.role || '原图'}:${s.name || '未命名'}`).join('、')}）。请结合完整未裁剪原图的价格轴、时间轴与标注分析。`
      : '如有附图，请结合原图分析。未附图时只依据文字和数据。';
    const selfNotes = [
      v.adherence ? `- 是否按计划：${ADHERENCE_DISPLAY[v.adherence] || v.adherence}` : '',
      v.quality ? `- 用户初步评级：${QUALITY_DISPLAY[v.quality] || v.quality}` : '',
      v.didWell ? `- 做得好的地方：${v.didWell}` : '',
      v.mistake ? `- 踩的坑：${plainMistakeText(v.mistake)}` : '',
      Array.isArray(v.psychology) && v.psychology.length ? `- 心态标签：${v.psychology.join(' + ')}` : '',
      Array.isArray(v.managementIssues) && v.managementIssues.length ? `- 管理研究标签：${v.managementIssues.join(' + ')}` : '',
      v.cause ? `- 具体经过：${v.cause}` : '',
      v.nextAction ? `- 下次只改一件事：${v.nextAction}` : ''
    ].filter(Boolean);
    return [
      '请只根据以下单笔交易记录和实际附上的截图独立复盘。区分事实和推测，缺少证据时注明未知。',
      '### 交易标识、真实成交与技术/风控/管理数据',
      ...formatTradeFactsLines(r),
      '',
      '### 原始截图说明',
      `- ${screenshotText}`,
      ...(selfNotes.length ? ['', '### 用户原始自评（供独立对照，请独立判断，不得盲从）', ...selfNotes] : []),
      '',
      '### 分析与七字段 JSON 输出要求',
      '- 简要说明做得好的地方、存在的问题和下次可改进的一件事。',
      '- adherence 选 Followed Plan、Deviation 或 Unplanned。quality 选 Good Win、Good Loss、Bad Win、Bad Loss、Good BE、Bad BE 或 N/A。无法判断的字段留空。',
      '- 在回复最末尾附上严格七字段标准 JSON 块（无确认心理干扰时 psychology 输出 []）：',
      '```json',
      '{"adherence":"","quality":"","didWell":"","mistake":"","psychology":[],"cause":"","nextAction":""}',
      '```'
    ].join('\n');
  }

  function extractBalancedJsonObjects(text) {
    const candidates = [];
    let depth = 0, start = -1, inStr = false, escape = false;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (inStr) {
        if (escape) escape = false;
        else if (ch === '\\') escape = true;
        else if (ch === '"') inStr = false;
        continue;
      }
      if (ch === '"') { inStr = true; continue; }
      if (ch === '{') { if (depth === 0) start = i; depth++; }
      else if (ch === '}' && depth > 0) {
        depth--;
        if (depth === 0 && start >= 0) {
          candidates.push({ raw: text.slice(start, i + 1), start, end: i + 1 });
          start = -1;
        }
      }
    }
    return candidates;
  }

  function parseAiEvaluation(rawText) {
    const text = String(rawText || '').trim();
    if (!text) throw Error('请先粘贴 AI 的评价内容。');

    const evalKeys = ['adherence', 'quality', 'didWell', 'mistake', 'psychology', 'cause', 'nextAction', 'summary', 'comment', 'review', 'qualityBasis'];
    const isEvalObject = obj => obj && typeof obj === 'object' && !Array.isArray(obj) && evalKeys.some(k => Object.hasOwn(obj, k));

    let parsed = null, matchedRaw = '', matchStart = -1, matchEnd = -1, syntaxError = false, sawObjectWithoutEval = false;
    const fencedMatches = [...text.matchAll(/```(?:json)?\s*([\s\S]*?)```/gi)];
    for (let i = fencedMatches.length - 1; i >= 0; i--) {
      const block = fencedMatches[i], inner = block[1].trim();
      if (!inner.includes('{')) continue;
      try {
        const obj = JSON.parse(inner);
        if (isEvalObject(obj)) {
          parsed = obj; matchedRaw = block[0]; matchStart = block.index; matchEnd = block.index + block[0].length; break;
        }
        if (obj && typeof obj === 'object' && !Array.isArray(obj)) sawObjectWithoutEval = true;
      } catch (e) { syntaxError = true; }
    }

    if (!parsed) {
      const balanced = extractBalancedJsonObjects(text);
      for (let i = balanced.length - 1; i >= 0; i--) {
        const item = balanced[i];
        try {
          const obj = JSON.parse(item.raw);
          if (isEvalObject(obj)) {
            parsed = obj; matchedRaw = item.raw; matchStart = item.start; matchEnd = item.end; break;
          }
          if (obj && typeof obj === 'object' && !Array.isArray(obj)) sawObjectWithoutEval = true;
        } catch (e) { syntaxError = true; }
      }
    }

    if (!parsed) {
      if (sawObjectWithoutEval) throw Error('找到的 JSON 为空或不含有效评价字段（adherence / quality / didWell / mistake / psychology / cause / nextAction），已拒绝导入。');
      if (syntaxError) throw Error('JSON 格式有误，请检查末尾 { ... } 评价块是否完整。');
      throw Error('未在粘贴内容中找到合法的 JSON 评价块（```json { ... } ```）。');
    }

    const adherenceMap = {
      'Followed Plan': 'Followed Plan', '完全按计划': 'Followed Plan', '按计划': 'Followed Plan',
      'Deviation': 'Deviation', '有偏离': 'Deviation',
      'Unplanned': 'Unplanned', '临时起意': 'Unplanned', '临时起意（没计划）': 'Unplanned'
    };
    const qualityMap = {
      'Good Win': 'Good Win', '好交易·盈利': 'Good Win', '好交易 · 盈利': 'Good Win', '好交易 · 赚了': 'Good Win', '好交易·赚了': 'Good Win',
      'Good Loss': 'Good Loss', '好交易·亏损': 'Good Loss', '好交易 · 亏损': 'Good Loss', '好交易 · 亏了': 'Good Loss', '好交易·亏了': 'Good Loss',
      'Bad Win': 'Bad Win', '坏交易·盈利': 'Bad Win', '坏交易 · 盈利': 'Bad Win', '坏交易 · 赚了': 'Bad Win', '坏交易·赚了': 'Bad Win',
      'Bad Loss': 'Bad Loss', '坏交易·亏损': 'Bad Loss', '坏交易 · 亏损': 'Bad Loss', '坏交易 · 亏了': 'Bad Loss', '坏交易·亏了': 'Bad Loss',
      'Good BE': 'Good BE', '好交易·保本': 'Good BE', '好交易 · 保本': 'Good BE',
      'Bad BE': 'Bad BE', '坏交易·保本': 'Bad BE', '坏交易 · 保本': 'Bad BE',
      'N/A': 'N/A', '不适用': 'N/A'
    };

    const out = {}, warnings = [];
    if (parsed.adherence !== undefined && String(parsed.adherence).trim() !== '') {
      const rawAdh = String(parsed.adherence).trim();
      const val = adherenceMap[rawAdh];
      if (!val) throw Error('不支持的 adherence 值「' + rawAdh + '」，合法值为 Followed Plan / Deviation / Unplanned。');
      out.adherence = val;
    } else if (parsed.adherence !== undefined) {
      out.adherence = '';
    }
    if (parsed.quality !== undefined && String(parsed.quality).trim() !== '') {
      const rawQual = String(parsed.quality).trim();
      const val = qualityMap[rawQual];
      if (!val) throw Error('不支持的 quality 评级「' + rawQual + '」，合法值为 Good Win / Good Loss / Bad Win / Bad Loss / Good BE / Bad BE / N/A。');
      out.quality = val;
    } else if (parsed.quality !== undefined) {
      out.quality = '';
    }
    if (parsed.didWell !== undefined) {
      out.didWell = Array.isArray(parsed.didWell) ? parsed.didWell.map(x => String(x).trim()).filter(Boolean).join('；') : String(parsed.didWell || '').trim();
    }
    if (parsed.mistake !== undefined) {
      if (Array.isArray(parsed.mistake)) {
        const cleaned = parsed.mistake.map(x => String(x).trim()).filter(Boolean);
        out.mistake = !cleaned.length || (cleaned.length === 1 && ['None', '无', '无明显问题', '确认无主要问题'].includes(cleaned[0]))
          ? 'None'
          : cleaned.filter(x => !['None', '无', '无明显问题'].includes(x)).map(x => LEGACY_MISTAKE_MAP[x] || x).join(' + ');
      } else {
        const rawMistake = String(parsed.mistake || '').trim();
        if (!rawMistake || ['None', '无', '无明显问题', '确认无主要问题'].includes(rawMistake)) {
          out.mistake = rawMistake ? 'None' : '';
        } else if (isProseMistake(rawMistake)) {
          out.mistake = rawMistake;
        } else {
          const cleaned = splitTokens(rawMistake, /\s*\+\s*|[；;、,]+/).map(x => x.trim()).filter(Boolean);
          out.mistake = !cleaned.length ? '' : cleaned.filter(x => !['None', '无', '无明显问题'].includes(x)).map(x => LEGACY_MISTAKE_MAP[x] || x).join(' + ');
        }
      }
    }
    if (parsed.psychology !== undefined) {
      const arr = Array.isArray(parsed.psychology) ? parsed.psychology : splitTokens(parsed.psychology, /[；;、+,，]+/);
      out.psychology = arr.map(x => String(x).trim()).filter(Boolean);
      if (out.psychology.includes('无明显心理干扰') && out.psychology.length > 1) {
        warnings.push('AI 返回的 psychology 同时包含“无明显心理干扰”与其他标签，已保留供人工核对。');
      }
    }
    if (parsed.cause !== undefined) out.cause = String(parsed.cause || '').trim();
    if (parsed.nextAction !== undefined) out.nextAction = String(parsed.nextAction || '').trim();
    if (parsed.qualityBasis !== undefined) out.qualityBasis = String(parsed.qualityBasis || '').trim();

    const extraKeys = Object.keys(parsed).filter(k => !evalKeys.includes(k));
    if (extraKeys.length) {
      out.unknownFields = Object.fromEntries(extraKeys.map(k => [k, parsed[k]]));
      warnings.push('AI JSON 含额外字段（已保留）：' + extraKeys.join(', '));
    }

    const prose = matchStart >= 0 ? (text.slice(0, matchStart) + text.slice(matchEnd)).trim() : text.replace(matchedRaw, '').trim();
    if (prose) out.rawText = prose.slice(0, 12000);

    const rawSummary = parsed.summary ?? parsed.comment ?? parsed.review;
    if (rawSummary !== undefined && String(rawSummary || '').trim()) {
      out.summary = String(rawSummary).trim().slice(0, 600);
    } else if (prose) {
      out.summary = prose.slice(0, 600);
    }
    if (warnings.length) out.warnings = warnings;
    return out;
  }

  function encodeBase64Utf8(text) {
    const str = String(text ?? '');
    if (typeof TextEncoder !== 'undefined' && typeof btoa === 'function') {
      const bytes = new TextEncoder().encode(str);
      let bin = '';
      for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
      return btoa(bin);
    }
    if (typeof Buffer !== 'undefined') return Buffer.from(str, 'utf8').toString('base64');
    return btoa(unescape(encodeURIComponent(str)));
  }
  function decodeBase64Utf8(base64) {
    const clean = String(base64 ?? '').replace(/\s+/g, '');
    if (!clean) return '';
    if (typeof TextDecoder !== 'undefined' && typeof atob === 'function') {
      const bin = atob(clean);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      return new TextDecoder().decode(bytes);
    }
    if (typeof Buffer !== 'undefined') return Buffer.from(clean, 'base64').toString('utf8');
    return decodeURIComponent(escape(atob(clean)));
  }
  function extractReviewPatch(rawRecord) {
    const rec = M.normalize(rawRecord);
    const savedExt = { removedRows: rec.extensions?.removedRows || [] };
    for (const extKey of ['aiReview', 'finalReview', 'gdocArchive', 'screenshots', 'ruleMeta']) {
      if (rec.extensions?.[extKey] !== undefined) savedExt[extKey] = rec.extensions[extKey];
    }
    return {
      schema: 'trade-review',
      version: 2,
      tradeId: rec.tradeId,
      values: Object.fromEntries(['tradeId', ...E.SUBJECTIVE].filter(k => rec.values[k] !== undefined).map(k => [k, rec.values[k]])),
      targets: rec.targets,
      riskLegs: rec.riskLegs.map(l => ({ id: l.id, sl: l.sl, evidence: l.evidence, note: l.note, userEditedKeys: l.userEditedKeys })),
      events: rec.events.map(e => ({ id: e.id, kind: e.kind, fillBillIds: e.fillBillIds, userEditedKeys: e.userEditedKeys, ...Object.fromEntries(E.EVENT_NOTES.filter(k => e[k] !== undefined).map(k => [k, e[k]])) })),
      extensions: savedExt,
      provenance: {
        subjectivePatch: true,
        userEditedKeys: Array.isArray(rec.provenance?.userEditedKeys) ? [...rec.provenance.userEditedKeys] : [],
        poiSelection: rec.provenance?.poiSelection
      },
      updatedAt: rec.updatedAt || ''
    };
  }
  function hasUserReviewContent(patch) {
    if (!patch || typeof patch !== 'object' || !patch.tradeId) return false;
    if (Array.isArray(patch.provenance?.userEditedKeys) && patch.provenance.userEditedKeys.length > 0) return true;
    for (const [k, v] of Object.entries(patch.values || {})) {
      if (k === 'tradeId') continue;
      if (Array.isArray(v) ? v.length > 0 : (v !== null && v !== undefined && v !== '')) return true;
    }
    const ext = patch.extensions || {};
    for (const k of ['aiReview', 'finalReview', 'gdocArchive']) {
      if (ext[k] && typeof ext[k] === 'object' && Object.keys(ext[k]).length > 0) return true;
    }
    if (Array.isArray(ext.screenshots) && ext.screenshots.length > 0) return true;
    if (Array.isArray(ext.removedRows) && ext.removedRows.length > 0) return true;
    if (Array.isArray(patch.targets) && patch.targets.length > 0) return true;
    if (Array.isArray(patch.riskLegs) && patch.riskLegs.some(l => (l.userEditedKeys?.length > 0) || l.sl || l.evidence || l.note)) return true;
    if (Array.isArray(patch.events) && patch.events.some(e => (e.userEditedKeys?.length > 0) || e.reason || e.note || e.kind === 'warning' || e.kind === 'adjust' || e.kind === 'note')) return true;
    return false;
  }
  function normalizeUserSyncPayload(raw) {
    const empty = {
      schema: 'trade-review-user-sync',
      version: 1,
      updatedAt: '',
      reviews: {},
      customTags: { locations: [], signals: [], good: [], mistakes: [] }
    };
    if (raw === null || raw === undefined) return empty;
    if (typeof raw !== 'object' || Array.isArray(raw)) throw Error('同步数据必须是 JSON 对象');
    if (raw.schema !== undefined && raw.schema !== 'trade-review-user-sync') {
      throw Error('同步数据 schema 不支持：' + raw.schema);
    }
    const reviews = {};
    if (raw.reviews && typeof raw.reviews === 'object' && !Array.isArray(raw.reviews)) {
      for (const [tid, patch] of Object.entries(raw.reviews)) {
        if (!patch || typeof patch !== 'object' || Array.isArray(patch)) continue;
        const normalizedPatch = extractReviewPatch({ ...patch, tradeId: patch.tradeId || tid });
        if (patch.updatedAt) normalizedPatch.updatedAt = String(patch.updatedAt);
        if (hasUserReviewContent(normalizedPatch)) reviews[normalizedPatch.tradeId] = normalizedPatch;
      }
    }
    const srcTags = raw.customTags && typeof raw.customTags === 'object' ? raw.customTags : {};
    const cleanTagList = list => Array.isArray(list) ? [...new Set(list.map(x => String(x || '').trim()).filter(Boolean))] : [];
    return {
      schema: 'trade-review-user-sync',
      version: 1,
      updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : '',
      reviews,
      customTags: {
        locations: cleanTagList(srcTags.locations),
        signals: cleanTagList(srcTags.signals),
        good: cleanTagList(srcTags.good),
        mistakes: cleanTagList(srcTags.mistakes)
      }
    };
  }
  function userSyncDigest(payload) {
    const reviews = Object.fromEntries(Object.entries(payload.reviews || {}).map(([k, v]) => [k, { ...v, updatedAt: '' }]));
    return E.stable({ reviews, customTags: payload.customTags });
  }
  function mergeUserSyncPayloads(localRaw, remoteRaw) {
    const local = normalizeUserSyncPayload(localRaw);
    const remote = normalizeUserSyncPayload(remoteRaw);
    const reviews = {};
    const allIds = new Set([...Object.keys(local.reviews), ...Object.keys(remote.reviews)]);
    for (const tid of allIds) {
      const l = local.reviews[tid], r = remote.reviews[tid];
      if (l && !r) reviews[tid] = l;
      else if (r && !l) reviews[tid] = r;
      else if (l && r) {
        const lTs = Date.parse(l.updatedAt) || 0, rTs = Date.parse(r.updatedAt) || 0;
        const [newer, older] = lTs >= rTs ? [l, r] : [r, l];
        const mergedPatch = extractReviewPatch(E.mergeRecord(newer, older));
        mergedPatch.updatedAt = newer.updatedAt || older.updatedAt || '';
        reviews[tid] = mergedPatch;
      }
    }
    const customTags = {};
    for (const k of ['locations', 'signals', 'good', 'mistakes']) {
      customTags[k] = [...new Set([...(local.customTags[k] || []), ...(remote.customTags[k] || [])])];
    }
    const merged = { schema: 'trade-review-user-sync', version: 1, updatedAt: '', reviews, customTags };
    const mergedDigest = userSyncDigest(merged);
    const changedFromRemote = mergedDigest !== userSyncDigest(remote);
    const changedFromLocal = mergedDigest !== userSyncDigest(local);
    const lMax = Date.parse(local.updatedAt) || 0, rMax = Date.parse(remote.updatedAt) || 0;
    merged.updatedAt = (changedFromRemote || changedFromLocal) ? new Date().toISOString() : (lMax >= rMax ? local.updatedAt : remote.updatedAt);
    return { merged, changedFromRemote, changedFromLocal };
  }

  M.canCompleteReview = canCompleteReview;
  M.entryReference = entryReference;
  M.isTradeReviewed = isTradeReviewed;
  M.buildAiTradePrompt = buildAiTradePrompt;
  M.buildAiPrompt = buildAiTradePrompt;
  M.parseAiEvaluation = parseAiEvaluation;
  M.compactHistory = compactHistory;
  M.issueLevel = issueLevel;
  M.computeReviewInsights = computeReviewInsights;
  M.encodeBase64Utf8 = encodeBase64Utf8;
  M.decodeBase64Utf8 = decodeBase64Utf8;
  M.extractReviewPatch = extractReviewPatch;
  M.hasUserReviewContent = hasUserReviewContent;
  M.normalizeUserSyncPayload = normalizeUserSyncPayload;
  M.mergeUserSyncPayloads = mergeUserSyncPayloads;
  if (typeof module === 'object' && module.exports) module.exports = M;
  else root.ReviewTemplate = M;
  if (typeof document === 'undefined') return;

  const form = document.getElementById('review-form');
  if (!form) return;
  const KEY = 'tr-review-template-draft-v2', OLD_KEY = 'tr-review-template-draft-v1', HISTORY = 'tr-review-template-history-v2', REVIEWS = 'tr-review-template-records-v2';
  const CUSTOM_TAGS_KEY = 'tr-review-custom-tags-v1';
  const GH_SYNC_KEY = 'tr-review-gh-sync-v1';
  const GH_SYNC_DEFAULT = { repo: 'ktzwei/trade-view', branch: 'main', path: 'data/user-reviews.json', token: '', autoSync: true };
  let ghSyncPromise = null;
  const byId = id => document.getElementById(id);
  const el = (tag, cls, value) => { const n = document.createElement(tag); if (cls) n.className = cls; if (value !== undefined) n.textContent = value; return n; };
  const stamp = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' }).format(new Date());
  const shortTime = () => stamp().slice(11, 19);
  const asValue = v => v === null || v === undefined ? '' : String(v);
  const options = o => (o || []).map(x => Array.isArray(x) ? x : [x, x]);
  const fieldLabels = { symbol: '品种', customSymbol: '具体合约代码', instrument: '行情合约', exchange: '交易所', instrumentType: '品种类型', status: '交易状态', direction: '方向', entryTime: '实际开仓时间', exitTime: '最终清仓时间', entry: '实际 Entry', plannedEntry: '计划 Entry', initialSL: '原始 SL', initialTP: '原始 TP', slEvidence: 'SL 证据', tpBasis: 'TP 结构/流动性依据', stopTriggerPrice: '止损触发价', entryComposition: '入场构成', quantity: '首单初始数量', quantityUnit: '数量单位', riskAmount: '手填风险金额', minRR: '事前最低 RR', planTiming: '计划记录时点', planNotes: '计划补充', htfBias: '方向倾向', poi: 'POI 类型', orderType: '实际下单方式', reviewModel: '策略模型', thesis: '交易逻辑', actualR: '已记录实际 R', rBasis: '已记录 R 成本口径', fees: '成交费现金流 USDT', funding: '资金费现金流 USDT', adherence: '执行遵循', shouldTake: '该不该做', quality: '人工评级', mistake: '实际规则问题', cause: '问题经过', didWell: '做得好的', nextAction: '下次只改一件事', managementNotes: '管理补充', strategyExitTime: '策略退出时间', mfe: '旧版手填 MFE', mae: '旧版手填 MAE', equityPeakR: '旧版手填收益峰值' };
  Object.assign(M.labelMap, fieldLabels);

  let record = M.normalize({ version: 2, values: {} }), timer, mode = 'edit', viewScope = 'simple', summaryScope = 'all', generatedAt = '', pendingAction = null, fullCard = false;
  let drawerStatus = 'all', drawerSearch = '', drawerLimit = 20, drawerOpen = false;
  let catalogLabel = '正在读取交易…', catalogRequest = null;
  const catalogUrl = 'data/review-imports-v2.json';
  const catalogCache = 'trade-review-library-v2';
  const catalog = [], catalogIndex = new Map(), marketCache = new Map();
  let activeMarket = null, calcTimer, loadingMarketId = '', marketSequence = 0;
  let restored = false, protectedDraftRaw = null, researchMode = false, manualBasics = false, expandedTradeId = '';
  const fmt = M.displayNumber, metric = M.metricDisplayText;
  const qty = value => M.n(value) === null ? M.str(value) : M.n(value).toLocaleString('en-US', { maximumFractionDigits: 10 });
  const price = value => {
    const number = M.n(value), tick = M.n(record.extensions.contractMetadata?.tickSz);
    if (number === null || Math.abs(number) < 1 || !(tick > 0)) return M.priceDisplayText(value);
    const precision = Math.min(10, Math.max(2, Math.ceil(-Math.log10(tick))));
    return number.toLocaleString('en-US', { maximumFractionDigits: precision });
  };
  const time = M.displayTime;

  function loadCustomTags() {
    const empty = { locations: [], signals: [], good: [], mistakes: [] };
    try {
      const parsed = JSON.parse(localStorage.getItem(CUSTOM_TAGS_KEY) || '{}');
      return {
        locations: Array.isArray(parsed.locations) ? parsed.locations : [],
        signals: Array.isArray(parsed.signals) ? parsed.signals : [],
        good: Array.isArray(parsed.good) ? parsed.good : [],
        mistakes: Array.isArray(parsed.mistakes) ? parsed.mistakes : []
      };
    } catch (e) { return empty; }
  }
  function saveCustomTags(tags) {
    try { localStorage.setItem(CUSTOM_TAGS_KEY, JSON.stringify(tags)); } catch (e) {}
  }
  const btnFeedbackTimers = new WeakMap();
  function flashButton(btn, label, kind = 'done', duration = 1800) {
    if (!btn) return;
    if (!btn.dataset.origLabel) btn.dataset.origLabel = btn.textContent;
    const prevTimer = btnFeedbackTimers.get(btn);
    if (prevTimer) clearTimeout(prevTimer);
    btn.classList.remove('is-btn-done', 'is-btn-error', 'is-btn-loading');
    btn.classList.add(kind === 'error' ? 'is-btn-error' : 'is-btn-done');
    if (label) btn.textContent = label;
    btnFeedbackTimers.set(btn, setTimeout(() => {
      btn.classList.remove('is-btn-done', 'is-btn-error');
      if (btn.dataset.origLabel !== undefined) {
        btn.textContent = btn.dataset.origLabel;
        delete btn.dataset.origLabel;
      }
      btnFeedbackTimers.delete(btn);
    }, duration));
  }
  function setButtonLoading(btn, loading, loadingLabel = '处理中…') {
    if (!btn) return;
    const prevTimer = btnFeedbackTimers.get(btn);
    if (prevTimer) { clearTimeout(prevTimer); btnFeedbackTimers.delete(btn); }
    if (loading) {
      if (!btn.dataset.origLabel) btn.dataset.origLabel = btn.textContent;
      btn.disabled = true;
      btn.classList.remove('is-btn-done', 'is-btn-error');
      btn.classList.add('is-btn-loading');
      btn.textContent = loadingLabel;
    } else {
      btn.disabled = false;
      btn.classList.remove('is-btn-loading');
      if (btn.dataset.origLabel !== undefined) {
        btn.textContent = btn.dataset.origLabel;
        delete btn.dataset.origLabel;
      }
    }
  }
  function pulseElement(node) {
    if (!node) return;
    node.classList.remove('is-updated-pulse');
    void node.offsetWidth;
    node.classList.add('is-updated-pulse');
    setTimeout(() => node.classList.remove('is-updated-pulse'), 750);
  }
  function showToast(message, kind = 'info', { duration } = {}) {
    const stack = byId('toast-stack');
    if (!stack || !message) return;
    while (stack.children.length >= 3) stack.firstElementChild?.remove();
    const toast = el('div', 'toast');
    toast.dataset.kind = kind;
    toast.setAttribute('role', kind === 'error' ? 'alert' : 'status');
    const icon = el('span', 'toast-icon', kind === 'success' ? '✓' : kind === 'error' ? '!' : 'ℹ');
    const text = el('span', 'toast-text', message);
    const close = el('button', 'toast-close', '×');
    close.type = 'button'; close.setAttribute('aria-label', '关闭提示');
    let timerId;
    const dismiss = () => {
      clearTimeout(timerId);
      toast.classList.add('is-leaving');
      setTimeout(() => toast.remove(), 200);
    };
    close.onclick = dismiss;
    toast.append(icon, text, close);
    stack.append(toast);
    const ttl = duration ?? (kind === 'error' ? 4500 : 2800);
    if (ttl > 0) timerId = setTimeout(dismiss, ttl);
  }
  function notice(message, kind = 'info', opts = {}) {
    const n = byId('notice');
    if (n) { n.textContent = message; n.hidden = !message; n.dataset.kind = kind; }
    if (message && opts.toast !== false) showToast(message, kind, opts);
  }
  function definitionField(def, row = false) {
    const choice = def.type === 'multi', label = el(choice ? 'fieldset' : 'label', choice ? 'choice-field' : '');
    label.append(el(choice ? 'legend' : 'span', '', def.label));
    if (choice) {
      const choices = el('div', 'choices');
      for (const [value, title] of options(def.options)) {
        const l = el('label'), c = el('input');
        c.type = 'checkbox'; c.name = def.name; c.value = value;
        const text = el('span', '', M.ENTRY_LABELS[def.name]?.[value] || title);
        l.append(c, text); choices.append(l);
      }
      label.append(choices); return label;
    }
    const control = el(def.type === 'select' ? 'select' : def.type === 'textarea' ? 'textarea' : 'input');
    if (row) control.dataset.rowField = def.name; else control.name = def.name;
    if (def.type === 'select') { control.append(new Option('未知 / 未记录', '')); for (const [value, title] of options(def.options)) control.append(new Option(M.ENTRY_LABELS[def.name]?.[value] || title, value)); }
    else if (def.type === 'textarea') { control.rows = 2; control.maxLength = 1600; }
    else { control.type = def.type; if (def.type === 'number') control.step = 'any'; if (def.type === 'datetime-local') control.step = '1'; else if (def.type === 'text') control.maxLength = 400; }
    if (def.readonly) control.readOnly = true; control.dataset.label = def.label; label.append(control); return label;
  }
  function mount(id, defs) { const target = byId(id); if (!target) return; for (const def of defs) target.append(definitionField(def)); }
  mount('plan-category',M.FIELDS.basic.filter(f=>f.name==='tradeCategory'));
  mount('basic-fields',M.FIELDS.basic.filter(f=>f.name!=='tradeCategory'));
  mount('tp-basis-field',M.FIELDS.risk.filter(f=>f.name==='tpBasis'));
  mount('risk-stop-fields',M.FIELDS.risk.filter(f=>['stopTriggerPrice','movedSL','stopFillPrice'].includes(f.name)));
  mount('risk-fields',M.FIELDS.risk.filter(f=>!['originalPlan','tpBasis','stopTriggerPrice','movedSL','stopFillPrice'].includes(f.name)));
  mount('htf-notes-field',M.FIELDS.risk.filter(f=>f.name==='originalPlan').map(f=>({...f,label:'大周期备注（可选）'})));
  mount('htf-dol-fields',M.FIELDS.logic.filter(f=>f.name==='originalDOL'));
  mount('htf-range-fields',M.FIELDS.logic.filter(f=>['dealingRange','htfSweep','intermediateDOL'].includes(f.name)));
  mount('ltf-notes-field',M.FIELDS.logic.filter(f=>f.name==='logicNotes').map(f=>({...f,label:'小周期备注（可选）'})));
  mount('ltf-model-fields',M.FIELDS.logic.filter(f=>['entrySetupModel','ltfEntryPoi'].includes(f.name)));
  mount('ltf-pa-fields',M.FIELDS.logic.filter(f=>['signalCandleQuality','followThrough','breakLevel','closeConfirmation'].includes(f.name)));
  mount('strategy-fields',M.FIELDS.logic.filter(f=>f.name==='reviewModels').map(f=>({...f,label:'分析方式',options:[['HTF POI','大小周期联动'],['Single TF','只看单一周期'],['直接小周期做','直接小周期做'],['Other','其他 / 临时试单']]})));
  mount('entry-location-fields',M.FIELDS.logic.filter(f=>f.name==='entryLocation').map(f=>({...f,label:'关键位置',options:[['前高/前低','前高 / 前低'],['OB','订单块 OB'],['FVG','缺口 FVG / IMB'],['OTE','OTE 回调区'],['其他关键位','其他关键位']]})));
  mount('logic-basic-fields',M.FIELDS.logic.filter(f=>f.name==='entryMethods').map(f=>({...f,label:'下单方式',options:[['Reaction + Pullback','回调挂限价单'],['主动跟价入场','直接市价进'],['Direct POI Entry','到位提前挂单']]})));
  mount('reference-model-fields',M.FIELDS.logic.filter(f=>f.name==='reviewModels').map(f=>({...f,label:'历史 / 通用模型标签',options:f.options.filter(([key])=>!['HTF POI','Single TF','直接小周期做','Other'].includes(key))})));
  mount('entry-condition-fields',M.FIELDS.logic.filter(f=>f.name==='entryConditions').map(f=>({...f,label:'看到的信号',options:[['Sweep','扫了流动性'],['Reaction','出现好信号 K'],['Displacement','后续 K 线够强'],['Structure','小周期结构转强']]})));
  mount('legacy-entry-fields',M.FIELDS.logic.filter(f=>f.name==='entryModel'));
  mount('timeframe-fields',M.FIELDS.logic.filter(f=>['biasTF','poiTF','executionTF'].includes(f.name)));
  mount('logic-advanced-fields',M.FIELDS.logic.filter(f=>!['entryModel','entrySetupModel','entryLocation','entryMethods','reviewModels','entryConditions','biasTF','poiTF','executionTF','dealingRange','htfSweep','originalDOL','intermediateDOL','ltfEntryPoi','signalCandleQuality','followThrough','breakLevel','closeConfirmation','logicNotes'].includes(f.name)));
  mount('management-fields',M.FIELDS.management);
  mount('result-basic-fields',M.FIELDS.result.filter(f=>f.name!=='costNotes'));
  mount('result-advanced-fields',M.FIELDS.result.filter(f=>f.name==='costNotes'));
  mount('psychology-fields',M.FIELDS.review.filter(f=>f.name==='psychology').map(f=>({...f,label:'心态干扰（有依据才选）',options:M.PSYCHOLOGY.filter(x=>x!=='缺乏管理规则')})));
  mount('management-issue-fields',M.FIELDS.review.filter(f=>f.name==='managementIssues').map(f=>({...f,label:'管理问题（研究用）'})));
  mount('review-fields',M.FIELDS.review.filter(f=>!['psychology','managementIssues'].includes(f.name)));

  // Enhance mounted plain-Chinese cards & dropdown labels without breaking VM mount test.
  for (const card of byId('strategy-fields').querySelectorAll('label')) {
    const input = card.querySelector('input'), span = card.querySelector('span');
    const info = PLAIN_ENTRY_MODELS.find(x => x.value === input?.value);
    if (info && span) { card.title = info.summary; span.textContent = info.label; }
  }
  for (const card of byId('logic-basic-fields').querySelectorAll('label')) {
    const input = card.querySelector('input'), span = card.querySelector('span');
    const info = PLAIN_EXECUTIONS.find(x => x.value === input?.value);
    if (info && span) { card.title = info.summary; span.textContent = info.label; }
  }
  for (const boxId of ['entry-location-fields', 'entry-condition-fields']) {
    const map = boxId === 'entry-location-fields' ? PLAIN_LOCATION_DISPLAY : PLAIN_SIGNAL_DISPLAY;
    for (const label of byId(boxId)?.querySelectorAll('label') || []) {
      const input = label.querySelector('input'), span = label.querySelector('span');
      if (input && span && map[input.value]) span.textContent = map[input.value];
    }
  }
  const htfTextarea = form.querySelector('textarea[name="originalPlan"]');
  if (htfTextarea) htfTextarea.placeholder = '用一句人话描述大周期：例如 1D 上升趋势，回落到折价区前低 + FVG，上方有等高点目标';
  const ltfTextarea = form.querySelector('textarea[name="logicNotes"]');
  if (ltfTextarea) ltfTextarea.placeholder = '用一句人话描述小周期反应：例如 4H 扫破前低后收强阳，后续一根大阳线延续';
  const categorySelect = byId('plan-category')?.querySelector('select[name="tradeCategory"]');
  if (categorySelect) {
    const labelSpan = categorySelect.closest('label')?.querySelector('span');
    if (labelSpan) labelSpan.textContent = '交易类型（旧分类）';
    for (const opt of categorySelect.options) if (CATEGORY_DISPLAY[opt.value]) opt.textContent = CATEGORY_DISPLAY[opt.value];
  }
  for (const control of flatControls()) {
    const labels = M.ENTRY_LABELS[control.name]; if (!labels) continue;
    if (control.tagName === 'SELECT') for (const option of control.options) if (labels[option.value]) option.textContent = labels[option.value];
    if ((control.type === 'checkbox' || control.type === 'radio') && !['reviewModels', 'entryLocation', 'entryMethods', 'entryConditions'].includes(control.name)) {
      const text = control.closest('label')?.querySelector('span');
      if (text && labels[control.value]) text.textContent = labels[control.value];
    }
  }

  function appendCustomCheckbox(boxId, fieldName, value) {
    const list = byId(boxId)?.querySelector('.choices');
    if (!list || [...list.querySelectorAll('input')].some(c => c.value === value)) return;
    const l = el('label'), c = el('input');
    c.type = 'checkbox'; c.name = fieldName; c.value = value;
    l.dataset.customTag = 'true';
    l.append(c, el('span', '', value));
    list.append(l);
  }
  function hydrateCustomCheckboxes() {
    const custom = loadCustomTags();
    for (const val of custom.locations) appendCustomCheckbox('entry-location-fields', 'entryLocation', val);
    for (const val of custom.signals) appendCustomCheckbox('entry-condition-fields', 'entryConditions', val);
  }
  hydrateCustomCheckboxes();

  function renderTfQuickPicks() {
    const box = byId('tf-quick-picks');
    if (!box) return;
    box.replaceChildren();
    for (const preset of TF_PRESETS) {
      const btn = el('button', 'tag-pill tf-pill', preset.label);
      btn.type = 'button'; btn.dataset.tfLabel = preset.label; btn.setAttribute('aria-pressed', 'false');
      btn.onclick = () => {
        const current = read().values;
        const already = E.stable(current.biasTF || []) === E.stable(preset.bias) && E.stable(current.executionTF || []) === E.stable(preset.exec);
        const nextBias = already ? [] : preset.bias, nextExec = already ? [] : preset.exec;
        for (const c of flatControls().filter(x => x.name === 'biasTF')) c.checked = nextBias.includes(c.value);
        for (const c of flatControls().filter(x => x.name === 'executionTF')) c.checked = nextExec.includes(c.value);
        const triggerControl = flatControls().find(x => x.name === 'executionTF') || flatControls().find(x => x.name === 'biasTF');
        if (triggerControl) triggerControl.dispatchEvent(new Event('input', { bubbles: true }));
      };
      box.append(btn);
    }
  }
  renderTfQuickPicks();

  function optionalDrawerCounts(v) {
    return {
      htf: [v.marketCondition, v.originalDOL, v.originalPlan, (v.poiTF || []).length > 0, v.dealingRange, v.htfSweep, v.intermediateDOL].filter(Boolean).length,
      ltfNote: v.logicNotes ? 1 : 0,
      riskStop: [v.invalidation, v.tpBasis, v.stopTriggerPrice, v.movedSL, v.stopFillPrice].filter(Boolean).length,
      selfExtra: (Array.isArray(v.psychology) ? v.psychology.length : 0) + (Array.isArray(v.managementIssues) ? v.managementIssues.length : 0) + (v.cause ? 1 : 0)
    };
  }
  function syncOptionalDrawers(v) {
    const counts = optionalDrawerCounts(v);
    for (const [id, cnt, text] of [
      ['htf-detail-badge', counts.htf, counts.htf ? '已填 ' + counts.htf + ' 项' : ''],
      ['ltf-note-badge', counts.ltfNote, counts.ltfNote ? '已填' : ''],
      ['risk-stop-badge', counts.riskStop, counts.riskStop ? '已填 ' + counts.riskStop + ' 项' : ''],
      ['self-extra-badge', counts.selfExtra, counts.selfExtra ? '已填 ' + counts.selfExtra + ' 项' : '']
    ]) {
      const badge = byId(id);
      if (badge) { badge.hidden = cnt === 0; badge.textContent = text; }
    }
  }
  function syncTimeframeControls(v) {
    const biasSel = byId('tf-bias-select'), poiSel = byId('tf-poi-select'), execSel = byId('tf-exec-select');
    if (biasSel) {
      const bVal = Array.isArray(v.biasTF) && v.biasTF.length ? v.biasTF[0] : '';
      if (bVal && ![...biasSel.options].some(o => o.value === bVal)) biasSel.append(new Option(bVal, bVal));
      biasSel.value = bVal;
    }
    if (poiSel) {
      const pVal = Array.isArray(v.poiTF) && v.poiTF.length ? v.poiTF[0] : '';
      if (pVal && ![...poiSel.options].some(o => o.value === pVal)) poiSel.append(new Option(pVal, pVal));
      poiSel.value = pVal;
    }
    if (execSel) {
      const eVal = Array.isArray(v.executionTF) && v.executionTF.length ? v.executionTF[0] : '';
      if (eVal && ![...execSel.options].some(o => o.value === eVal)) execSel.append(new Option(eVal, eVal));
      execSel.value = eVal;
    }
    document.querySelectorAll('#tf-quick-picks [data-tf-label]').forEach(btn => {
      const preset = TF_PRESETS.find(p => p.label === btn.dataset.tfLabel);
      const active = preset && E.stable(v.biasTF || []) === E.stable(preset.bias) && E.stable(v.executionTF || []) === E.stable(preset.exec);
      btn.setAttribute('aria-pressed', String(Boolean(active)));
    });
    const ltfBadge = byId('ltf-detail-badge');
    if (ltfBadge) {
      const cnt = [v.entrySetupModel, v.ltfEntryPoi, v.sweep, v.signalCandleQuality, v.displacement, v.followThrough, v.trigger, (v.required || []).length > 0, (v.structure || []).length > 0, v.breakLevel].filter(Boolean).length;
      ltfBadge.hidden = cnt === 0;
      ltfBadge.textContent = cnt ? '已填 ' + cnt + ' 项' : '';
    }
  }

  for (const [selId, fieldName] of [['tf-bias-select', 'biasTF'], ['tf-poi-select', 'poiTF'], ['tf-exec-select', 'executionTF']]) {
    const sel = byId(selId);
    if (!sel) continue;
    const applyTfSelect = event => {
      if (event) event.stopPropagation();
      const val = sel.value;
      for (const c of flatControls().filter(x => x.name === fieldName)) c.checked = Boolean(val) && c.value === val;
      const triggerControl = flatControls().find(x => x.name === fieldName);
      if (triggerControl) triggerControl.dispatchEvent(new Event('input', { bubbles: true }));
    };
    sel.addEventListener('input', applyTfSelect);
    sel.addEventListener('change', applyTfSelect);
  }

  function syncFrameworkVisibility(r) {
    const v = r.values || {}, models = M.entrySelections(r, 'reviewModels');
    const onlySingle = models.length === 1 && models[0] === 'Single TF';
    const onlyLtf = models.length === 1 && models[0] === '直接小周期做';
    const onlyOther = models.length === 1 && models[0] === 'Other';
    const hasBias = Array.isArray(v.biasTF) && v.biasTF.length > 0;
    const hasZone = Array.isArray(v.poi) && v.poi.some(x => ['Discount', 'Premium', 'Equilibrium'].includes(x));
    const hasHtfData = hasBias || Boolean(v.htfBias) || hasZone || (Array.isArray(v.entryLocation) && v.entryLocation.length > 0) || Boolean(v.marketCondition) || Boolean(v.originalDOL) || Boolean(v.originalPlan);
    const hasLtfData = (Array.isArray(v.executionTF) && v.executionTF.length > 0) || M.entrySelections(r, 'entryConditions').length > 0 || Boolean(v.logicNotes);
    if (byId('htf-analysis-card')) byId('htf-analysis-card').hidden = (onlyLtf || onlyOther) && !hasHtfData;
    if (byId('ltf-analysis-card')) byId('ltf-analysis-card').hidden = onlyOther && !hasLtfData;
    if (byId('tf-bias-wrap')) byId('tf-bias-wrap').hidden = onlySingle && !hasBias;
    if (byId('htf-card-title')) byId('htf-card-title').textContent = onlySingle ? '单一周期 · 趋势与关键位置' : '大周期 · 方向与区域';
    if (byId('ltf-card-title')) byId('ltf-card-title').textContent = onlySingle ? '单一周期 · 盘面反应与触发' : '小周期 · 到位反应';
  }

  document.querySelectorAll('#htf-zone-pills .zone-pill').forEach(btn => {
    btn.onclick = () => {
      const target = btn.dataset.zoneValue, zoneKeys = ['Discount', 'Premium', 'Equilibrium'];
      const poiBoxes = flatControls().filter(c => c.name === 'poi');
      const targetBox = poiBoxes.find(c => c.value === target);
      if (!targetBox) return;
      const wasChecked = targetBox.checked;
      for (const box of poiBoxes) if (zoneKeys.includes(box.value)) box.checked = box.value === target ? !wasChecked : false;
      targetBox.dispatchEvent(new Event('input', { bubbles: true }));
    };
  });

  function syncZonePills(v) {
    const pois = Array.isArray(v.poi) ? v.poi : [];
    document.querySelectorAll('#htf-zone-pills .zone-pill').forEach(btn => {
      btn.setAttribute('aria-pressed', String(pois.includes(btn.dataset.zoneValue)));
    });
  }

  // Build interactive tag pickers for "做得好的地方" and "踩的坑".
  function renderTagPickers() {
    const custom = loadCustomTags();
    const goodBox = byId('good-tags'), didWellInput = form.querySelector('[name="didWell"]');
    if (goodBox && didWellInput) {
      goodBox.replaceChildren();
      for (const tag of [...new Set([...GOOD_TAGS, ...custom.good])]) {
        const btn = el('button', 'tag-pill good-pill', tag);
        btn.type = 'button'; btn.dataset.tagValue = tag; btn.setAttribute('aria-pressed', 'false');
        btn.onclick = () => {
          const items = splitTokens(didWellInput.value, /[；;、+\n]+/);
          const next = items.includes(tag) ? items.filter(x => x !== tag) : [...items, tag];
          didWellInput.value = next.join('；');
          didWellInput.dispatchEvent(new Event('input', { bubbles: true }));
        };
        goodBox.append(btn);
      }
    }
    const mistakeBox = byId('mistake-tags'), mistakeInput = form.querySelector('[name="mistake"]');
    if (mistakeBox && mistakeInput) {
      mistakeBox.replaceChildren();
      const groups = custom.mistakes.length
        ? [...MISTAKE_GROUPS.slice(0, -1), { group: '自定义', items: custom.mistakes }, MISTAKE_GROUPS.at(-1)]
        : MISTAKE_GROUPS;
      for (const g of groups) {
        const row = el('div', 'mistake-group');
        row.append(el('span', 'mistake-group-label', g.group));
        const list = el('div', 'mistake-group-items');
        for (const item of g.items) {
          const val = typeof item === 'string' ? item : item.value;
          const text = typeof item === 'string' ? item : item.label;
          const btn = el('button', 'tag-pill ' + (val === 'None' ? 'neutral-pill' : 'bad-pill'), text);
          btn.type = 'button'; btn.dataset.mistakeValue = val; btn.setAttribute('aria-pressed', 'false');
          btn.onclick = () => {
            const current = splitTokens(mistakeInput.value, /\s*\+\s*|[；;、]+/).map(x => LEGACY_MISTAKE_MAP[x] || x);
            let next;
            if (val === 'None') next = current.includes('None') || current.includes('无明显问题') ? [] : ['None'];
            else {
              const cleaned = current.filter(x => x !== 'None' && x !== '无明显问题');
              next = cleaned.includes(val) ? cleaned.filter(x => x !== val) : [...cleaned, val];
            }
            mistakeInput.value = next.join(' + ');
            mistakeInput.dispatchEvent(new Event('input', { bubbles: true }));
          };
          list.append(btn);
        }
        row.append(list); mistakeBox.append(row);
      }
    }
  }
  renderTagPickers();

  function renameCustomTag(kind, oldVal, rawNew) {
    const nextVal = String(rawNew || '').trim();
    if (!nextVal || nextVal === oldVal) return false;
    const custom = loadCustomTags();
    custom[kind] = [...new Set(custom[kind].map(x => x === oldVal ? nextVal : x))];
    saveCustomTags(custom);
    if (kind === 'locations' || kind === 'signals') {
      const boxId = kind === 'locations' ? 'entry-location-fields' : 'entry-condition-fields';
      const fieldName = kind === 'locations' ? 'entryLocation' : 'entryConditions';
      const inputs = [...(byId(boxId)?.querySelectorAll(`input[name="${fieldName}"]`) || [])];
      const oldInput = inputs.find(c => c.value === oldVal);
      const existing = inputs.find(c => c !== oldInput && c.value === nextVal);
      let trigger = existing || oldInput;
      const wasChecked = Boolean(oldInput?.checked);
      if (oldInput) {
        if (existing) {
          if (wasChecked) existing.checked = true;
          oldInput.closest('label')?.remove();
        } else {
          oldInput.value = nextVal;
          const span = oldInput.closest('label')?.querySelector('span');
          if (span) span.textContent = nextVal;
        }
      }
      if (wasChecked && trigger) trigger.dispatchEvent(new Event('input', { bubbles: true }));
    } else if (kind === 'good') {
      const didWellInput = form.querySelector('[name="didWell"]');
      if (didWellInput) {
        const items = splitTokens(didWellInput.value, /[；;、+\n]+/);
        if (items.includes(oldVal)) {
          didWellInput.value = [...new Set(items.map(x => x === oldVal ? nextVal : x))].join('；');
          didWellInput.dispatchEvent(new Event('input', { bubbles: true }));
        }
      }
      renderTagPickers();
      syncTagPickers(read().values);
    } else if (kind === 'mistakes') {
      const mistakeInput = form.querySelector('[name="mistake"]');
      if (mistakeInput) {
        const cur = splitTokens(mistakeInput.value, /\s*\+\s*|[；;、]+/);
        if (cur.includes(oldVal)) {
          mistakeInput.value = [...new Set(cur.map(x => x === oldVal ? nextVal : x))].join(' + ');
          mistakeInput.dispatchEvent(new Event('input', { bubbles: true }));
        }
      }
      renderTagPickers();
      syncTagPickers(read().values);
    }
    syncCustomTagManagerButtons();
    return true;
  }

  function deleteCustomTag(kind, val) {
    const custom = loadCustomTags();
    custom[kind] = custom[kind].filter(x => x !== val);
    saveCustomTags(custom);
    if (kind === 'locations' || kind === 'signals') {
      const boxId = kind === 'locations' ? 'entry-location-fields' : 'entry-condition-fields';
      const fieldName = kind === 'locations' ? 'entryLocation' : 'entryConditions';
      const box = byId(boxId);
      const target = [...(box?.querySelectorAll(`input[name="${fieldName}"]`) || [])].find(c => c.value === val);
      const wasChecked = Boolean(target?.checked);
      if (target) {
        target.checked = false;
        target.closest('label')?.remove();
      }
      const fallback = box?.querySelector(`input[name="${fieldName}"]`);
      if (wasChecked) {
        if (fallback) fallback.dispatchEvent(new Event('input', { bubbles: true }));
        else { record = read(); update(); save(); }
      }
    } else if (kind === 'good') {
      const didWellInput = form.querySelector('[name="didWell"]');
      if (didWellInput) {
        const next = splitTokens(didWellInput.value, /[；;、+\n]+/).filter(x => x !== val);
        didWellInput.value = next.join('；');
        didWellInput.dispatchEvent(new Event('input', { bubbles: true }));
      }
      renderTagPickers();
      syncTagPickers(read().values);
    } else if (kind === 'mistakes') {
      const mistakeInput = form.querySelector('[name="mistake"]');
      if (mistakeInput) {
        const next = splitTokens(mistakeInput.value, /\s*\+\s*|[；;、]+/).filter(x => x !== val);
        mistakeInput.value = next.join(' + ');
        mistakeInput.dispatchEvent(new Event('input', { bubbles: true }));
      }
      renderTagPickers();
      syncTagPickers(read().values);
    }
    syncCustomTagManagerButtons();
  }

  function renderCustomTagManagerPanel(row, kind) {
    const custom = loadCustomTags(), items = custom[kind] || [];
    let panel = row.querySelector('.custom-tag-manager');
    if (!items.length) {
      panel?.remove();
      row.querySelector('.manage-custom-tags')?.setAttribute('aria-expanded', 'false');
      return;
    }
    if (!panel) {
      panel = el('div', 'custom-tag-manager');
      row.append(panel);
    }
    panel.replaceChildren();
    for (const val of items) {
      const line = el('div', 'custom-tag-manager-row');
      const input = el('input');
      input.type = 'text'; input.maxLength = 24; input.value = val; input.setAttribute('aria-label', '编辑自定义标签 ' + val);
      const saveBtn = el('button', '', '改名'); saveBtn.type = 'button';
      const delBtn = el('button', 'custom-tag-del', '删除'); delBtn.type = 'button';
      const applyRename = () => {
        if (renameCustomTag(kind, val, input.value)) notice('已将自定义标签改名为「' + input.value.trim() + '」', 'success');
        else { input.value = val; notice('标签名未变化。', 'info'); }
      };
      saveBtn.onclick = applyRename;
      input.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); applyRename(); } };
      delBtn.onclick = () => { deleteCustomTag(kind, val); notice('已删除自定义标签「' + val + '」', 'info'); };
      line.append(input, saveBtn, delBtn);
      panel.append(line);
    }
  }

  function syncCustomTagManagerButtons() {
    const custom = loadCustomTags();
    document.querySelectorAll('.custom-tag-row').forEach(row => {
      const addBtn = row.querySelector('.add-custom-tag');
      if (!addBtn) return;
      const kind = addBtn.dataset.customKind, count = (custom[kind] || []).length;
      let mgrBtn = row.querySelector('.manage-custom-tags');
      if (!mgrBtn) {
        mgrBtn = el('button', 'manage-custom-tags', '');
        mgrBtn.type = 'button';
        mgrBtn.setAttribute('aria-expanded', 'false');
        mgrBtn.onclick = () => {
          const existing = row.querySelector('.custom-tag-manager');
          if (existing) {
            existing.remove();
            mgrBtn.setAttribute('aria-expanded', 'false');
          } else {
            mgrBtn.setAttribute('aria-expanded', 'true');
            renderCustomTagManagerPanel(row, kind);
          }
        };
        addBtn.after(mgrBtn);
      }
      mgrBtn.textContent = '管理自定义 (' + count + ')';
      mgrBtn.hidden = count === 0;
      if (count === 0) {
        row.querySelector('.custom-tag-manager')?.remove();
        mgrBtn.setAttribute('aria-expanded', 'false');
      } else if (row.querySelector('.custom-tag-manager')) {
        renderCustomTagManagerPanel(row, kind);
      }
    });
  }
  syncCustomTagManagerButtons();

  // Inline custom tag addition (locations, signals, good, mistakes).
  document.querySelectorAll('.add-custom-tag').forEach(btn => {
    btn.onclick = () => {
      const row = btn.closest('.custom-tag-row'), kind = btn.dataset.customKind;
      if (!row || row.querySelector('.custom-tag-inline')) return;
      btn.hidden = true;
      const mgrBtn = row.querySelector('.manage-custom-tags');
      if (mgrBtn) mgrBtn.hidden = true;
      row.querySelector('.custom-tag-manager')?.remove();
      mgrBtn?.setAttribute('aria-expanded', 'false');
      const box = el('div', 'custom-tag-inline');
      const input = el('input'); input.type = 'text'; input.maxLength = 24; input.placeholder = '输入新标签名';
      const ok = el('button', 'primary', '添加'); ok.type = 'button';
      const cancel = el('button', '', '取消'); cancel.type = 'button';
      const close = () => { box.remove(); btn.hidden = false; syncCustomTagManagerButtons(); };
      const submit = () => {
        const val = input.value.trim();
        if (!val) { close(); return; }
        const custom = loadCustomTags();
        if (!custom[kind].includes(val)) { custom[kind].push(val); saveCustomTags(custom); }
        if (kind === 'locations') {
          appendCustomCheckbox('entry-location-fields', 'entryLocation', val);
          const cb = [...flatControls()].find(c => c.name === 'entryLocation' && c.value === val);
          if (cb) { cb.checked = true; cb.dispatchEvent(new Event('input', { bubbles: true })); }
        } else if (kind === 'signals') {
          appendCustomCheckbox('entry-condition-fields', 'entryConditions', val);
          const cb = [...flatControls()].find(c => c.name === 'entryConditions' && c.value === val);
          if (cb) { cb.checked = true; cb.dispatchEvent(new Event('input', { bubbles: true })); }
        } else if (kind === 'good') {
          renderTagPickers();
          const didWellInput = form.querySelector('[name="didWell"]');
          const items = splitTokens(didWellInput.value, /[；;、+\n]+/);
          if (!items.includes(val)) didWellInput.value = [...items, val].join('；');
          didWellInput.dispatchEvent(new Event('input', { bubbles: true }));
        } else if (kind === 'mistakes') {
          renderTagPickers();
          const mistakeInput = form.querySelector('[name="mistake"]');
          const cur = splitTokens(mistakeInput.value, /\s*\+\s*|[；;、]+/).filter(x => x !== 'None' && x !== '无明显问题');
          if (!cur.includes(val)) mistakeInput.value = [...cur, val].join(' + ');
          mistakeInput.dispatchEvent(new Event('input', { bubbles: true }));
        }
        close();
        notice('已添加自定义标签「' + val + '」', 'success');
      };
      ok.onclick = submit; cancel.onclick = close;
      input.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); submit(); } if (e.key === 'Escape') close(); };
      box.append(input, ok, cancel); row.append(box); input.focus();
    };
  });

  function syncTagPickers(v) {
    const goodItems = splitTokens(v.didWell, /[；;、+\n]+/);
    document.querySelectorAll('#good-tags [data-tag-value]').forEach(btn => {
      const active = goodItems.includes(btn.dataset.tagValue);
      btn.setAttribute('aria-pressed', String(active));
    });
    const rawMistakes = splitTokens(v.mistake, /\s*\+\s*|[；;、]+/);
    const normalizedMistakes = rawMistakes.map(x => x === 'None' ? 'None' : (LEGACY_MISTAKE_MAP[x] || x));
    const isNone = normalizedMistakes.includes('None') || normalizedMistakes.includes('无明显问题');
    document.querySelectorAll('#mistake-tags [data-mistake-value]').forEach(btn => {
      const val = btn.dataset.mistakeValue;
      const active = val === 'None' ? isNone : normalizedMistakes.includes(val);
      btn.setAttribute('aria-pressed', String(active));
    });
  }

  form.querySelectorAll('[type="datetime-local"]').forEach(c => c.step = '1');
  const OBJECTIVE = ['symbol', 'customSymbol', 'exchange', 'instrumentType', 'status', 'direction', 'entryTime', 'exitTime', 'entry', 'exit', 'quantity', 'entryComposition', 'quantityUnit', 'riskAmount', 'quantityEvidence', 'pointValue', 'contractEvidence', 'contractType', 'actualR', 'rBasis', 'fees', 'funding', 'grossPnl', 'atr', 'atrPeriod', 'mfe', 'mae', 'equityPeakR', 'movedSL', 'stopFillPrice', 'poiTouches', 'poiLow', 'poiHigh', 'poiFormedTime', 'poiRetestTime', 'tradeId', 'slEvidence', 'tpEvidence', 'orderType', 'strategyExitTime', 'resultStatus', 'costNotes', 'entryModel', 'reviewModel'];
  const NUMERIC_OUTPUTS = new Set(['actualR', 'entry', 'exit', 'quantity', 'riskAmount', 'pointValue', 'fees', 'funding', 'grossPnl', 'atr', 'atrPeriod', 'mfe', 'mae', 'equityPeakR', 'movedSL', 'stopFillPrice', 'poiLow', 'poiHigh', 'price', 'recordedRemaining', 'newSL']);
  function readonlyField(control) {
    if (control.dataset.autoLocked) return;
    control.dataset.autoLocked = 'true'; control.hidden = true; control.disabled = true;
    const label = control.type === 'radio' ? control.closest('fieldset') : control.closest('label');
    if (!label) return;
    if (control.type === 'radio') { const choices = label.querySelector('.choices'); if (choices) choices.hidden = true; if (label.querySelector('[data-auto-name="direction"]')) return; }
    const output = el('output', 'auto-value'); output.dataset.autoName = control.name || control.dataset.rowField;
    if (control.dataset.rowField) output.dataset.autoRow = control.closest('[data-row-id]')?.dataset.rowId;
    label.append(output);
  }
  flatControls().filter(c => OBJECTIVE.includes(c.name)).forEach(readonlyField);

  function updateObjectiveOutputs(r) {
    const research = M.summary(r).research, a = research.automatic || {}, account = research.account || {};
    document.querySelectorAll('[data-auto-name]').forEach(output => {
      const key = output.dataset.autoName, e = output.dataset.autoRow ? [...r.events, ...r.riskLegs, ...r.targets].find(e => e.id === output.dataset.autoRow) : null;
      let value = e ? e[key] : r.values[key];
      if (!e && key === 'actualR') value = account.netR ?? account.afterFeesR ?? M.cost(r).net ?? M.cost(r).beforeFunding;
      if (!e && key === 'resultStatus') { const result = account.netR; value = M.noFill(r.values) ? '不适用' : r.values.status !== 'closed' ? '未结束' : result === null || result === undefined ? '成本未知' : Math.abs(result) < 1e-8 ? '保本' : result > 0 ? '盈利' : '亏损'; }
      if (!e && key === 'atr') value = a.atr; if (!e && key === 'atrPeriod') value = 14;
      if (!e && key === 'riskAmount') value = M.risk(r).initialRisk;
      if (key === 'direction') value = r.values.direction === 'Long' ? '做多 Long' : r.values.direction === 'Short' ? '做空 Short' : null;
      output.textContent = NUMERIC_OUTPUTS.has(key) && M.n(value) !== null ? (key === 'actualR' ? M.rText(value) : ['quantity', 'recordedRemaining'].includes(key) ? qty(value) : price(value)) : displayValue(key, value);
      output.classList.toggle('unknown', !valPresent(value));
    });
  }

  const MANUAL_FIELDS = new Set(['symbol', 'customSymbol', 'exchange', 'instrumentType', 'status', 'direction', 'entryTime', 'exitTime', 'entry', 'exit', 'quantity', 'entryComposition']);
  function updateBasicLocks(r) {
    manualBasics = !catalogIndex.has(r.tradeId) && !r.provenance.fills?.length && !r.extensions.marketFile && !Object.keys(r.provenance.importMapping || {}).length;
    const manual = byId('manual-basic');
    manual.hidden = !manualBasics && !researchMode;
    manual.querySelector('summary').textContent = manualBasics ? '填写新交易的基础信息' : '成交基础信息 · 自动读取';
    if (researchMode || manualBasics && !r.values.symbol) manual.open = true;
    flatControls().filter(c => MANUAL_FIELDS.has(c.name)).forEach(c => {
      const locked = !manualBasics; c.hidden = locked; c.disabled = locked;
      const field = c.type === 'radio' ? c.closest('fieldset') : c.closest('label');
      field.querySelectorAll('[data-auto-name]').forEach(output => output.hidden = !locked);
      if (c.type === 'radio') field.querySelector('.choices').hidden = locked;
    });
  }

  function applyViewState() {
    const scope = mode === 'card' ? 'card' : viewScope;
    document.body.dataset.reviewScope = scope;
    byId('simple-review').setAttribute('aria-pressed', String(viewScope === 'simple'));
    byId('full-research').setAttribute('aria-pressed', String(viewScope === 'research'));
    byId('summary-review').setAttribute('aria-pressed', String(viewScope === 'summary'));
    byId('review-view-switch').hidden = mode === 'card';
    byId('card-view-switch').hidden = mode !== 'card';
    byId('print-card').hidden = mode !== 'card';
    document.body.classList.toggle('capture', mode === 'card');
    byId('data-tools').hidden = mode === 'card' || viewScope === 'summary';
    form.hidden = mode === 'card' || viewScope === 'summary';
    byId('summary-dashboard').hidden = mode === 'card' || viewScope !== 'summary';
    byId('screenshot-view').hidden = mode !== 'card';
    byId('edit-mode').setAttribute('aria-pressed', String(mode === 'edit'));
    byId('card-mode').setAttribute('aria-pressed', String(mode === 'card' && !fullCard));
    byId('research-card-mode').setAttribute('aria-pressed', String(mode === 'card' && fullCard));
  }

  function setViewScope(nextScope) {
    viewScope = nextScope;
    researchMode = nextScope === 'research';
    mode = 'edit';
    form.querySelectorAll('.event-advanced').forEach(d => d.open = researchMode);
    const current = read(), stats = M.eventStats(current), mid = current.events.some((e, i) => e.kind === 'add' || e.kind === 'adjust' || e.kind === 'exit' && stats[i]?.remaining > 1e-9);
    byId('section-4').open = researchMode ? current.events.length > 0 : mid;
    byId('section-4').classList.toggle('has-events', current.events.length > 0);
    updateBasicLocks(current);
    applyViewState();
    if (nextScope === 'research') mountResearchCharts();
    if (nextScope === 'summary') renderSummaryDashboard();
  }
  function setResearchMode(full) { setViewScope(full ? 'research' : 'simple'); }

  function renderSummary(r, s) {
    const v = r.values, a = s.research.actual || {}, account = s.research.account || {}, net = account.netR ?? s.cost.net, after = account.afterFeesR ?? s.cost.beforeFunding, recorded = M.n(v.actualR), actual = net ?? after ?? recorded;
    const label = net !== null && net !== undefined ? '实际净 R' : after !== null && after !== undefined ? 'R · 扣费未含资金费' : '已记录 R';
    const summary = byId('summary-line'); summary.replaceChildren();
    const empty = M.noFill(v), heading = el('div', 'trade-heading'), identity = el('div', 'trade-identity');
    identity.append(el('h2', '', [v.symbol === 'other' ? v.customSymbol : v.symbol, v.direction === 'Long' ? '做多' : v.direction === 'Short' ? '做空' : ''].filter(Boolean).join(' · ') || '新的一笔'), el('span', 'trade-state', displayValue('status', v.status)));
    const result = el('div', 'trade-performance');
    const rEl = el('strong', '', empty ? '未成交' : actual === null || actual === undefined ? 'R 未知' : (actual > 0 ? '+' : '') + M.rText(actual));
    if (!empty && actual !== null && actual !== undefined && Math.abs(actual) > 1e-8) rEl.classList.add(actual > 0 ? 'is-win' : 'is-loss');
    result.append(rEl, el('span', '', label)); heading.append(identity, result);
    const dates = el('p', 'trade-dates', empty ? '未成交' : time(v.entryTime) + ' → ' + (v.exitTime ? time(v.exitTime) : v.status === 'open' ? '持仓中' : '清仓时间未知'));
    const facts = el('div', 'trade-facts');
    [['入场', price(v.entry)], ['出场', price(v.exit)], ['数量', qty(v.quantity)], ['最高浮盈/浮亏', metric(a.mfe) + ' / ' + metric(a.mae)]].forEach(([name, value]) => {
      const item = el('span'); item.append(el('small', '', name + ' '), el('b', '', empty ? '—' : value)); facts.append(item);
    });
    summary.append(heading, dates, facts);
  }

  function renderIssues(warnings) {
    const info = warnings.filter(w => issueLevel(w) === 'info'), alerts = warnings.filter(w => issueLevel(w) !== 'info');
    byId('info-notes').hidden = !info.length; byId('info-count').textContent = '来源与填写提示 · ' + info.length;
    byId('info-list').replaceChildren(...info.map(w => el('li', '', w)));
    byId('warning-list').replaceChildren(...alerts.map(w => el('li', '', w)));
    byId('price-warning').hidden = !alerts.length;
  }
  const valPresent = v => v !== null && v !== undefined && v !== '';
  function reviewStatus(r) { return tradeReviewState(r); }

  function tradeNetR(r) {
    const s = M.summary(r), c = s.research?.account || {};
    return c.netR ?? c.afterFeesR ?? s.cost?.net ?? s.cost?.beforeFunding ?? M.n(r.values?.actualR);
  }

  function updateTradeNav() {
    const sorted = M.sortRecords(catalog);
    const pendingCount = sorted.filter(r => !isTradeReviewed(r)).length;
    const badge = byId('pending-review-badge');
    if (badge) {
      badge.textContent = catalog.length ? (pendingCount ? '待复盘 ' + pendingCount + ' 笔' : '全部已复盘') : '';
      badge.classList.toggle('is-done', catalog.length > 0 && pendingCount === 0);
    }
    const labelEl = byId('current-trade-label');
    if (labelEl) {
      const v = record.values || {};
      const sym = v.symbol === 'other' ? (v.customSymbol || '其他') : (v.symbol || v.instrument || '');
      const dir = v.direction === 'Long' ? '做多' : v.direction === 'Short' ? '做空' : '';
      const dt = v.entryTime ? v.entryTime.slice(5, 16).replace('T', ' ') : '';
      labelEl.textContent = sym ? [sym, dir, dt].filter(Boolean).join(' · ') : (catalog.length ? '选择一笔交易（共 ' + catalog.length + ' 笔）' : catalogLabel);
    }
    if (byId('prev-trade')) byId('prev-trade').disabled = !sorted.length;
    if (byId('next-unreviewed')) byId('next-unreviewed').disabled = !sorted.length;
  }

  function filteredCatalog() {
    const symbol = byId('filter-symbol')?.value || '', direction = byId('filter-direction')?.value || '', review = byId('filter-review')?.value || '', date = byId('filter-date')?.value || '';
    const q = drawerSearch.trim().toLowerCase();
    return M.sortRecords(catalog).filter(r => {
      const v = r.values || {}, ev = M.effectiveEvaluation(r), stage = reviewStage(r);
      if (symbol && v.symbol !== symbol) return false;
      if (direction && v.direction !== direction) return false;
      if (date && !v.entryTime?.startsWith(date)) return false;
      if (review && ![reviewStatus(r), stage, v.status].includes(review)) return false;
      if (drawerStatus === 'pending' && isTradeReviewed(r)) return false;
      if (drawerStatus === 'reviewed' && !isTradeReviewed(r)) return false;
      if (drawerStatus === 'open' && v.status !== 'open') return false;
      if (q) {
        const dirCN = v.direction === 'Long' ? '做多 long' : v.direction === 'Short' ? '做空 short' : '';
        const haystack = [v.symbol, v.customSymbol, v.instrument, dirCN, v.entryTime, r.tradeId, v.thesis, ev.nextAction, QUALITY_DISPLAY[ev.quality]].join(' ').toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }

  function renderTradeDrawer() {
    const listEl = byId('trade-list'), countEl = byId('trade-list-count'), moreBtn = byId('load-more-trades');
    if (!listEl) return;
    listEl.replaceChildren();
    const matches = filteredCatalog();
    const visible = matches.slice(0, drawerLimit);
    if (!visible.length) {
      listEl.append(el('p', 'empty-state', catalog.length ? '没有符合筛选条件的交易，换个关键词试试。' : catalogLabel));
    } else {
      for (const r of visible) {
        const v = r.values || {}, ev = M.effectiveEvaluation(r), stage = reviewStage(r), net = tradeNetR(r), sym = (v.symbol === 'other' ? v.customSymbol : v.symbol) || v.instrument || '未命名';
        const btn = el('button', 'trade-item' + (r.tradeId === record.tradeId ? ' is-active' : ''));
        btn.type = 'button'; btn.setAttribute('role', 'option'); btn.setAttribute('aria-selected', String(r.tradeId === record.tradeId));
        const left = el('div', 'trade-item-main');
        const dirText = v.direction === 'Long' ? '做多' : v.direction === 'Short' ? '做空' : '';
        left.append(el('strong', '', [sym, dirText].filter(Boolean).join(' · ')), el('small', '', (v.entryTime || '时间未知').replace('T', ' ').slice(0, 16)));
        const right = el('div', 'trade-item-side');
        const stageLabels = { final_confirmed: '已复盘', ai_reviewed: 'AI 已评', draft_saved: '草稿已保存', pending_verification: '待核实', open: '持仓中', non_applicable: '不适用', unreviewed: '待复盘' };
        const tagText = v.status === 'open' ? '持仓中' : ev.quality ? ((QUALITY_DISPLAY[ev.quality] || ev.quality) + (isTradeReviewed(r) ? '' : '·草稿')) : (stageLabels[stage] || '待复盘');
        const tagClass = ev.quality ? 'q-' + ev.quality.replace(/[^A-Za-z]/g, '').toLowerCase() : isTradeReviewed(r) ? 'is-reviewed' : 'is-pending';
        const rStr = M.noFill(v) ? '未成交' : (net === null || net === undefined ? 'R 未知' : (net > 0 ? '+' : '') + fmt(net) + 'R');
        const rSpan = el('b', net > 0 ? 'is-win' : net < 0 ? 'is-loss' : '', rStr);
        right.append(el('span', 'drawer-tag ' + tagClass, tagText), rSpan);
        btn.append(left, right);
        btn.onclick = () => {
          jumpToTrade(r.tradeId);
          setDrawerOpen(false);
        };
        listEl.append(btn);
      }
    }
    if (countEl) countEl.textContent = matches.length ? `显示 ${visible.length} / 共 ${matches.length} 笔` : '0 笔匹配';
    if (moreBtn) moreBtn.hidden = matches.length <= drawerLimit;
  }

  function setDrawerOpen(open) {
    drawerOpen = !!open;
    const drawer = byId('trade-drawer'), btn = byId('toggle-trade-drawer');
    if (drawer) drawer.hidden = !drawerOpen;
    if (btn) btn.setAttribute('aria-expanded', String(drawerOpen));
    if (drawerOpen) renderTradeDrawer();
  }

  function renderCatalog() {
    const selected = byId('history-select').value, sel = byId('history-select'); sel.replaceChildren(new Option('选择一笔交易', ''));
    const symbol = byId('filter-symbol')?.value || '', direction = byId('filter-direction')?.value || '', review = byId('filter-review')?.value || '', date = byId('filter-date')?.value || '';
    for (const r of M.sortRecords(catalog)) {
      if (symbol && r.values.symbol !== symbol || direction && r.values.direction !== direction || date && !r.values.entryTime?.startsWith(date)) continue;
      if (review && ![reviewStatus(r), r.values.status].includes(review)) continue;
      const status = r.values.status === 'open' ? '持仓中' : isTradeReviewed(r) ? '已复盘' : reviewStatus(r) === 'needs_info' ? '待补充' : '未复盘';
      sel.append(new Option((r.values.entryTime || '时间未知').replace('T', ' ') + ' · ' + (r.values.symbol || r.values.instrument) + ' ' + (r.values.direction || '') + ' · ' + status, String(catalogIndex.get(r.tradeId))));
    }
    if ([...sel.options].some(o => o.value === selected)) sel.value = selected;
    const statistics = byId('library-research'); statistics.replaceChildren();
    for (const [title, key] of [['实际持仓窗口', 'actual'], ['原始 SL / TP 模拟窗口', 'simulation']]) {
      const section = el('section', 'research-window'); section.append(el('h3', '', title)); const table = el('table', 'reach-table');
      const header = el('tr');['目标', '触达率', '确认样本', '未知 / 观察中 / 不适用'].forEach(text => header.append(el('th', '', text))); table.append(header);
      E.reachSummary(catalog, key).forEach(row => {
        const line = el('tr');[row.level + 'R', row.probability === null ? '未知' : fmt(row.probability * 100) + '%', row.hit + ' / ' + row.samples, row.unknown + ' / ' + row.observing + ' / ' + row.notApplicable].forEach(text => line.append(el('td', '', text)));
        table.append(line);
      });
      section.append(table); statistics.append(section);
    }
    if (byId('filter-symbol')) {
      const value = byId('filter-symbol').value; byId('filter-symbol').replaceChildren(new Option('全部品种', ''));
      [...new Set(catalog.map(r => r.values.symbol).filter(Boolean))].sort().forEach(s => byId('filter-symbol').append(new Option(s, s)));
      byId('filter-symbol').value = value;
    }
    updateTradeNav();
    if (drawerOpen) renderTradeDrawer();
    if (viewScope === 'summary' && mode === 'edit') renderSummaryDashboard();
  }

  async function marketFor(r) {
    const file = r.extensions.marketFile; if (!file) throw Error('未发布此交易的行情包，后台同步后自动重试。');
    const key = file + '|' + (r.extensions.marketVersion || r.research?.asof || ''); if (marketCache.has(key)) return marketCache.get(key);
    const response = await fetch(file + '?v=' + encodeURIComponent(r.extensions.marketVersion || r.research?.asof || '')); if (!response.ok) throw Error('行情包暂不可用。');
    let data;
    if (r.extensions.marketCompression === 'gzip') {
      if (typeof DecompressionStream === 'function') data = await new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).json();
      else if (r.extensions.marketFallbackFile) { const fallback = await fetch(r.extensions.marketFallbackFile); if (!fallback.ok) throw Error('行情回退文件不可用。'); data = await fallback.json(); }
      else throw Error('此浏览器暂不支持压缩行情，已保留后台计算结果。');
    } else data = await response.json();
    data = E.validateMarket(r, data); marketCache.set(key, data); return data;
  }
  async function recalcCurrent() {
    const snapshot = read(), sequence = ++marketSequence; byId('recalc-status').textContent = '正在自动读取行情与回算…';
    try {
      const loaded = await marketFor(snapshot);
      if (sequence !== marketSequence || read().tradeId !== snapshot.tradeId) return { ok: false, stale: true };
      activeMarket = loaded; loadingMarketId = snapshot.tradeId;
      const next = E.recalculate(read(), activeMarket); record = next; update(); save(); mountResearchCharts();
      const names = { actual: '实际窗口', simulation: '原始计划模拟', account: '仓位与成本' };
      const statusText = '已自动回算：' + (next.research.updatedWindows.map(k => names[k]).join('、') || '数据未改变') + '。缺失行情保留未知。';
      byId('recalc-status').textContent = statusText;
      return { ok: true, status: statusText };
    } catch (error) {
      if (sequence === marketSequence) {
        const msg = manualBasics ? '手动记录：缺少成交或行情证据的指标保留未知。' : '待回算：' + error.message;
        byId('recalc-status').textContent = msg;
        update();
        return { ok: false, message: msg };
      }
      return { ok: false, stale: true };
    }
  }
  function queueRecalc() { clearTimeout(calcTimer); byId('recalc-status').textContent = '正在自动读取行情与回算…'; calcTimer = setTimeout(recalcCurrent, 350); }

  function mountResearchCharts() {
    if (!researchMode || !activeMarket || !root.ReviewChart) return;
    const current = read();
    current.events.forEach((event, i) => {
      const chart = byId('events').children[i]?.querySelector('.event-chart'); if (!chart || chart.dataset.mountedFor === current.tradeId + event.id) return; chart.dataset.mountedFor = current.tradeId + event.id;
      root.ReviewChart.mount(chart, {
        rows: activeMarket.priceRows, engine: E, entryTime: msValue(current.values.entryTime), initialTime: msValue(event.executionTime || current.values.entryTime), timeframe: event.candleTF || event.signalTF || '1H', onPick: (action, candle, tf) => {
          const next = read(), e = next.events.find(e => e.id === event.id); if (!e) return;
          const cutoff = Number.isFinite(E.eventTime(e)) ? E.eventTime(e) : E.strategyEnd(next, activeMarket.asofMs); if (Number.isFinite(cutoff) && candle.time + candle.durationMs > cutoff) throw Error('所选K线收盘晚于实际执行，不能用未来行情解释管理。');
          if (action === '风险信号') {
            e.signalTF = tf; e.signalCandle = candle; e.signalTime = e.confirmation === '收盘确认' ? M.bjTime(candle.time + candle.durationMs) : '';
            if (!e.signalTime) e.note = (e.note || '') + '（已选风险K线；盘中确切信号时刻未知）';
          } else { e[action === '同向参考' ? 'forwardTime' : 'reverseTime'] = M.bjTime(candle.time); e.candleTF = tf; }
          restore(next); save(); queueRecalc();
        }
      });
    });
    const chart = byId('poi-chart');
    if (chart && !chart.dataset.mountedFor) {
      chart.dataset.mountedFor = current.tradeId;
      root.ReviewChart.mount(chart, {
        rows: activeMarket.priceRows, engine: E, entryTime: msValue(current.values.entryTime), actions: ['确认 POI 区域'], onPick: (_, candle) => {
          const next = E.setPoiFromCandle(read(), candle, activeMarket.priceRows, read().values.poi?.find(p => ['IMB', 'FVG'].includes(p)) || 'candle');
          restore(next); save(); queueRecalc();
        }
      });
    }
  }
  const msValue = M.epoch;
  function flatControls() { return [...form.elements].filter(c => c.name && !c.dataset.rowField); }
  function read() {
    const controls = flatControls(), v = { ...record.values };
    for (const name of new Set(controls.map(c => c.name))) {
      const group = controls.filter(c => c.name === name);
      if (group[0].type === 'checkbox') {
        const known = new Set(group.map(c => c.value)), previous = Array.isArray(v[name]) ? v[name] : v[name] ? [v[name]] : [];
        const selected = [...group.filter(c => c.checked).map(c => c.value), ...previous.filter(x => !known.has(x))];
        if (!['entryMethods', 'reviewModels', 'entryConditions'].includes(name) || E.stable(selected) !== E.stable(M.entrySelections(record, name))) v[name] = selected;
      } else v[name] = group[0].type === 'radio' ? (group.find(c => c.checked)?.value || '') : group[0].value;
    }
    const next = { ...record, values: v, tradeId: v.tradeId || record.tradeId };
    for (const name of ['targets', 'riskLegs', 'events']) next[name] = [...byId(name).children].filter(c => c.dataset.rowId).map(row => {
      const prev = record[name].find(r => r.id === row.dataset.rowId) || {}; const out = { ...prev, id: row.dataset.rowId };
      row.querySelectorAll('[data-row-field]').forEach(c => out[c.dataset.rowField] = c.value); return out;
    });
    return next;
  }
  function setControl(control, value) {
    const val = asValue(value);
    if (control.type === 'checkbox') control.checked = Array.isArray(value) && value.includes(control.value);
    else if (control.type === 'radio') control.checked = val === control.value;
    else {
      if (control.tagName === 'SELECT' && val && ![...control.options].some(o => o.value === val)) control.append(new Option(val + '（导入原值）', val));
      if (control.dataset.numericFallback && M.n(val) !== null) { control.type = 'number'; delete control.dataset.numericFallback; }
      control.value = val;
      if (val && control.value !== val && control.type === 'number') { control.type = 'text'; control.dataset.numericFallback = 'true'; control.value = val; }
    }
  }
  function restore(next) {
    const prevTradeId = record?.tradeId;
    record = M.normalize(next); record.values.tradeId = record.tradeId;
    if (prevTradeId && prevTradeId !== record.tradeId) {
      const pasteInput = byId('ai-paste-input'), pastePanel = byId('ai-paste-panel');
      if (pasteInput) { pasteInput.value = ''; delete pasteInput.dataset.targetTradeId; }
      if (pastePanel) pastePanel.hidden = true;
      byId('toggle-ai-paste')?.setAttribute('aria-expanded', 'false');
      byId('price-options').open = false;
      const archivePanel = byId('archive-panel');
      if (archivePanel) archivePanel.hidden = true;
      byId('toggle-archive-panel')?.setAttribute('aria-expanded', 'false');
    }
    if (!record.values.poiAttention && record.values.poiTouches === '当时未关注') record.values.poiAttention = '未关注';
    for (const name of ['targets', 'riskLegs', 'events']) record[name] = record[name].map(r => ({ ...r, id: r.id || M.id() }));
    if (loadingMarketId !== record.tradeId || activeMarket && activeMarket.instrument !== record.values.instrument) {
      activeMarket = null; loadingMarketId = ''; if (byId('poi-chart')) delete byId('poi-chart').dataset.mountedFor;
    }
    for (const name of ['tradeCategory', 'entryModel', 'adherence', 'quality']) {
      const value = asValue(record.values[name]), controls = flatControls().filter(c => c.name === name);
      if (value && controls.some(c => c.type === 'radio') && !controls.some(c => c.value === value)) {
        const l = el('label'), c = el('input'); c.type = 'radio'; c.name = name; c.value = value;
        l.append(c, el('span', '', value + '（导入原值）'));
        controls[0].closest('fieldset').querySelector('.choices').append(l);
      }
    }
    const viewValues = { ...record.values, ...Object.fromEntries(['entryMethods', 'reviewModels', 'entryConditions'].map(key => [key, M.entrySelections(record, key)])) };
    for (const [name, values] of Object.entries(viewValues)) if (Array.isArray(values)) {
      const controls = flatControls().filter(c => c.name === name && c.type === 'checkbox'); if (!controls.length) continue;
      for (const value of values) if (!controls.some(c => c.value === value)) {
        const l = el('label'), c = el('input'); c.type = 'checkbox'; c.name = name; c.value = value;
        l.append(c, el('span', '', (PLAIN_MODEL_DISPLAY[value] || PLAIN_LOCATION_DISPLAY[value] || PLAIN_SIGNAL_DISPLAY[value] || M.entryChoiceText(name, value)) + '（原值）'));
        const targetList = name === 'reviewModels' ? byId('reference-model-fields').querySelector('.choices') : controls[0].closest('fieldset').querySelector('.choices');
        (targetList || controls[0].closest('fieldset').querySelector('.choices')).append(l);
      }
    }
    flatControls().forEach(c => setControl(c, viewValues[c.name]));
    renderRows(); update();
    if (expandedTradeId !== record.tradeId) {
      expandedTradeId = record.tradeId;
      setViewScope(viewScope);
      const counts = optionalDrawerCounts(record.values || {});
      for (const [drawerId, cnt] of [
        ['htf-detail-drawer', counts.htf],
        ['ltf-note-drawer', counts.ltfNote],
        ['risk-stop-detail', counts.riskStop],
        ['self-extra-drawer', counts.selfExtra]
      ]) {
        const d = byId(drawerId);
        if (d) d.open = cnt > 0;
      }
    }
    byId('history-select').value = catalogIndex.has(record.tradeId) ? String(catalogIndex.get(record.tradeId)) : '';
    updateTradeNav();
    if (drawerOpen) renderTradeDrawer();
    queueRecalc();
  }

  function renderRows() {
    const hasOpening = !M.noFill(record.values) && Boolean(record.values.entryTime);
    for (const [name, defs] of [['targets', M.TARGET], ['riskLegs', M.LEG], ['events', M.EVENT]]) {
      const box = byId(name); box.replaceChildren();
      record[name].forEach((data, index) => {
        const row = el('div', 'repeat-row'); row.dataset.rowId = data.id;
        if (name === 'events') row.classList.add(data.kind === 'add' ? 'event-add' : data.kind === 'exit' ? 'event-exit' : 'event-other');
        const kindLabel = data.kind === 'warning' ? '风险备注' : data.kind === 'add' ? '加仓' : data.kind === 'adjust' ? '调整止损' : '减仓 / 退出';
        const rowTitle = name === 'targets' ? '原始目标 ' + (index + 1) : name === 'riskLegs' ? '建仓风险 ' + (index + 1) : '操作 ' + (index + (hasOpening ? 2 : 1)) + ' · ' + kindLabel;
        const header = el('div', 'repeat-head'); header.append(el('strong', '', rowTitle));
        if (name === 'events') {
          const badgeCls = data.kind === 'add' ? 'is-add' : data.kind === 'exit' ? 'is-exit' : 'is-other';
          const badgeText = data.kind === 'add' ? '加仓 +' + qty(data.quantity) : data.kind === 'exit' ? '减仓 -' + qty(data.quantity) : kindLabel;
          header.append(el('span', 'op-badge ' + badgeCls, badgeText));
        }
        const remove = el('button', '', '移除'); remove.type = 'button'; remove.hidden = name === 'events' && data.fillBillIds?.length > 0;
        remove.onclick = () => { const next = read(); next[name] = next[name].filter(r => r.id !== data.id); next.extensions.removedRows = next.extensions.removedRows || []; next.extensions.removedRows.push({ collection: name, removedAt: stamp(), value: read()[name].find(r => r.id === data.id) }); restore(next); save(); notice('已移除该条记录。', 'info'); };
        header.append(remove); row.append(header);
        const basics = el('div', 'fields three' + (name === 'events' ? ' event-basics' : '')), advanced = el('details', 'extras'), extraBody = el('div', 'fields three mt'); advanced.append(el('summary', '', '信号与仓位明细（选填）'), extraBody);
        const mainNames = ['reason', 'note']; advanced.classList.add('research-only', 'event-advanced'); advanced.open = researchMode;
        const warningReverseNames = ['signalTime', 'signalTF', 'confirmation', 'signalType'];
        const isWarningEvent = name === 'events' && data.kind === 'warning';
        for (const def of defs) {
          if (isWarningEvent && warningReverseNames.includes(def.name)) continue;
          const field = definitionField(def, true);
          (name === 'events' && !mainNames.includes(def.name) ? extraBody : basics).append(field);
        }
        if (name === 'events') {
          const reasonSelect = basics.querySelector('[data-row-field="reason"]');
          const noteInput = basics.querySelector('[data-row-field="note"]');
          const reasonLabel = reasonSelect?.closest('label');
          if (reasonLabel) reasonLabel.hidden = true;
          if (data.kind === 'add') {
            const noteSpan = noteInput?.closest('label')?.querySelector('span');
            if (noteSpan) noteSpan.textContent = '加仓说明（选填）';
            if (noteInput) {
              const addWrap = el('div', 'add-note-picker-block');
              addWrap.append(el('span', 'field-label', '加仓原因（选填，点一下填入下方说明）'));
              const picker = el('div', 'tag-picker add-note-picker');
              for (const tag of ADD_EVENT_NOTES) {
                const btn = el('button', 'tag-pill add-note-pill', tag);
                btn.type = 'button';
                btn.dataset.addNote = tag;
                btn.setAttribute('aria-pressed', 'false');
                btn.onclick = () => {
                  const items = splitTokens(noteInput.value, /[；;、+\n]+/);
                  const next = items.includes(tag) ? items.filter(x => x !== tag) : [...items, tag];
                  noteInput.value = next.join('；');
                  noteInput.dispatchEvent(new Event('input', { bubbles: true }));
                };
                picker.append(btn);
              }
              addWrap.append(picker);
              basics.prepend(addWrap);
            }
          } else if (reasonSelect) {
            const reasonWrap = el('div', 'reason-picker-block');
            reasonWrap.append(el('span', 'field-label', '操作原因（点一下即可）'));
            const picker = el('div', 'tag-picker reason-picker');
            for (const [val, text] of CORE_EVENT_REASONS) {
              const btn = el('button', 'tag-pill reason-pill', text);
              btn.type = 'button';
              btn.dataset.reasonValue = val;
              btn.setAttribute('aria-pressed', 'false');
              btn.onclick = () => {
                reasonSelect.value = reasonSelect.value === val ? '' : val;
                reasonSelect.dispatchEvent(new Event('input', { bubbles: true }));
              };
              picker.append(btn);
            }
            const moreSel = el('select', 'reason-more-select');
            moreSel.setAttribute('aria-label', '其他操作原因');
            moreSel.append(new Option('其他原因 ▾', ''));
            for (const [val, text] of EXTRA_EVENT_REASONS) moreSel.append(new Option(text, val));
            const applyMoreReason = event => {
              if (event) event.stopPropagation();
              reasonSelect.value = moreSel.value;
              reasonSelect.dispatchEvent(new Event('input', { bubbles: true }));
            };
            moreSel.addEventListener('input', applyMoreReason);
            moreSel.addEventListener('change', applyMoreReason);
            picker.append(moreSel);
            reasonWrap.append(picker);
            basics.prepend(reasonWrap);
          }
        }
        row.append(basics);
        if (name === 'events') {
          const output = el('p', 'event-output hint'); output.dataset.eventOutput = data.id; row.append(output, advanced);
          const research = el('section', 'strength-panel conditional research-only'); research.dataset.strengthPanel = data.id;
          research.append(el('h3', '', '反向力度研究'), el('p', 'hint', '含影线区间、实体与推动波段分别计算；没有强制退出阈值。'));
          const chartDetails = el('details', 'extras event-chart-container research-only'); chartDetails.append(el('summary', '', '在历史图表选择风险 K 线')); const chart = el('div', 'event-chart'); chartDetails.append(chart); row.append(chartDetails);
          const picks = el('div', 'fields two mt'); picks.hidden = true;
          for (const prefix of ['forward', 'reverse']) {
            const l = el('label', '', (prefix === 'forward' ? '同向' : '反向') + '参考历史 K 线'); const select = el('select'); const bundle = record.extensions.candles; select.append(new Option('从完整 ' + (bundle?.timeframe || '1H') + ' 行情选择（选填）', ''));
            if(bundle && bundle.instrument && bundle.instrument === record.values.instrument)(bundle.candles||[]).forEach(c=>select.append(new Option(M.bjTime(c.time).replace('T',' '),M.bjTime(c.time))));
            select.value=data[prefix+'Time']||'';
            select.onchange = () => {
              if (!select.value || !bundle || !bundle.instrument || bundle.instrument !== record.values.instrument) return;
              const next = read(), e = next.events[index]; if (!e) return; e.candleHistory = e.candleHistory || []; e.candleHistory.push({ prefix, time: e[prefix + 'Time'] || null, ohlc: Object.fromEntries(['Open', 'High', 'Low', 'Close'].map(k => [k, e[prefix + k] || null])) });
              e[prefix + 'Time'] = select.value; e.candleTF = bundle.timeframe;['Open', 'High', 'Low', 'Close'].forEach(k => e[prefix + k] = '');
              try { const applied = M.applyCandles(next, bundle); restore(applied.record); save(); } catch (error) { notice(error.message); }
            };
            l.append(select); picks.append(l);
          }
          research.append(picks);
          const strengthFields = el('details', 'extras'); strengthFields.append(el('summary', '', '结构意义与原始观察（选填）')); const grid = el('div', 'fields three mt');
          M.STRENGTH.filter(def => ['structureBreak', 'strengthNote'].includes(def.name)).forEach(def => grid.append(definitionField(def, true))); strengthFields.append(grid); research.append(strengthFields);
          const strengthOutput = el('p', 'strength-output hint'); strengthOutput.dataset.strengthOutput = data.id; research.append(strengthOutput); row.append(research);
          const revDrawer = el('details', 'extras reverse-signal-drawer');
          const hasRevData = M.REVERSE_SIGNAL.some(def => data[def.name] !== undefined && data[def.name] !== null && data[def.name] !== '');
          revDrawer.open = data.kind === 'warning' || hasRevData;
          revDrawer.append(el('summary', '', '反向风险信号研究区（选填 · 无操作警告也可保存，不作强制规则）'));
          const revGrid = el('div', 'fields three mt-sm');
          if (isWarningEvent) {
            M.EVENT.filter(def => warningReverseNames.includes(def.name)).forEach(def => revGrid.append(definitionField(def, true)));
          }
          M.REVERSE_SIGNAL.forEach(def => revGrid.append(definitionField(def, true)));
          revDrawer.append(revGrid);
          row.append(revDrawer);
        }
        row.querySelectorAll('[data-row-field]').forEach(c => setControl(c, data[c.dataset.rowField])); box.append(row);
        if (name !== 'events') row.querySelectorAll('[data-row-field]').forEach(c => { if (['time', 'entry', 'quantity', 'evidence'].includes(c.dataset.rowField)) readonlyField(c); });
        if (name === 'events') {
          const facts = el('p', 'execution-facts', data.kind === 'warning' ? '风险判断（非成交 · 信号时间不代替执行时间）' : time(data.executionTime) + ' · ' + (data.kind === 'add' ? '加仓' : data.kind === 'adjust' ? '调整止损' : '减仓 / 退出') + ' ' + qty(data.quantity) + ' @ ' + price(data.price)); header.after(facts);
          if (data.fillBillIds?.length) { const source = el('details', 'extras research-only'), pre = el('pre', 'json-preview', JSON.stringify((record.provenance.fills || []).filter(f => data.fillBillIds.includes(f.billId)), null, 2)); source.append(el('summary', '', '底层成交 · ' + data.fillBillIds.length + ' 笔'), pre); row.append(source); }
          const lockedEventFields = data.fillBillIds?.length ? ['kind', 'executionTime', 'price', 'quantity', 'recordedRemaining', 'candleSource'] : ['candleSource'];
          row.querySelectorAll('[data-row-field]').forEach(c => { if (lockedEventFields.includes(c.dataset.rowField)) readonlyField(c); });
        }
      });
    }
  }

  function save() {
    clearTimeout(timer); record = read(); record.updatedAt = new Date().toISOString();
    try {
      if (protectedDraftRaw !== null) { localStorage.setItem(KEY + '-unreadable-backup-' + Date.now(), protectedDraftRaw); protectedDraftRaw = null; }
      localStorage.setItem(KEY, JSON.stringify(record));
      const rawReviews = localStorage.getItem(REVIEWS) || '{}'; let reviews;
      try { reviews = JSON.parse(rawReviews); if (!reviews || Array.isArray(reviews) || typeof reviews !== 'object') throw Error('shape'); } catch (error) { localStorage.setItem(REVIEWS + '-backup-' + Date.now(), rawReviews); reviews = {}; }
      reviews[record.tradeId] = extractReviewPatch(record);
      localStorage.setItem(REVIEWS, JSON.stringify(reviews));
      const idx = catalogIndex.get(record.tradeId);
      if (idx !== undefined) catalog[idx] = E.mergeRecord(reviews[record.tradeId], catalog[idx]);
      updateTradeNav();
      const savedAt = shortTime();
      byId('draft-status').textContent = '已自动保存 · ' + savedAt + ' · 当前浏览器';
      const footerSave = byId('footer-save-status');
      const stage = reviewStage(record);
      const stageLabel = isTradeReviewed(record) ? '已复盘' : stage === 'ai_reviewed' ? 'AI 已评' : stage === 'pending_verification' ? '待核实' : stage === 'draft_saved' ? '草稿已保存' : '';
      if (footerSave) footerSave.textContent = stageLabel ? '已保存 · ' + savedAt + ' · ' + stageLabel : '已自动保存 · ' + savedAt;
      return true;
    } catch (e) {
      byId('draft-status').textContent = '草稿保存失败，请导出 JSON';
      const footerSave = byId('footer-save-status');
      if (footerSave) footerSave.textContent = '保存失败，请导出 JSON';
      notice('浏览器存储不可用或已满。请先导出 JSON；当前内容仍留在页面。', 'error');
      return false;
    }
  }
  function archiveCurrent() {
    if (!meaningful(read())) return true;
    try {
      const raw = localStorage.getItem(HISTORY) || '[]', history = JSON.parse(raw); if (!Array.isArray(history)) throw Error('history');
      const next = compactHistory([...history, { archivedAt: new Date().toISOString(), record: read() }]);
      if (next.length < history.length + 1 && !localStorage.getItem(HISTORY + '-before-limit')) localStorage.setItem(HISTORY + '-before-limit', raw);
      localStorage.setItem(HISTORY, JSON.stringify(next)); return true;
    } catch (e) { notice('当前草稿无法归档，已保留页面内容。请先导出 JSON 或历史，再重试。'); return false; }
  }
  function meaningful(r) { return Object.entries(r.values).some(([k, v]) => k !== 'tradeId' && v !== '' && v !== null && v !== undefined && (!Array.isArray(v) || v.length)) || r.events.length || r.targets.length || r.riskLegs.length || Object.keys(r.research).length || Boolean(r.extensions?.aiReview || r.extensions?.finalReview || r.extensions?.gdocArchive || (r.extensions?.screenshots || []).length); }
  function stage(next, message, { confirm = true, merge = true } = {}) {
    if (merge && next.tradeId === read().tradeId) next = E.mergeRecord(read(), next);
    else if (merge) { try { const prior = JSON.parse(localStorage.getItem(REVIEWS) || '{}')[next.tradeId]; if (prior) next = E.mergeRecord(prior, next); } catch (error) { /* Current draft archives independently. */ } }
    const replace = () => { if (!archiveCurrent()) return; if (meaningful(read()) && !save()) return; clearTimeout(timer); restore(next); save(); setMode('edit'); refreshHistory(); byId('reset-confirm').hidden = true; pendingAction = null; notice(message + ' · 原草稿已归档', 'success'); };
    if (!confirm || !meaningful(read())) { replace(); return; }
    pendingAction = replace; byId('reset-message').textContent = message + '。当前草稿先归档，不覆盖旧记录。'; byId('reset-confirm').hidden = false; byId('cancel-reset').focus(); byId('reset-confirm').scrollIntoView({ block: 'center' });
  }

  function entryModelSummaryText(r) {
    const models = M.entrySelections(r, 'reviewModels');
    if (models.length) return models.map(k => PLAIN_MODEL_DISPLAY[k] || M.entryChoiceText('reviewModels', k)).join(' + ');
    if (r.values.reviewModel) return PLAIN_MODEL_DISPLAY[r.values.reviewModel] || M.entryChoiceText('reviewModel', r.values.reviewModel);
    if (r.values.entryModel) return PLAIN_MODEL_DISPLAY[r.values.entryModel] || M.entryChoiceText('entryModel', r.values.entryModel);
    return '';
  }
  function entryFormulaText(r) {
    const v = r.values || {};
    const models = M.entrySelections(r, 'reviewModels');
    const isSingleTf = models.includes('Single TF') && !models.includes('HTF POI');
    const fw = entryModelSummaryText(r);
    const bias = (v.biasTF || []).join('/'), exec = (v.executionTF || []).join('/');
    const tf = bias && exec ? bias + ' → ' + exec : (exec || bias);
    const fwPart = fw ? (tf ? fw + '（' + tf + '）' : fw) : (tf ? '周期 ' + tf : '');
    const htfBits = [
      BIAS_DISPLAY[v.htfBias] || '',
      ...(Array.isArray(v.poi) ? v.poi.filter(x => ZONE_DISPLAY[x]).map(x => ZONE_DISPLAY[x].split(' ')[0]) : []),
      ...(Array.isArray(v.entryLocation) ? v.entryLocation.map(x => PLAIN_LOCATION_DISPLAY[x] || x) : [])
    ].filter(Boolean);
    const sigs = M.entrySelections(r, 'entryConditions').map(x => PLAIN_SIGNAL_DISPLAY[x] || M.entryChoiceText('entryConditions', x)).join(' + ');
    const methods = M.entrySelections(r, 'entryMethods').map(x => PLAIN_EXECUTION_DISPLAY[x] || M.entryChoiceText('entryMethods', x)).join(' + ');
    return [
      fwPart,
      htfBits.length ? (isSingleTf ? '趋势/位置：' : '大周期：') + htfBits.join(' + ') : '',
      sigs ? (isSingleTf ? '反应：' : '小周期：') + sigs : '',
      methods ? '下单：' + methods : ''
    ].filter(Boolean).join(' ｜ ');
  }

  function displayValue(name, value) {
    if ((name === 'time' || /(?:Time|FormedTime|RetestTime)$/.test(name)) && value) return time(value);
    if (name === 'tradeCategory' && CATEGORY_DISPLAY[value]) return CATEGORY_DISPLAY[value];
    if (name === 'adherence' && ADHERENCE_DISPLAY[value]) return ADHERENCE_DISPLAY[value];
    if (name === 'quality' && QUALITY_DISPLAY[value]) return QUALITY_DISPLAY[value];
    if (name === 'mistake' && value) return plainMistakeText(value);
    if (name === 'entryLocation' && value) {
      if (Array.isArray(value)) return value.map(v => PLAIN_LOCATION_DISPLAY[v] || M.entryChoiceText(name, v)).join(' + ');
      return PLAIN_LOCATION_DISPLAY[value] || M.entryChoiceText(name, value);
    }
    if (['entryModel', 'reviewModel', 'entryMethods', 'reviewModels', 'entryConditions'].includes(name) && value !== null && value !== undefined && value !== '') {
      const map = name === 'entryConditions' ? PLAIN_SIGNAL_DISPLAY : name === 'entryMethods' ? PLAIN_EXECUTION_DISPLAY : PLAIN_MODEL_DISPLAY;
      if (Array.isArray(value)) return value.map(v => map[v] || PLAIN_MODEL_DISPLAY[v] || M.entryChoiceText(name, v)).join(' + ');
      return map[value] || PLAIN_MODEL_DISPLAY[value] || M.entryChoiceText(name, value);
    }
    if (M.ENTRY_LABELS[name]?.[value]) return M.ENTRY_LABELS[name][value];
    if (Array.isArray(value)) return value.map(v => displayValue(name, v)).join(' + ');
    if (value === null || value === undefined || value === '') return '未记录';
    const radio = flatControls().find(c => c.name === name && c.type === 'radio' && c.value === String(value));
    if (radio) return radio.closest('label').querySelector('span')?.textContent || String(value);
    const control = flatControls().find(c => c.name === name && c.tagName === 'SELECT');
    return control ? [...control.options].find(o => o.value === String(value))?.textContent || String(value) : String(value);
  }

  function appendFacts(parent, title, items) {
    const filtered = items.filter(([, v]) => v !== undefined && v !== null && v !== '' && (!Array.isArray(v) || v.length)); if (!filtered.length) return;
    const section = el('section', 'card-block' + (title === '真实管理时间轴' ? ' compact-timeline' : '')); section.append(el('h3', '', title)); const dl = el('dl');
    filtered.forEach(([label, value]) => { const row = el('div', 'fact-line'); row.append(el('dt', '', label), el('dd', '', M.str(value))); row.lastChild.title = M.str(value); dl.append(row); }); section.append(dl); parent.append(section);
  }

  function renderResearch(r) {
    const s = M.summary(r), research = s.research, actual = research.actual || {}, simulation = research.simulation || {}, account = research.account || {};
    const brief = byId('research-summary'); brief.replaceChildren();
    const actualR = account.netR ?? account.afterFeesR ?? s.cost.net ?? s.cost.beforeFunding;
    const tiles = [[(account.netR ?? s.cost.net) !== null && (account.netR ?? s.cost.net) !== undefined ? '已核实全部成本净 R' : '扣成交费未含资金费 R', actualR === null ? '未知' : fmt(actualR) + 'R'], ['持仓窗口 MFE / MAE', metric(actual.mfe) + ' / ' + metric(actual.mae)], ['实际仓位收益峰值', metric(account.peak)], ['同口径浮盈回吐', metric(account.giveback)]];
    if (!Object.keys(research).length && actualR === null) brief.append(el('p', 'hint', '导入成交或回算后，统计会显示在这里；未知项可以留空。'));
    else for (const [title, value] of tiles) { const tile = el('div'); tile.append(el('span', '', title), el('strong', '', value)); brief.append(tile); }
    const detail = byId('research-detail'); detail.replaceChildren();
    for (const [title, window] of [['实际持仓窗口', actual], ['原始 SL / TP 模拟窗口', simulation]]) {
      const block = el('section', 'research-window'); block.append(el('h3', '', title));
      block.append(el('p', 'hint', 'MFE / MAE：' + metric(window.mfe) + ' / ' + metric(window.mae)));
      const dl = el('div', 'research-touch-row');
      M.LEVELS.forEach(level => {
        const v = window.touches?.[level], state = window.touchStates?.[level];
        dl.append(el('span', v === true ? 'touched' : '', level + 'R ' + ({ hit: '确认触达', miss: '确认未触达', unknown: '未知', not_applicable: '不适用', observing: '仍在观察' }[state] || (v === true ? '确认触达' : v === false ? '确认未触达' : '未知'))));
      });
      block.append(dl);
      appendFacts(block, '来源与完整性', [['行情来源', window.source || '未知'], ['行情周期', window.timeframe || '未知'], ['完整性', window.completeness || '未知'], ['起点 / 终点', time(window.startTime) + ' / ' + time(window.endTime)], ['模拟结局', window.outcome || '']]);
      detail.append(block);
    }
    appendFacts(detail, '成本与实际 R', [['已记录 R 成本口径', displayValue('rBasis', r.values.rBasis)], ['核验结果', s.cost.basis], ['自动扣成交费未含资金费 R', s.cost.beforeFunding === null ? '未知' : fmt(s.cost.beforeFunding) + 'R'], ['自动核实全部成本净 R', s.cost.net === null ? '未知' : fmt(s.cost.net) + 'R'], ['仓位峰值 / 回吐成本口径', account.costBasis || '未知']]);
    const rText = v => v === null || v === undefined ? '未知' : fmt(v) + 'R', a = research.automatic || {}, poi = research.poiTouches || {}, retention = account.retentionPercentBounds;
    appendFacts(detail, '自动计算', [['持仓时间', a.holdingMs === null || a.holdingMs === undefined ? '未知' : fmt(a.holdingMs / 60000) + ' 分钟'], ['加权开仓 / 平仓', fmt(a.weightedEntry) + ' / ' + fmt(a.weightedExit)], ['毛 R', rText(account.grossR)], ['资金费账单', r.provenance.funding?.allCostsKnown ? '已核实' : r.provenance.funding?.note || '未知'], ['多档目标加权 RR', rText(a.weightedTargetRR)], ['ATR / 止损 ATR 倍数', price(a.atr) + ' / ' + fmt(a.slAtrMultiple) + '（' + (a.atrTF || '1H') + '，前14根 TR 简单均值）'], ['利润保留比例', retention?.[0] === null || !retention ? '未知' : (retention[0] === retention[1] ? fmt(retention[0]) : retention.map(fmt).join('～')) + '%'], ['POI 实际回踩', poi.count !== null && poi.count !== undefined ? poi.count + ' 次' : poi.reason || '未知'], ['交易时是否关注回踩', displayValue('poiAttention', r.values.poiAttention)], ['实际管理相对固定计划的毛 R 差', rText(research.managementComparison?.grossRDifference)]]);
    appendFacts(detail, '分批止盈研究（毛 R，不是执行规则）', Object.entries(research.schemes || {}).map(([key, value]) => [({ noPartial: '不分批止盈', at15R40: '1.5R 减仓40%', at2RThird: '2R 减仓1/3', at2R40: '2R 减仓40%' })[key], rText(value.grossR) + ' · ' + (value.outcome || '未知') + (value.reason ? ' · ' + value.reason : '')]));
    for (const effect of research.management || []) {
      const ref = effect.reference; if (!ref) continue;
      const candle = c => time(M.bjTime(c.time)) + ' · ' + [c.open, c.high, c.low, c.close].map(price).join(' / '), pair = (key, suffix = '') => fmt(ref.same[key]) + ' / ' + fmt(ref.opposite[key]) + suffix;
      appendFacts(detail, '事件力度研究 · ' + effect.id, [['同向参考 OHLC', candle(ref.forward)], ['反向信号 OHLC', candle(ref.reverse)], ['共同归一化分母', ref.normalizationPrice], ['完整振幅（同向 / 反向）', pair('rangePercent', '%')], ['方向实体幅度', pair('bodyMovePercent', '%')], ['实体占比', pair('bodyPercent', '%')], ['收盘位置（Low=0 / High=100）', pair('closePosition', '%')], ['振幅 ATR 倍数', pair('rangeAtrMultiple')], ['实体 ATR 倍数', pair('bodyAtrMultiple')], ['相对振幅 / 实体比', fmt(ref.relativeRange) + ' / ' + fmt(ref.directionalOffset)], ['原参考实体已回撤', fmt(ref.referenceBodyRetracedFraction * 100) + '%']]);
    }
    const raw = el('details', 'extras'); raw.append(el('summary', '', '查看导入的完整回算结构与来源')); const pre = el('pre', 'json-preview', JSON.stringify(research, null, 2)); raw.append(pre); detail.append(raw);
  }

  function jumpToTrade(tradeId, customMessage) {
    const idx = catalogIndex.get(tradeId);
    if (idx === undefined) return;
    const incoming = catalog[idx];
    let prior = null;
    try { prior = JSON.parse(localStorage.getItem(REVIEWS) || '{}')[incoming.tradeId]; } catch (error) {}
    viewScope = 'simple';
    researchMode = false;
    stage(E.mergeRecord(prior, incoming), customMessage || ('已载入 ' + (incoming.values.symbol || '交易')), { confirm: false });
    setViewScope('simple');
  }

  function renderSummaryDashboard() {
    const box = byId('summary-dashboard');
    if (!box) return;
    box.replaceChildren();

    const header = el('div', 'summary-top');
    const titleWrap = el('div');
    titleWrap.append(el('h2', '', '复盘小结与错题本'), el('p', 'hint', '按自评统计，AI 测评单独对照。历史已确认的评级沿用原记录。'));
    const scopeBar = el('div', 'scope-pills');
    for (const [key, label] of [['all', '全部交易'], ['recent10', '最近 10 笔'], ['recent20', '最近 20 笔'], ['rated', '只看已评级']]) {
      const btn = el('button', 'scope-pill', label);
      btn.type = 'button'; btn.setAttribute('aria-pressed', String(summaryScope === key));
      btn.onclick = () => { summaryScope = key; renderSummaryDashboard(); };
      scopeBar.append(btn);
    }
    header.append(titleWrap, scopeBar);
    box.append(header);

    if (!catalog.length) {
      box.append(el('p', 'empty-state', catalogLabel));
      return;
    }
    const stats = computeReviewInsights(catalog, { scope: summaryScope });

    const kpis = el('div', 'summary-kpis');
    const goodPct = stats.goodRate === null ? '待评级' : fmt(stats.goodRate * 100) + '%';
    const adhPct = stats.adherenceRate === null ? '暂未记录' : fmt(stats.adherenceRate * 100) + '%';
    const totalRText = stats.totalR === null ? '未知' : (stats.totalR > 0 ? '+' : '') + fmt(stats.totalR) + 'R';
    for (const [title, val, sub, cls] of [
      ['好交易占比（四象限）', goodPct, `好交易 ${stats.goodCount} · 坏交易 ${stats.badCount} · 保本 BE ${stats.beCount}（不计入四象限分母）`, stats.goodRate !== null ? 'is-accent' : ''],
      ['复盘进度', stats.reviewedCount + ' / ' + stats.total, `待复盘 ${stats.pendingCount} · 其中待补充 ${stats.needsInfoCount}`],
      ['按计划执行', adhPct, stats.adherenceCount ? ('完全按计划 ' + stats.followedCount + ' / ' + stats.adherenceCount + ' 笔') : '写复盘时点选“是否按计划”即可统计', ''],
      ['已知净 R 合计', totalRText, '基于 ' + stats.knownRCount + ' 笔已知成本交易' + (stats.avgR !== null ? '（均 ' + (stats.avgR > 0 ? '+' : '') + fmt(stats.avgR) + 'R）' : ''), stats.totalR > 0 ? 'is-win' : stats.totalR < 0 ? 'is-loss' : '']
    ]) {
      const card = el('div', 'summary-kpi-card');
      card.append(el('span', 'kpi-label', title), el('strong', 'kpi-value ' + cls, val), el('small', 'kpi-sub', sub));
      kpis.append(card);
    }
    box.append(kpis);

    // 4-quadrant quality breakdown + separate BE breakdown
    if (stats.ratedCount > 0 || stats.beCount > 0) {
      const qPanel = el('section', 'summary-panel quadrant-panel');
      qPanel.append(el('h3', '', `好 / 坏交易分布（四象限共 ${stats.ratedCount} 笔；保本 BE 另计 ${stats.beCount} 笔）`));
      if (stats.ratedCount > 0) {
        const bar = el('div', 'quadrant-bar'), legend = el('div', 'quadrant-legend');
        for (const [key, label, cls] of [
          ['Good Win', '好交易 · 赚了', 'q-gw'],
          ['Good Loss', '好交易 · 亏了', 'q-gl'],
          ['Bad Win', '坏交易 · 赚了', 'q-bw'],
          ['Bad Loss', '坏交易 · 亏了', 'q-bl']
        ]) {
          const cnt = stats.qualityBreakdown[key] || 0;
          if (cnt > 0) {
            const seg = el('div', 'quadrant-seg ' + cls);
            seg.style.width = (cnt / stats.ratedCount * 100) + '%';
            seg.title = label + ' ' + cnt + ' 笔';
            bar.append(seg);
          }
          const item = el('span', 'quadrant-item ' + cls);
          item.append(el('i', 'q-dot'), el('span', '', label + ' ' + cnt + ' 笔'));
          legend.append(item);
        }
        qPanel.append(bar, legend);
      }
      if (stats.beCount > 0) {
        const beLine = el('div', 'quadrant-legend mt-xs');
        for (const [key, label, cls] of [['Good BE', '好交易 · 保本 (Good BE)', 'q-gbe'], ['Bad BE', '坏交易 · 保本 (Bad BE)', 'q-bbe']]) {
          const item = el('span', 'quadrant-item ' + cls);
          item.append(el('i', 'q-dot'), el('span', '', label + ' ' + (stats.beBreakdown[key] || 0) + ' 笔'));
          beLine.append(item);
        }
        qPanel.append(beLine);
      }
      box.append(qPanel);
    }

    // Two-column board: What Went Well vs Mistake Notebook
    const board = el('div', 'summary-board');

    const goodCol = el('section', 'summary-panel');
    goodCol.append(el('h3', '', '做得好的 TOP 榜（继续保持）'));
    if (!stats.topStrengths.length) {
      goodCol.append(el('p', 'empty-state', '还没有勾选或填写“做得好的地方”。在「写复盘」里点选几个优点标签，这里就会自动总结出你的强项。'));
    } else {
      const maxGood = Math.max(...stats.topStrengths.map(x => x.count));
      for (const item of stats.topStrengths.slice(0, 8)) {
        const row = el('div', 'insight-row');
        const head = el('div', 'insight-head');
        head.append(el('strong', '', item.label), el('span', 'insight-count', item.count + ' 次'));
        const bar = el('div', 'insight-bar'), fill = el('div', 'insight-fill good-fill');
        fill.style.width = Math.max(8, Math.round(item.count / maxGood * 100)) + '%';
        bar.append(fill);
        const jumps = el('div', 'trade-jumps');
        item.trades.slice(0, 5).forEach(t => {
          const b = el('button', 'trade-jump', t.symbol.replace('/USDT', '') + (t.entryTime ? ' ' + t.entryTime.slice(5, 10) : ''));
          b.type = 'button'; b.onclick = () => jumpToTrade(t.tradeId); jumps.append(b);
        });
        row.append(head, bar, jumps);
        goodCol.append(row);
      }
    }

    const badCol = el('section', 'summary-panel');
    badCol.append(el('h3', '', '错题本 · 已确认问题（不去重总亏损防误判）'));
    if (stats.dedupedMistakeSummary.tradeCount > 0) {
      const dSum = stats.dedupedMistakeSummary;
      const rTxt = dSum.totalR === null ? '净 R 未知' : ((dSum.totalR > 0 ? '+' : '') + fmt(dSum.totalR) + 'R（已知 ' + dSum.knownRCount + ' 笔）');
      badCol.append(el('p', 'compare-footnote', `按交易去重共 ${dSum.tradeCount} 笔涉及问题，去重合计净 R：${rTxt}（下方按单标签分别统计，不把多标签重复亏损累加）。`));
    }
    if (!stats.topMistakes.length) {
      badCol.append(el('p', 'empty-state', '暂未记录已确认的踩坑标签或心态干扰。待验证研究假设不自动计入违规。'));
    } else {
      const maxBad = Math.max(...stats.topMistakes.map(x => x.count));
      for (const item of stats.topMistakes.slice(0, 8)) {
        const row = el('div', 'insight-row');
        const head = el('div', 'insight-head');
        const rPart = item.knownRCount ? ' · 关联净 R ' + (item.totalR > 0 ? '+' : '') + fmt(item.totalR) + 'R' : '';
        head.append(el('strong', '', item.label + (item.kind === 'psychology' ? '（心态）' : '')), el('span', 'insight-count bad-count', item.count + ' 次' + rPart));
        const bar = el('div', 'insight-bar'), fill = el('div', 'insight-fill bad-fill');
        fill.style.width = Math.max(8, Math.round(item.count / maxBad * 100)) + '%';
        bar.append(fill);
        const jumps = el('div', 'trade-jumps');
        item.trades.slice(0, 5).forEach(t => {
          const b = el('button', 'trade-jump', t.symbol.replace('/USDT', '') + (t.entryTime ? ' ' + t.entryTime.slice(5, 10) : '') + (t.actualR !== null ? ' (' + (t.actualR > 0 ? '+' : '') + fmt(t.actualR) + 'R)' : ''));
          b.type = 'button'; b.onclick = () => jumpToTrade(t.tradeId); jumps.append(b);
        });
        row.append(head, bar, jumps);
        badCol.append(row);
      }
    }
    board.append(goodCol, badCol);
    box.append(board);

    // Five-tier issue distinction & optional research studies
    const buildCompareCard = (title, rows, emptyHint) => {
      const sec = el('section', 'summary-panel');
      sec.append(el('h3', '', title));
      const untagged = rows.find(r => r.key === '未标注' || r.key === 'none');
      const activeRows = rows.filter(r => r.key !== '未标注' && r.key !== 'none' && r.count > 0);
      if (!activeRows.length) {
        sec.append(el('p', 'empty-state', emptyHint));
        if (untagged && untagged.count > 0) sec.append(el('p', 'compare-footnote', '当前有 ' + untagged.count + ' 笔暂未标注此项。'));
        return sec;
      }
      const list = el('div', 'compare-list');
      let anyLowSample = false;
      for (const row of activeRows) {
        const line = el('div', 'compare-row');
        line.append(el('strong', 'compare-name', row.label));
        const metrics = el('div', 'compare-metrics');
        metrics.append(el('span', 'metric-pill', row.count + ' 笔'));
        if (row.goodRate !== null) metrics.append(el('span', 'metric-pill is-accent', '好交易 ' + fmt(row.goodRate * 100) + '% (' + row.goodCount + '/' + row.ratedCount + ')'));
        if (row.knownRCount > 0) {
          const rCls = row.totalR > 0 ? 'is-win' : row.totalR < 0 ? 'is-loss' : '';
          metrics.append(el('span', 'metric-pill ' + rCls, '净 ' + (row.totalR > 0 ? '+' : '') + fmt(row.totalR) + 'R'));
        }
        if (row.knownRCount < 10) {
          anyLowSample = true;
          metrics.append(el('span', 'metric-pill', '样本<10不排名'));
        }
        line.append(metrics);
        list.append(line);
      }
      sec.append(list);
      if (anyLowSample) sec.append(el('p', 'compare-footnote', '注：部分分组可计 R 样本不足 10 笔，不进行策略优劣排名。'));
      if (untagged && untagged.count > 0) sec.append(el('p', 'compare-footnote', '另有 ' + untagged.count + ' 笔暂未标注此项（未计入对比）。'));
      return sec;
    };

    box.append(buildCompareCard('分析框架表现对比（大小周期联动 vs 单一周期 vs 直接小周期）', stats.entryModelStats, '还没有标注入场框架的交易。在「写复盘 → ① 技术分析」点选框架后，这里会自动对比表现。'));
    const alignSec = buildCompareCard('顺势与折价 / 溢价区执行对比', stats.alignmentStats, '还没有记录“趋势背景”或“折价/溢价区”。勾选后可对比顺势折价区 vs 逆势追单的结果。');
    if (stats.alignmentUntaggedCount > 0 && !alignSec.querySelector('.compare-footnote')) {
      alignSec.append(el('p', 'compare-footnote', '另有 ' + stats.alignmentUntaggedCount + ' 笔暂未标注趋势背景或价格区间（未计入对比）。'));
    }
    box.append(alignSec);
    const compareGrid = el('div', 'summary-compare-grid');
    compareGrid.append(
      buildCompareCard('信号齐不齐对比（扫流动性 + 好信号 K + 后续 K 强）', stats.signalStats, '还没有勾选盘面反应信号。勾选后可对比“等齐信号”和“少信号硬进”的差距。'),
      buildCompareCard('下单方式对比（回调挂限价 vs 直接市价）', stats.executionStats, '还没有标注下单方式。选“回调挂限价单”或“直接市价进”后这里会自动对比。')
    );
    box.append(compareGrid);

    // Optional V3 research studies (collapsible)
    const researchWrap = el('details', 'summary-panel');
    researchWrap.append(el('summary', 'sub-drawer-summary', '进阶研究统计（自评与 AI 评级差异 / 管理偏差 / 反向 Sweep / 固定 SLTP 对照 / DOL 后风险）'));
    const researchBody = el('div', 'mt-sm');
    const diff = stats.evaluationDiffStats;
    const fva = stats.fixedVsActualStats;
    const defBal = stats.defenseBalanceStats;
    const postDol = stats.postDolRiskStats;
    const researchGrid = el('div', 'compare-list');
    researchGrid.append(
      (() => { const row = el('div', 'compare-row'); row.append(el('strong', 'compare-name', '1. 自评与 AI 评级分歧'), el('span', 'metric-pill', `${diff.selfVsAiDiffCount} / ${diff.selfVsAiTotal}`)); return row; })(),
      (() => { const row = el('div', 'compare-row'); row.append(el('strong', 'compare-name', '2. 待验证研究假设 & 重复管理偏差'), el('span', 'metric-pill', `研究假设 ${stats.researchHypotheses.length} 类 · 管理偏差 ${stats.managementBiasStats.length} 类`)); return row; })(),
      (() => { const row = el('div', 'compare-row'); row.append(el('strong', 'compare-name', '3. 过度防御 vs 防御不足'), el('span', 'metric-pill', `过度防御 ${defBal.overDefense.tradeCount} 笔（${defBal.overDefense.totalR === null ? 'R未知' : fmt(defBal.overDefense.totalR) + 'R'}） · 防御不足 ${defBal.underDefense.tradeCount} 笔（${defBal.underDefense.totalR === null ? 'R未知' : fmt(defBal.underDefense.totalR) + 'R'}）`)); return row; })(),
      (() => { const row = el('div', 'compare-row'); row.append(el('strong', 'compare-name', '4. 实际持仓窗口 vs 反事实固定 SL/TP 窗口（独立统计）'), el('span', 'metric-pill', `实际已知 ${fva.actualKnownCount} 笔 · 模拟已解 ${fva.fixedResolvedCount} 笔 · 同样本对照 ${fva.bothCompareCount} 笔（均毛R 实际 ${fva.actualAvgGrossR === null ? '未知' : fmt(fva.actualAvgGrossR) + 'R'} vs 固定 ${fva.fixedAvgGrossR === null ? '未知' : fmt(fva.fixedAvgGrossR) + 'R'}）`)); return row; })(),
      (() => { const row = el('div', 'compare-row'); row.append(el('strong', 'compare-name', '5. 近期 DOL 兑现后的反向风险表现'), el('span', 'metric-pill', `共 ${postDol.totalEvents} 条信号（仅观察 ${postDol.warningOnlyCount} · 减仓 ${postDol.exitCount} · 移损 ${postDol.adjustCount}）`)); return row; })()
    );
    researchBody.append(researchGrid);
    if (stats.reverseSignalStats.length) {
      researchBody.append(buildCompareCard('6. 反向 Sweep 质量 × 实际管理决策', stats.reverseSignalStats.map(x => ({ ...x, label: x.key })), '暂无反向风险信号样本。'));
    }
    researchWrap.append(researchBody);
    box.append(researchWrap);

    // "Next Action" checklist
    const actionSec = el('section', 'summary-panel');
    actionSec.append(el('h3', '', '「下次只改一件事」行动清单（开单前扫一眼）'));
    if (!stats.nextActions.length) {
      actionSec.append(el('p', 'empty-state', '暂无已记录的“下次只改一件事”。每笔写完复盘留一句具体改进动作，开单前看一眼最管用。'));
    } else {
      const list = el('div', 'next-action-list');
      for (const item of stats.nextActions.slice(0, 20)) {
        const card = el('div', 'next-action-item');
        const meta = el('div', 'next-action-meta');
        const dateStr = item.entryTime ? item.entryTime.slice(0, 10) : '日期未知';
        meta.append(el('span', '', dateStr + ' · ' + item.symbol + ' ' + (item.direction === 'Long' ? '做多' : item.direction === 'Short' ? '做空' : '')));
        if (item.quality) meta.append(el('span', 'quality-badge', QUALITY_DISPLAY[item.quality] || item.quality));
        const jump = el('button', 'trade-jump', '查看这笔'); jump.type = 'button'; jump.onclick = () => jumpToTrade(item.tradeId);
        meta.append(jump);
        card.append(meta, el('p', '', item.text));
        list.append(card);
      }
      actionSec.append(list);
    }
    box.append(actionSec);
  }

  function formatCandidatePrice(raw) {
    const num = M.n(raw);
    if (num === null) return String(raw || '');
    const tick = M.n(record.extensions?.contractMetadata?.tickSz);
    if (tick && tick > 0) {
      const decimals = Math.min(8, Math.max(0, Math.ceil(-Math.log10(tick))));
      return Number(num.toFixed(decimals)).toString();
    }
    return Number(num.toPrecision(6)).toString();
  }

  // The sync matches orders within five seconds of entry. A first-seen
  // trigger can already have been amended, so it remains a reference only.
  function entryReference(orders, key) {
    const matches = orders.filter(o => o.isAtEntry && M.n(o[key]) > 0);
    if (matches.length !== 1) return null;
    const order = matches[0];
    return { price: order[key], modified: !!order.modifiedBeforeFirstSeen, canceled: order.state === 'canceled' };
  }

  function renderOrderReference(id, ref, field, value, apply) {
    const row = byId(id);
    row.replaceChildren();
    row.hidden = !ref;
    if (!ref) return;
    const matches = M.n(value) === M.n(ref.price);
    const source = ref.modified ? 'OKX 首见价（曾改）' : 'OKX 开仓委托';
    row.append(el('span', '', source), el('strong', '', ref.price));
    if (ref.canceled) row.append(el('span', '', '已撤'));
    if (matches) row.append(el('span', '', '✓ 一致'));
    else {
      const btn = el('button', M.n(value) > 0 ? 'differs' : '', M.n(value) > 0 ? '改用此价' : '填入');
      btn.type = 'button';
      btn.setAttribute('aria-label', (field === 'initialSL' ? '止损' : '止盈') + '填入 OKX 参考价 ' + ref.price);
      btn.onclick = () => apply(field, ref.price);
      row.append(btn);
    }
  }

  function renderPlanCandidates(r) {
    const box = byId('plan-order-candidates');
    if (!box) return;
    box.replaceChildren();
    const v = r.values || {}, candidates = Array.isArray(r.provenance?.candidatePlanOrders) ? r.provenance.candidatePlanOrders : [];
    const stateLabel = { effective: '已触发', canceled: '已撤', live: '生效中' };
    const slItems = [], tpItems = [], seenSl = new Set(), seenTp = new Set();

    const pushItem = (list, seen, rawPx, meta) => {
      const px = String(rawPx || '').trim();
      if (!px || seen.has(px)) return;
      seen.add(px);
      list.push({ price: px, ...meta });
    };

    for (const c of candidates) {
      const fullTime = c.cTime || '';
      const shortTime = fullTime ? fullTime.slice(5, 16) : '';
      const stText = stateLabel[c.state] || c.state || '';
      const firstTag = c.modifiedBeforeFirstSeen ? '首见前已改' : c.isAtEntry ? '开仓' : '后挂';
      pushItem(slItems, seenSl, c.initialSl, { tag: firstTag, time: shortTime, fullTime, state: stText, rawState: c.state, modified: Boolean(c.modifiedBeforeFirstSeen), initial: !c.modifiedBeforeFirstSeen && c.isAtEntry });
      pushItem(tpItems, seenTp, c.initialTp, { tag: firstTag, time: shortTime, fullTime, state: stText, rawState: c.state, sz: c.sz, modified: Boolean(c.modifiedBeforeFirstSeen), initial: !c.modifiedBeforeFirstSeen && c.isAtEntry });
      for (const rev of (c.revisions || []).slice(1)) {
        const revFullTime = rev.uTimeMs ? M.bjTime(rev.uTimeMs).replace('T', ' ') : fullTime;
        const revTime = revFullTime ? revFullTime.slice(5, 16) : shortTime;
        pushItem(slItems, seenSl, rev.slTriggerPx, { tag: '改后', time: revTime, fullTime: revFullTime, state: stText, rawState: c.state, modified: true, initial: false });
        pushItem(tpItems, seenTp, rev.tpTriggerPx, { tag: '改后', time: revTime, fullTime: revFullTime, state: stText, rawState: c.state, sz: rev.sz || c.sz, modified: true, initial: false });
      }
      pushItem(slItems, seenSl, c.latestSl, { tag: '最终', time: shortTime, fullTime, state: stText, rawState: c.state, modified: true, initial: false });
      pushItem(tpItems, seenTp, c.latestTp, { tag: '最终', time: shortTime, fullTime, state: stText, rawState: c.state, sz: c.sz, modified: true, initial: false });
    }

    const applyField = (fieldName, val) => {
      const inp = form.querySelector(`[name="${fieldName}"]`);
      if (!inp) return;
      inp.value = val;
      inp.dispatchEvent(new Event('input', { bubbles: true }));
      pulseElement(inp.closest('label'));
    };

    renderOrderReference('sl-reference', entryReference(candidates, 'initialSl'), 'initialSL', v.initialSL, applyField);
    renderOrderReference('tp-reference', entryReference(candidates, 'initialTp'), 'initialTP', v.initialTP, applyField);

    const appendRow = (labelText, chipsBuilder) => {
      const row = el('div', 'candidate-row');
      row.append(el('span', 'candidate-label', labelText));
      const chips = el('div', 'candidate-chips');
      chipsBuilder(chips);
      if (chips.children.length) {
        row.append(chips);
        box.append(row);
      }
    };

    const makeCandidateBtn = (cls, priceText, metaText, tooltip, onClick) => {
      const btn = el('button', cls);
      btn.type = 'button';
      btn.title = tooltip || '';
      btn.append(el('strong', '', priceText));
      if (metaText) btn.append(el('small', '', metaText));
      btn.onclick = onClick;
      return btn;
    };

    if (slItems.length) {
      appendRow('SL 委托', chips => {
        for (const item of slItems) {
          const badge = item.tag;
          const metaText = [item.time, badge, item.rawState === 'canceled' ? '已撤' : ''].filter(Boolean).join(' · ');
          const tooltip = ['OKX 止损委托', badge, item.fullTime || item.time, item.state].filter(Boolean).join(' · ');
          const cls = 'candidate-pill' + (item.initial ? ' is-initial' : '') + (item.modified ? ' is-modified' : '') + (M.n(v.initialSL) === M.n(item.price) ? ' is-active' : '');
          chips.append(makeCandidateBtn(cls, item.price, metaText, tooltip, () => {
            applyField('initialSL', item.price);
            notice('已从 OKX 委托填入原始 SL：' + item.price, 'success');
          }));
        }
      });
    }

    if (tpItems.length) {
      appendRow('TP 委托', chips => {
        for (const item of tpItems) {
          const badge = item.tag;
          const metaText = [item.time, badge, item.rawState === 'canceled' ? '已撤' : ''].filter(Boolean).join(' · ');
          const tooltip = ['OKX 止盈委托', badge, item.sz ? '数量 ' + item.sz : '', item.fullTime || item.time, item.state].filter(Boolean).join(' · ');
          const cls = 'candidate-pill' + (item.initial ? ' is-initial' : '') + (item.modified ? ' is-modified' : '') + (M.n(v.initialTP) === M.n(item.price) ? ' is-active' : '');
          chips.append(makeCandidateBtn(cls, item.price, metaText, tooltip, () => {
            applyField('initialTP', item.price);
            notice('已从 OKX 委托填入原始 TP：' + item.price, 'success');
          }));
        }
        const nonCanceled = tpItems.filter(x => x.rawState !== 'canceled');
        const batchTiers = nonCanceled.length >= 2 ? nonCanceled : tpItems;
        if (batchTiers.length >= 2) {
          const importAll = el('button', 'candidate-import-all', '全导 ' + batchTiers.length + ' 档');
          importAll.type = 'button';
          importAll.title = '一键导入全部 ' + batchTiers.length + ' 档 TP 目标';
          importAll.onclick = () => {
            const next = read();
            const totalQty = M.n(v.quantity);
            const sortedTiers = [...batchTiers].sort((a, b) => {
              const pa = M.n(a.price) ?? 0, pb = M.n(b.price) ?? 0;
              return v.direction === 'Short' ? pb - pa : pa - pb;
            });
            const rawPcts = sortedTiers.map(item => totalQty > 0 && M.n(item.sz) > 0 ? Math.round(M.n(item.sz) / totalQty * 10000) / 100 : null);
            const usePcts = rawPcts.every(Boolean) && rawPcts.reduce((sum, x) => sum + x, 0) <= 100.0001;
            const farTp = sortedTiers[sortedTiers.length - 1].price;
            next.values.initialTP = farTp;
            next.values.tpEvidence = 'user';
            next.provenance.userEditedKeys = [...new Set([...(next.provenance.userEditedKeys || []), 'initialTP', 'tpEvidence'])];
            next.targets = sortedTiers.map((item, idx) => ({
              id: M.id(),
              price: item.price,
              percent: usePcts ? String(rawPcts[idx]) : '',
              evidence: 'user',
              note: ['OKX 策略单', item.sz ? '数量 ' + item.sz : '', item.tag].filter(Boolean).join(' · ')
            }));
            restore(next); save();
            notice('已导入全部 ' + sortedTiers.length + ' 档 TP 目标。', 'success');
          };
          chips.append(importAll);
        }
      });
    } else {
      const exits = [];
      const seenEx = new Set();
      for (const ev of r.events || []) {
        if (ev.kind === 'exit' && M.n(ev.price) > 0 && !seenEx.has(String(ev.price))) {
          seenEx.add(String(ev.price));
          exits.push(ev);
        }
      }
      if (exits.length) {
        appendRow('实盘出场', chips => {
          for (const ev of exits) {
            const px = String(ev.price);
            const metaText = (ev.time ? String(ev.time).replace('T', ' ').slice(5, 16) : '') || '平仓';
            const tooltip = '实盘平仓 · 量 ' + qty(ev.quantity) + (ev.time ? ' · ' + ev.time : '');
            const cls = 'candidate-pill' + (M.n(v.initialTP) === M.n(px) ? ' is-active' : '');
            chips.append(makeCandidateBtn(cls, px, metaText, tooltip, () => {
              applyField('initialTP', px);
              notice('已参考实盘出场填入 TP：' + px, 'success');
            }));
          }
        });
      }
    }

    const entryPx = M.n(v.entry), slPx = M.n(v.initialSL);
    const sgn = v.direction === 'Long' ? 1 : v.direction === 'Short' ? -1 : 0;
    const dist = entryPx > 0 && slPx > 0 && sgn ? sgn * (entryPx - slPx) : 0;
    if (dist > 0) {
      appendRow('TP 试算', chips => {
        for (const mult of [1.5, 2, 3]) {
          const targetPx = formatCandidatePrice(entryPx + sgn * mult * dist);
          const btn = el('button', 'candidate-pill' + (M.n(v.initialTP) === M.n(targetPx) ? ' is-active' : ''));
          btn.type = 'button';
          btn.title = '按原始 SL 距离试算 ' + mult + 'R 目标价';
          btn.append(el('small', '', mult + 'R'), el('strong', '', targetPx));
          btn.onclick = () => { applyField('initialTP', targetPx); notice(`已按 ${mult}R 试算填入 TP：` + targetPx, 'success'); };
          chips.append(btn);
        }
      });
    }

    byId('price-options').hidden = box.children.length === 0;
  }

  function update() {
    const r = read(), v = r.values, s = M.summary(r), risk = s.risk;
    syncTagPickers(v);
    syncZonePills(v);
    syncTimeframeControls(v);
    syncOptionalDrawers(v);
    syncFrameworkVisibility(r);
    renderPlanCandidates(r);
    const formula = entryFormulaText(r), formulaEl = byId('entry-formula-preview');
    if (formulaEl) { formulaEl.textContent = formula ? '本笔逻辑：' + formula : ''; formulaEl.hidden = !formula; }
    byId('custom-symbol-field').hidden = v.symbol !== 'other';
    byId('risk-legs-panel').hidden = v.entryComposition !== 'multiple';
    byId('add-leg').hidden = true;
    const auto = s.research.automatic || {}, target = risk.targets[0];
    if (byId('plan-actual-entry')) byId('plan-actual-entry').textContent = M.noFill(v) || !(M.n(v.entry) > 0) ? '待确认' : price(v.entry);
    byId('planned-r').textContent = target?.planned === null || !target ? '待确认' : fmt(target.planned) + 'R';
    byId('target-r').textContent = target?.actual === null || !target ? '待确认' : fmt(target.actual) + 'R';
    byId('computed-risk').textContent = risk.initialRisk === null ? '待确认' : price(risk.initialRisk) + ' USDT';
    byId('target-r-note').textContent = '计划 RR 只用计划 Entry；实际目标 RR 只用实际 Entry。计算需确认原始 SL / TP；多档目标分别保存。';
    byId('stop-metrics').textContent = '止损距离 ' + price(risk.distance) + '；占实际 Entry ' + fmt(risk.percent) + '%；ATR 倍数 ' + fmt(auto.slAtrMultiple) + '。' + (risk.legs.length ? '逐腿风险：' + risk.legs.map(fmt).join(' / ') + ' USDT（不反推初始 1R）' : '');
    renderIssues(s.warnings); updateBasicLocks(r); renderSummary(r, s); renderAiReviewSection(r); renderArchiveSection(r);
    const hasOpening = !M.noFill(v) && Boolean(v.entryTime);
    const addCount = r.events.filter(e => e.kind === 'add').length;
    const exitCount = r.events.filter(e => e.kind === 'exit').length;
    const otherCount = r.events.length - addCount - exitCount;
    const summaryParts = ['开仓', addCount ? addCount + ' 次加仓' : '', exitCount ? exitCount + ' 次平仓' : '', otherCount ? otherCount + ' 条备注' : ''].filter(Boolean).join(' + ');
    byId('management-toggle').textContent = hasOpening && r.events.length
      ? '③ 持仓管理 · 共 ' + (r.events.length + 1) + ' 笔操作（' + summaryParts + '）'
      : hasOpening
        ? '③ 持仓管理 · 1 笔开仓（无中途加减仓）'
        : r.events.length
          ? '③ 持仓管理 · ' + r.events.length + ' 条记录'
          : '③ 持仓管理（无中途操作可跳过）';
    byId('section-4').classList.toggle('has-events', r.events.length > 0 || hasOpening);
    const openingEl = byId('opening-event');
    if (openingEl) {
      openingEl.replaceChildren();
      openingEl.hidden = !hasOpening;
      if (hasOpening) {
        const dirTag = v.direction === 'Long' ? '（做多）' : v.direction === 'Short' ? '（做空）' : '';
        const head = el('div', 'repeat-head');
        head.append(el('strong', '', '操作 1 · 开仓' + dirTag), el('span', 'opening-badge', '初始入场'));
        const entryFills = (r.provenance?.fills || []).filter(f => f.role === 'entry');
        const fillNote = entryFills.length > 1 ? ' · 同单 ' + entryFills.length + ' 笔成交合并（' + entryFills.map(f => qty(f.allocated_size || f.fillSz)).join(' + ') + '）' : '';
        const facts = el('p', 'execution-facts', v.entryTime.replace('T', ' ') + ' · 开仓 ' + qty(v.quantity) + ' @ ' + price(v.entry) + fillNote);
        openingEl.append(head, facts);
      }
    }
    byId('events-summary').textContent = s.events.length ? '按实际执行时间与数量推算；最后剩余 ' + qty(s.events.at(-1).remaining) + '。未知执行不推算仓位。' : '没有事件也可以生成卡片；不要把风险警告时间代替实际执行时间。';
    for (const [i, e] of r.events.entries()) {
      const row = byId('events').children[i], st = s.events[i]; if (!row) continue;
      const isFinalExit = e.kind === 'exit' && st.valid && st.remaining === 0;
      const kindLabel = e.kind === 'warning' ? '风险备注' : e.kind === 'add' ? '加仓' : e.kind === 'adjust' ? '调整止损' : '减仓 / 退出';
      const headStrong = row.querySelector('.repeat-head strong');
      if (headStrong) {
        const opNo = i + (hasOpening ? 2 : 1);
        headStrong.textContent = isFinalExit ? '操作 ' + opNo + ' · 最终清仓' : '操作 ' + opNo + ' · ' + kindLabel;
      }
      row.classList.toggle('event-final', isFinalExit);
      const badgeEl = row.querySelector('.op-badge');
      if (badgeEl) {
        if (e.kind === 'add') { badgeEl.className = 'op-badge is-add'; badgeEl.textContent = '加仓 +' + qty(e.quantity); }
        else if (isFinalExit) { badgeEl.className = 'op-badge is-final'; badgeEl.textContent = '最终清仓'; }
        else if (e.kind === 'exit') { badgeEl.className = 'op-badge is-exit'; badgeEl.textContent = '减仓 -' + qty(e.quantity); }
        else { badgeEl.className = 'op-badge is-other'; badgeEl.textContent = kindLabel; }
      }
      const addNoteTokens = splitTokens(e.note, /[；;、+\n]+/);
      row.querySelectorAll('.add-note-pill').forEach(btn => {
        btn.setAttribute('aria-pressed', String(addNoteTokens.includes(btn.dataset.addNote)));
      });
      row.querySelectorAll('.reason-pill').forEach(btn => {
        btn.setAttribute('aria-pressed', String(e.reason === btn.dataset.reasonValue));
      });
      const moreSel = row.querySelector('.reason-more-select');
      if (moreSel) {
        const useMore = Boolean(e.reason) && !CORE_EVENT_REASON_KEYS.has(e.reason);
        if (useMore && ![...moreSel.options].some(o => o.value === e.reason)) moreSel.append(new Option(e.reason, e.reason));
        moreSel.value = useMore ? e.reason : '';
        moreSel.classList.toggle('is-active', useMore);
      }
      row.querySelector('[data-event-output]').textContent = e.kind === 'add'
        ? (st.valid ? '本次加仓 +' + qty(e.quantity) + ' · 加仓后总持仓 ' + qty(st.remaining) : '等待可靠执行时间、数量与仓位记录。')
        : (st.valid ? '占初始 ' + fmt(st.initialPercent) + '% · 占当时剩余 ' + fmt(st.remainingPercent) + '% · 推算剩余 ' + qty(st.remaining) : e.kind === 'warning' ? '仅风险警告：不计作成交或退出。' : '比例等待可靠执行时间、数量与仓位记录。');
      const factsEl = row.querySelector('.execution-facts');
      if (factsEl) {
        factsEl.querySelector('.trigger-badge')?.remove();
        if (e.kind === 'exit' && Number.isFinite(e.executionTimeMs)) {
          const matchedAlgo = (r.provenance?.candidatePlanOrders || []).find(c => Number.isFinite(c.triggerTimeMs) && Math.abs(c.triggerTimeMs - e.executionTimeMs) <= 2000);
          if (matchedAlgo) {
            const tpPx = M.n(matchedAlgo.latestTp || matchedAlgo.initialTp), slPx = M.n(matchedAlgo.latestSl || matchedAlgo.initialSl), exPx = M.n(e.price);
            const trigText = tpPx !== null && (slPx === null || exPx !== null && Math.abs(exPx - tpPx) <= Math.abs(exPx - slPx))
              ? 'OKX 止盈单触发'
              : slPx !== null
                ? 'OKX 止损单触发'
                : 'OKX 策略单触发';
            factsEl.append(el('span', 'trigger-badge', trigText));
          }
        }
      }
      row.querySelector('[data-strength-panel]').hidden = e.reason !== '反向力度防御';
      row.querySelector('.event-chart-container').hidden = !['反向力度防御', '反向信号后延迟退出', '结构破位防御', '移动止损'].includes(e.reason) && e.kind !== 'warning';
      row.querySelectorAll('[data-row-field="preplannedPercent"],[data-row-field="intentionalRemainder"]').forEach(c => c.closest('label').hidden = e.kind !== 'exit' || st.remaining === 0 && !e[c.dataset.rowField]);
      row.querySelectorAll('[data-row-field="newSL"]').forEach(c => c.closest('label').hidden = e.reason !== '移动止损' && e.kind !== 'adjust');
      const strength = M.strength(e);
      row.querySelector('[data-strength-output]').textContent = '同向 ' + fmt(strength.forwardPercent) + '% · 反向 ' + fmt(strength.reversePercent) + '% · 反向 / 同向 ' + fmt(strength.ratio) + '；' + (strength.state === 'interval-estimate' ? '百分比原始估算，分母 ' + (e.estimateDenominator || '未知') : strength.state === 'calculated' ? '由 OHLC / 波段端点与明确分母计算' : '等待参考 K 线或原始估算') + '。反向实体占比 ' + fmt(strength.reverse.bodyPercent) + '%；收盘位置 ' + fmt(strength.reverse.closePosition) + '%（Low=0%，High=100%）。';
    }
    renderResearch(r); updateObjectiveOutputs(r);
    const missing = []; if (!M.noFill(v) && !v.initialSL) missing.push('原始 SL'); if (!M.noFill(v) && !v.initialTP && !r.targets.some(t => t.price)) missing.push('原始 TP');
    byId('missing-plan').textContent = missing.length ? '待补 ' + missing.join('、') : '';
    const effects = s.research.management || [];
    r.events.forEach((e, i) => {
      const output = byId('events').children[i]?.querySelector('[data-strength-output]'), effect = effects.find(x => x.id === e.id);
      if (output && effect) { const ref = effect.reference; output.textContent = ref ? '同口径振幅 ' + fmt(ref.same.rangePercent) + '% / ' + fmt(ref.opposite.rangePercent) + '%；相对振幅 ' + fmt(ref.relativeRange) + '；实体幅度比 ' + fmt(ref.directionalOffset) + '；参考实体已回撤 ' + fmt(ref.referenceBodyRetracedFraction * 100) + '%' + '。实体、收盘位置和ATR倍数均已自动计算。' : effect.researchWarnings.length ? effect.researchWarnings.join(' ') : '在图上选两根参考K线，自动读取 OHLC 和力度；不会生成强制退出规则。'; }
      const row = byId('events').children[i]; if (row && effect) { let detail = row.querySelector('.effect-output'); if (!detail) { detail = el('p', 'effect-output hint research-only'); row.append(detail); } detail.textContent = '信号 R ' + fmt(effect.signalR) + '；执行价格 R ' + fmt(effect.executionR) + '；信号至执行 ' + (effect.delayMs === null ? '未知' : fmt(effect.delayMs / 60000) + ' 分钟') + '；等待期间 R 变化 ' + fmt(effect.rChange) + '；执行前 / 后账户 R ' + fmt(effect.accountBeforeR) + ' / ' + fmt(effect.accountAfterR) + '（扣成交费未含资金费）'; }
    });
    if (mode === 'card') renderCard(r);
  }

  function renderCard(r) {
    const v = r.values, s = M.summary(r), card = byId('review-card'); card.replaceChildren();
    const head = el('header', 'card-head'), title = el('div'); title.append(el('div', 'card-overline', 'TRADING REVIEW / 单笔复盘'), el('h2', '', (v.symbol === 'other' ? M.str(v.customSymbol) : M.str(v.symbol)) + ' · ' + (v.direction === 'Long' ? '做多' : v.direction === 'Short' ? '做空' : M.str(v.direction))));
    const side = el('div', 'card-side'); side.append(el('strong', '', M.str(v.exchange)), el('span', 'card-status', displayValue('status', v.status)));
    if (v.entryTime) side.append(el('div', '', '开仓 ' + v.entryTime.replace('T', ' ')));
    if (v.exitTime) side.append(el('div', '', '清仓 ' + v.exitTime.replace('T', ' ')));
    side.append(el('div', '', r.tradeId)); head.append(title, side); card.append(head);
    const prices = el('div', 'card-price-grid'); for (const [label, value] of [['实际入场', M.noFill(v) ? null : v.entry], ['原始止损 SL', v.initialSL], ['原始目标 TP', v.initialTP], ['实际出场', M.noFill(v) ? null : v.exit]]) { const div = el('div', 'price-item'); div.append(el('span', '', label), el('b', value === null || value === '' ? 'unrecorded' : '', price(value))); prices.append(div); } card.append(prices);
    const meta = el('div', 'card-meta'); meta.append(el('span', '', 'SL 来源：' + displayValue('slEvidence', v.slEvidence)), el('span', '', '首单数量：' + M.str(M.noFill(v) ? null : v.quantity)), el('span', '', '原始 1R 风险：' + (s.risk.initialRisk === null ? '未确认' : price(s.risk.initialRisk) + ' USDT'))); card.append(meta);
    if (!fullCard) { renderCompactCard(r, card, s); return; }
    const grid = el('div', 'card-plan-grid');
    appendFacts(grid, '入场计划与依据', [['交易类型', displayValue('tradeCategory', v.tradeCategory)], ['怎么进场的', entryModelSummaryText(r)], ['进场方式组合', M.entryChoiceText('entryMethods', M.entrySelections(r, 'entryMethods'))], ['入场条件', M.entryChoiceText('entryConditions', M.entrySelections(r, 'entryConditions'))], ['参考位置', displayValue('entryLocation', v.entryLocation)], ['具体规则与顺序', v.entryRuleNotes], ['方向 / POI / 执行周期', [v.biasTF?.join('+'), v.poiTF?.join('+'), v.executionTF?.join('+')].filter(Boolean).join(' / ')], ['实际下单', M.noFill(v) ? '未成交' : displayValue('orderType', v.orderType)], ['入场理由', v.thesis]]);
    const optionalNames = ['plannedEntry', 'tpEvidence', 'slType', 'movedSL', 'stopFillPrice', 'atr', 'atrTF', 'atrPeriod', 'riskEvidenceNote', 'poiFormedTime', 'poiTouches', 'poiLow', 'poiHigh', 'poiRetestTime', 'sameDisplacement', 'oppositeDisplacement', 'displacementTF', 'breakLevel', 'closeConfirmation', 'logicNotes', 'positionRemainder'];
    appendFacts(grid, '补充与结构字段', optionalNames.filter(k => v[k] !== '' && v[k] !== null && v[k] !== undefined).map(k => [M.labelMap[k] || k, displayValue(k, v[k])]));
    card.append(grid);
    if (r.targets.length) appendFacts(card, '原始目标', r.targets.map((t, i) => ['TP' + (i + 1), price(t.price) + (t.percent ? ' · ' + fmt(t.percent) + '%' : '') + ' · ' + displayValue('tpEvidence', t.evidence)]));
    if (r.riskLegs.length) appendFacts(card, '逐腿建仓', r.riskLegs.map((l, i) => ['建仓 ' + (i + 1), time(l.time) + ' · Entry ' + price(l.entry) + ' · SL ' + price(l.sl) + ' · 数量 ' + qty(l.quantity)]));
    if (r.events.length && !M.noFill(v)) {
      const section = el('section', 'card-events'); section.append(el('h3', '', '持仓管理事件'));
      r.events.forEach((e, i) => {
        const st = s.events[i], p = el('p', 'card-optional'), kind = options(M.EVENT[0].options).find(([val]) => val === e.kind)?.[1] || '未分类事件';
        let line = (i + 1) + '. ' + kind + (e.reason ? ' · ' + e.reason : '') + '；风险信号 ' + time(e.signalTime) + ' → 实际执行 ' + time(e.executionTime);
        if (e.price || e.quantity) line += '；价格 ' + price(e.price) + ' / 数量 ' + qty(e.quantity);
        if (st.valid) line += '；占初始 ' + fmt(st.initialPercent) + '%，占当时剩余 ' + fmt(st.remainingPercent) + '%，余 ' + qty(st.remaining);
        if (e.note) line += '；' + e.note; p.textContent = line; section.append(p);
      }); card.append(section);
    }
    const actual = s.research.actual || {}, account = s.research.account || {}, result = el('div', 'card-result-grid');
    const automaticR = s.cost.net ?? s.cost.beforeFunding;
    const results = [[M.n(v.actualR) !== null ? '已记录实际 R' : '自动实际 R', M.noFill(v) ? '不适用' : M.n(v.actualR) !== null ? fmt(v.actualR) + 'R' : automaticR === null ? '未确认' : fmt(automaticR) + 'R'], ['成本口径', s.cost.basis === '成本未核实' ? s.cost.basis : displayValue('rBasis', s.cost.basis)], ['最高浮盈 / 浮亏', metric(actual.mfe) + ' / ' + metric(actual.mae)], ['这笔单算什么', displayValue('quality', v.quality)]];
    for (const [label, value] of results) { const item = el('div', 'result-item'); item.append(el('span', '', label), el('b', '', value)); result.append(item); } card.append(result);
    if (account.peak?.state && account.peak.state !== 'unknown') appendFacts(card, '仓位收益研究', [['峰值 / 同口径回吐', metric(account.peak) + ' / ' + metric(account.giveback) + ' · ' + M.str(account.costBasis)]]);
    appendFacts(card, '已记录补充', [['是否按计划', displayValue('adherence', v.adherence)], ['该不该做', v.shouldTake], ['管理补充', v.managementNotes]]);
    const study = byId('research-detail').cloneNode(true); study.removeAttribute('id'); study.querySelectorAll('pre').forEach(p => p.closest('details').remove()); card.append(study);
    const review = el('div', 'review-lines');
    const ev = M.effectiveEvaluation(r);
    for (const [label, value, cls] of [
      ['AI 评级', r.extensions?.aiReview?.quality ? displayValue('quality', r.extensions.aiReview.quality) : '', ''],
      ['我的原始自评', v.quality ? (displayValue('quality', v.quality) + (v.adherence ? ' · ' + displayValue('adherence', v.adherence) : '')) : '', ''],
      ['做得好的地方', ev.didWell || v.didWell, ''],
      ['踩的坑', [plainMistakeText(ev.mistake || v.mistake), ev.cause || v.cause].filter(Boolean).join(' · '), ''],
      ['心态干扰', (ev.psychology?.length ? ev.psychology : v.psychology)?.join(' + '), ''],
      ['管理研究标签', (ev.managementIssues?.length ? ev.managementIssues : v.managementIssues)?.join(' + '), ''],
      ['评级依据', ev.qualityBasis || v.qualityBasis, ''],
      ['下次只改一件事', ev.nextAction || v.nextAction, 'next']
    ]) {
      if (!value && cls !== 'next') continue; const line = el('div', 'review-line ' + cls); line.append(el('b', '', label), el('p', '', value || '未记录')); review.append(line);
    }
    card.append(review);
    const g = r.extensions?.gdocArchive;
    if (g && g.status) {
      appendFacts(card, 'Google Docs 归档状态', [['归档状态', M.ARCHIVE_STATUS_DISPLAY[g.status] || g.status], ['归档日期', g.archivedDate || '未记录'], ['图片核验', `${M.n(g.embeddedImages) ?? 0} / ${M.n(g.expectedImages) ?? (r.extensions?.screenshots?.length || 0)} 张` + (g.verified ? ' · 已核验' : ' · 未核验')]]);
    }
    const alerts = s.warnings.filter(w => issueLevel(w) === 'warning'); if (alerts.length) { const list = el('ul', 'card-alert'); alerts.forEach(w => list.append(el('li', '', w))); card.append(list); }
    const foot = el('footer', 'card-foot'); foot.append(el('span', '', '北京时间 UTC+8 · 未知保留未知'), el('span', '', '整理于 ' + generatedAt)); card.append(foot);
  }

  function renderCompactCard(r, card, s) {
    const v = r.values, a = s.research.actual || {}, c = s.research.account || {}, actual = c.netR ?? c.afterFeesR ?? s.cost.net ?? s.cost.beforeFunding;
    const ev = M.effectiveEvaluation(r), g = r.extensions?.gdocArchive;
    const locs = Array.isArray(v.entryLocation) && v.entryLocation.length ? v.entryLocation.map(x => PLAIN_LOCATION_DISPLAY[x] || x).join(' + ') : '';
    const zones = Array.isArray(v.poi) ? v.poi.filter(x => ZONE_DISPLAY[x]).map(x => ZONE_DISPLAY[x]).join(' + ') : '';
    const sigs = M.entrySelections(r, 'entryConditions').map(x => PLAIN_SIGNAL_DISPLAY[x] || M.entryChoiceText('entryConditions', x)).join(' + ');
    const methods = M.entrySelections(r, 'entryMethods').map(x => PLAIN_EXECUTION_DISPLAY[x] || M.entryChoiceText('entryMethods', x)).join(' + ');
    const bias = (v.biasTF || []).join('/'), exec = (v.executionTF || []).join('/');
    const tfText = bias && exec ? bias + ' → ' + exec : (exec || bias);
    const models = M.entrySelections(r, 'reviewModels');
    const isSingleTf = models.includes('Single TF') && !models.includes('HTF POI');
    const fwText = entryModelSummaryText(r);
    const htfSummary = [BIAS_DISPLAY[v.htfBias] || '', zones, locs].filter(Boolean).join(' · ');
    appendFacts(card, isSingleTf ? '① 技术分析（单一周期）' : '① 技术分析（大周期 → 小周期）', [
      ['分析方式', fwText ? (tfText ? fwText + '（' + tfText + '）' : fwText) : tfText],
      [isSingleTf ? '趋势与关键位' : '大周期判断', htfSummary],
      ['原始目标 DOL', v.originalDOL],
      [isSingleTf ? '盘面情况' : '大周期描述', v.originalPlan],
      [isSingleTf ? '盘面反应' : '小周期反应', sigs],
      [isSingleTf ? '补充说明' : '小周期描述', v.logicNotes]
    ]);
    appendFacts(card, '② 入场与执行', [
      ['下单方式', methods],
      ['SL / TP 依据', [v.invalidation ? 'SL:' + v.invalidation : '', v.tpBasis ? 'TP:' + v.tpBasis : ''].filter(Boolean).join(' ｜ ')],
      ['入场补充', v.thesis]
    ]);
    const timelineRows = [];
    if (!M.noFill(v) && v.entryTime) timelineRows.push([v.entryTime.slice(5, 16).replace('T', ' '), '开仓 · ' + qty(v.quantity) + ' @ ' + price(v.entry)]);
    for (const e of r.events) timelineRows.push([e.executionTime ? e.executionTime.slice(5, 16).replace('T', ' ') : '风险信号', [e.kind === 'add' ? '加仓' : e.kind === 'warning' ? '风险观察' : e.kind === 'adjust' ? '调整止损' : '减仓 / 退出', e.quantity ? fmt(e.quantity) + ' @ ' + fmt(e.price) : '', e.signalStage || e.reason, e.actualAction, e.note].filter(Boolean).join(' · ')]);
    if (timelineRows.length) appendFacts(card, '真实管理时间轴', timelineRows);
    const results = el('div', 'card-result-grid');
    for (const [label, value] of [[(c.netR ?? s.cost.net) !== null && (c.netR ?? s.cost.net) !== undefined ? '已核实净 R' : '扣成交费未含资金费 R', actual === null ? '未知' : (actual > 0 ? '+' : '') + fmt(actual) + 'R'], ['最高浮盈 / 浮亏', metric(a.mfe) + ' / ' + metric(a.mae)], ['收益峰值 / 回吐', metric(c.peak) + ' / ' + metric(c.giveback)], [ev.tier === 'final' ? '历史评级' : '自评评级', ev.quality ? displayValue('quality', ev.quality) : '未判定']]) {
      const item = el('div', 'result-item'); item.append(el('span', '', label), el('b', '', value)); results.append(item);
    }
    card.append(results);
    const review = el('div', 'review-lines');
    for (const [label, value, cls] of [
      ['是否按计划', ev.adherence ? displayValue('adherence', ev.adherence) : '', ''],
      ['做得好的地方', ev.didWell, ''],
      ['踩的坑', [plainMistakeText(ev.mistake), ev.cause].filter(Boolean).join(' · '), ''],
      ['心态干扰', ev.psychology?.join(' + '), ''],
      ['下次只改一件事', ev.nextAction, 'next']
    ]) {
      if (!value && cls !== 'next') continue;
      const line = el('div', 'review-line ' + cls); line.append(el('b', '', label), el('p', '', value || '未记录')); review.append(line);
    }
    card.append(review);
    const ai = r.extensions?.aiReview;
    if (ai && typeof ai === 'object' && Object.keys(ai).length) {
      appendFacts(card, 'B. AI 独立评测', [
        ['AI 评级', ai.quality ? displayValue('quality', ai.quality) : ''],
        ['是否按计划', ai.adherence ? displayValue('adherence', ai.adherence) : ''],
        ['AI 简评', ai.summary],
        ['AI 指出的踩坑', [plainMistakeText(ai.mistake), ai.cause].filter(Boolean).join(' · ')],
        ['AI 建议改进', ai.nextAction]
      ]);
    }
    if (g?.status) {
      appendFacts(card, '归档状态', [['状态', M.ARCHIVE_STATUS_DISPLAY[g.status] || g.status], ['原图核验', `${M.n(g.embeddedImages) ?? 0} / ${M.n(g.expectedImages) ?? (r.extensions?.screenshots?.length || 0)}`]]);
    }
    const foot = el('footer', 'card-foot'); foot.append(el('span', '', '北京时间 UTC+8 · 未知保留未知'), el('span', '', '整理于 ' + generatedAt)); card.append(foot);
  }

  function setMode(next) {
    if (next === 'card') { record = read(); generatedAt = stamp(); renderCard(record); save(); }
    mode = next;
    applyViewState();
    window.scrollTo({ top: 0, behavior: 'instant' });
  }
  function download(name, data) { const blob = new Blob([JSON.stringify(data, null, 2) + '\n'], { type: 'application/json' }), url = URL.createObjectURL(blob), a = el('a'); a.href = url; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000); }
  function refreshHistory() {
    const select = byId('draft-history'); select.replaceChildren(new Option('选择历史草稿', ''));
    try {
      const raw = localStorage.getItem(HISTORY) || '[]', original = JSON.parse(raw), history = compactHistory(original);
      if (history.length !== original.length) { if (!localStorage.getItem(HISTORY + '-before-limit')) localStorage.setItem(HISTORY + '-before-limit', raw); localStorage.setItem(HISTORY, JSON.stringify(history)); }
      history.map((item, i) => ({ item, i })).reverse().forEach(({ item, i }) => select.append(new Option(M.str(item.record?.values?.symbol) + ' · ' + (M.localTime(item.archivedAt).replace('T', ' ') || '时间未知'), String(i))));
    } catch (e) { notice('历史草稿读取失败；不会覆盖原存储，请导出备份。'); }
  }
  function addCatalog(records, prefix) {
    if (!Array.isArray(records)) throw Error('导入库 records 必须是数组。');
    const normalized = M.sortRecords(records.map(raw => M.normalize(raw)));
    let firstIndex = null;
    normalized.forEach(r => {
      let idx = catalogIndex.get(r.tradeId);
      if (idx === undefined) { idx = catalog.length; catalogIndex.set(r.tradeId, idx); catalog.push(r); }
      else catalog[idx] = E.mergeRecord(catalog[idx], r);
      if (firstIndex === null) firstIndex = idx;
    });
    renderCatalog(); return firstIndex;
  }
  function catalogStatus(label, message = '', retry = false) {
    catalogLabel = label;
    byId('catalog-feedback').hidden = !message;
    byId('catalog-message').textContent = message;
    byId('retry-catalog').hidden = !retry;
    updateTradeNav();
    if (drawerOpen) renderTradeDrawer();
    if (!catalog.length && viewScope === 'summary') renderSummaryDashboard();
  }

  async function readLibrary(response) {
    if (!response.ok) throw Error('服务器返回 HTTP ' + response.status);
    const lib = await response.json();
    if (lib?.schema !== 'trade-review-import-library' || lib.version !== 2 || !Array.isArray(lib.records)
        || lib.records.some(r => !r?.tradeId || !r.values) || new Set(lib.records.map(r => r.tradeId)).size !== lib.records.length) {
      throw Error('交易数据格式异常');
    }
    return lib;
  }

  async function requestLibrary(retry) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), retry ? 15000 : 10000);
    try {
      // Keep a stable URL for conditional requests. Only bypass the CDN cache on retry.
      const url = retry ? catalogUrl + '?retry=' + Date.now() : catalogUrl;
      const response = await fetch(url, { cache: 'no-cache', signal: controller.signal });
      return await readLibrary(response);
    } catch (error) {
      if (controller.signal.aborted) throw Error('交易列表下载超时');
      if (error instanceof SyntaxError) throw Error('交易数据不完整或格式异常');
      if (error instanceof TypeError) throw Error('交易列表下载中断，请检查网络');
      throw error;
    } finally { clearTimeout(timeout); }
  }

  function applyLibrary(lib) {
    addCatalog(lib.records, '最新交易');
    try { const saved = JSON.parse(localStorage.getItem(REVIEWS) || '{}'); for (const [tid, patch] of Object.entries(saved)) { const idx = catalogIndex.get(tid); if (idx !== undefined) catalog[idx] = E.mergeRecord(patch, catalog[idx]); } } catch (error) { notice('历史复盘索引未载入，当前草稿仍保留。'); }
    renderCatalog(); byId('import-status').textContent = catalog.length + ' 笔交易 · 最新在前 · 成交档案截至 ' + M.bjTime(lib.archiveLastFillUtc).replace('T', ' ') + ' · 行情截点 ' + M.bjTime(lib.asofUtc).replace('T', ' ');
    const idx = catalogIndex.get(record.tradeId); if (idx !== undefined) { restore(E.mergeRecord(read(), catalog[idx])); byId('history-select').value = String(idx); }
  }

  async function syncCatalog() {
    catalogStatus('正在读取交易…', catalog.length ? '正在更新交易列表…' : '');
    const slow = setTimeout(() => catalogStatus('正在读取交易…', '交易列表下载较慢，仍在尝试连接…'), 3500);
    try {
      let lib;
      try { lib = await requestLibrary(false); }
      catch {
        clearTimeout(slow);
        catalogStatus('正在重试…', '首次读取失败，正在自动重试一次…');
        lib = await requestLibrary(true);
      }
      clearTimeout(slow);
      if (!lib.records.length) {
        catalogStatus('暂无交易', catalog.length ? '本次返回空列表，保留当前记录。' : '交易库当前没有记录。', true);
        return false;
      }
      applyLibrary(lib);
      catalogStatus('暂无交易');
      await pullUserReviews({ silent: true });
      // Keep only the public source snapshot, never browser edits or screenshot drafts.
      if (window.isSecureContext && 'caches' in window) {
        const snapshot = new Response(JSON.stringify(lib), { headers: { 'Content-Type': 'application/json' } });
        caches.open(catalogCache).then(cache => cache.put(catalogUrl, snapshot)).catch(() => {});
      }
      return true;
    } catch (error) {
      clearTimeout(slow);
      let fallback = catalog.length ? '已保留当前列表。' : '';
      if (!catalog.length && window.isSecureContext && 'caches' in window) {
        try {
          const cache = await caches.open(catalogCache);
          const response = await cache.match(catalogUrl);
          if (response) {
            const saved = await readLibrary(response);
            applyLibrary(saved);
            fallback = '正在使用上次缓存，行情截至北京时间 ' + M.bjTime(saved.asofUtc).replace('T', ' ') + '。';
          }
        } catch { /* Storage can be unavailable in private browsing. */ }
      }
      catalogStatus('交易列表读取失败', error.message + '。' + fallback, true);
      return false;
    } finally { clearTimeout(slow); }
  }

  function loadCatalog() {
    if (!catalogRequest) catalogRequest = syncCatalog().finally(() => { catalogRequest = null; });
    return catalogRequest;
  }
  byId('retry-catalog').onclick = () => loadCatalog();

  form.addEventListener('input', event => {
    const field = event.target;
    if (!field.name && !field.dataset.rowField) return;
    if (field.name === 'psychology' && field.checked) {
      const checked = flatControls().filter(c => c.name === 'psychology' && c.checked).map(c => c.value);
      if (checked.includes('无明显心理干扰') && checked.length > 1) {
        notice('“无明显心理干扰”与其他心理标签冲突，已保留所有勾选项，请人工核对取舍。', 'info');
      }
    }
    if (['required', 'structure'].includes(field.name) && field.checked) {
      const same = flatControls().filter(c => c.name === field.name);
      if (field.value === 'None') same.forEach(c => c.checked = c.value === 'None');
      else same.filter(c => c.value === 'None').forEach(c => c.checked = false);
    }
    if (field.name === 'reviewModels' && field.checked && byId('strategy-fields')?.contains(field)) {
      byId('strategy-fields').querySelectorAll('input[name="reviewModels"]').forEach(c => {
        if (c !== field) c.checked = false;
      });
    }
    const next = read(); next.provenance.userEditedKeys = next.provenance.userEditedKeys || [];
    if (field.name && E.SUBJECTIVE.includes(field.name) && !next.provenance.userEditedKeys.includes(field.name)) next.provenance.userEditedKeys.push(field.name);
    if (['initialSL', 'initialTP'].includes(field.name)) {
      const evidence = field.name === 'initialSL' ? 'slEvidence' : 'tpEvidence'; next.values[evidence] = 'user'; setControl(flatControls().find(c => c.name === evidence), 'user');
      if (field.name === 'initialTP') next.targets.forEach((target, index) => { if (next.targets.length === 1 || M.n(target.price) === M.n(record.values.initialTP)) { target.price = field.value; target.evidence = 'user'; target.userEditedKeys = [...new Set([...(target.userEditedKeys || []), 'price', 'evidence'])]; const row = byId('targets').children[index]; row.querySelectorAll('[data-row-field="price"]').forEach(c => setControl(c, field.value)); row.querySelectorAll('[data-row-field="evidence"]').forEach(c => setControl(c, 'user')); } });
    }
    if (field.dataset.rowField) {
      const row = field.closest('[data-row-id]'), collection = ['events', 'targets', 'riskLegs'].find(name => byId(name).contains(row)), e = next[collection]?.find(e => e.id === row?.dataset.rowId);
      if (e) { e.userEditedKeys = e.userEditedKeys || []; if (!e.userEditedKeys.includes(field.dataset.rowField)) e.userEditedKeys.push(field.dataset.rowField); if (['sl', 'price'].includes(field.dataset.rowField) && collection !== 'events') { e.evidence = 'user'; row.querySelectorAll('[data-row-field="evidence"]').forEach(c => setControl(c, 'user')); } }
    }
    record = { ...record, values: next.values, provenance: next.provenance, events: next.events, targets: next.targets, riskLegs: next.riskLegs };
    update(); clearTimeout(timer); timer = setTimeout(save, 200); queueRecalc();
  });

  // Trade drawer & queue navigation handlers
  byId('toggle-trade-drawer').onclick = () => setDrawerOpen(!drawerOpen);
  document.querySelectorAll('#drawer-status-pills [data-drawer-status]').forEach(btn => {
    btn.onclick = () => {
      drawerStatus = btn.dataset.drawerStatus; drawerLimit = 20;
      document.querySelectorAll('#drawer-status-pills [data-drawer-status]').forEach(b => b.setAttribute('aria-pressed', String(b === btn)));
      renderTradeDrawer();
    };
  });
  byId('trade-search').oninput = e => { drawerSearch = e.target.value || ''; drawerLimit = 20; renderTradeDrawer(); };
  byId('load-more-trades').onclick = () => { drawerLimit += 20; renderTradeDrawer(); };
  byId('prev-trade').onclick = () => {
    const sorted = M.sortRecords(catalog); if (!sorted.length) return;
    const idx = sorted.findIndex(r => r.tradeId === record.tradeId);
    const next = sorted[idx >= 0 ? (idx + 1) % sorted.length : 0];
    if (!next || (sorted.length <= 1 && next.tradeId === record.tradeId)) { notice('当前仅有一笔交易。', 'info'); return; }
    jumpToTrade(next.tradeId);
  };
  const goToNextUnreviewed = ({ fromSave = false, button = null } = {}) => {
    const sorted = M.sortRecords(catalog);
    const idx = sorted.findIndex(r => r.tradeId === record.tradeId);
    const ordered = idx >= 0 ? [...sorted.slice(idx + 1), ...sorted.slice(0, idx)] : sorted;
    const candidate = ordered.find(r => !isTradeReviewed(r));
    if (!candidate) {
      flashButton(button, '✓ 全部已复盘', 'done', 2400);
      notice(fromSave ? '已保存！太棒了，当前全部交易都已复盘完毕！' : '太棒了，当前全部交易都已复盘完毕！', 'success');
      return false;
    }
    jumpToTrade(candidate.tradeId, (fromSave ? '已保存，切到下一笔待复盘：' : '已切到下一笔待复盘：') + (candidate.values.symbol || '交易'));
    return true;
  };
  byId('next-unreviewed').onclick = () => goToNextUnreviewed({ button: byId('next-unreviewed') });

  // AI Coach loop handlers
  const copyTextWithFallback = async (text, okMessage, { button = null, doneLabel = '✓ 已复制' } = {}) => {
    let copied = false;
    try {
      await navigator.clipboard.writeText(text);
      copied = true;
    } catch (e) {
      try {
        const tmp = el('textarea');
        tmp.value = text; tmp.setAttribute('readonly', '');
        tmp.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0;';
        document.body.append(tmp); tmp.select();
        copied = document.execCommand('copy');
        tmp.remove();
      } catch (err) { copied = false; }
    }
    if (copied) {
      flashButton(button, doneLabel, 'done', 2000);
      notice(okMessage, 'success');
    } else {
      flashButton(button, '请手动复制', 'error', 2600);
      const area = el('textarea'); area.value = text; area.rows = 10; area.readOnly = true;
      notice('自动复制受限，请直接复制下方文字。', 'error');
      byId('notice').append(area);
      byId('notice').scrollIntoView({ behavior: 'smooth', block: 'center' });
      area.focus(); area.select();
    }
  };
  byId('copy-ai-prompt').onclick = () => copyTextWithFallback(
    buildAiTradePrompt(read()),
    '已复制本笔交易提示词，可附上原始截图。',
    { button: byId('copy-ai-prompt'), doneLabel: '✓ 已复制复盘' }
  );
  byId('toggle-ai-paste').onclick = () => {
    const panel = byId('ai-paste-panel'); panel.hidden = !panel.hidden;
    byId('toggle-ai-paste').setAttribute('aria-expanded', String(!panel.hidden));
    if (!panel.hidden) {
      const pasteInput = byId('ai-paste-input');
      if (pasteInput) {
        pasteInput.dataset.targetTradeId = read().tradeId;
        pasteInput.focus();
      }
    }
  };
  byId('ai-paste-input')?.addEventListener('input', event => {
    event.target.dataset.targetTradeId = read().tradeId;
  });
  byId('close-ai-paste').onclick = () => {
    byId('ai-paste-panel').hidden = true;
    byId('toggle-ai-paste').setAttribute('aria-expanded', 'false');
  };
  function renderAiReviewSection(r) {
    const v = r.values || {}, ai = r.extensions?.aiReview;
    const badge = byId('ai-review-diff-badge'), box = byId('ai-review-display');
    if (!box) return;
    box.replaceChildren();
    if (!ai || typeof ai !== 'object' || !Object.keys(ai).length) {
      if (badge) { badge.hidden = true; badge.textContent = ''; badge.className = 'ai-diff-badge'; }
      box.hidden = true;
      return;
    }
    box.hidden = false;
    const qualityDiff = Boolean(v.quality && ai.quality && v.quality !== ai.quality);
    const adherenceDiff = Boolean(v.adherence && ai.adherence && v.adherence !== ai.adherence);
    const bothCompared = Boolean((v.quality && ai.quality) || (v.adherence && ai.adherence));
    if (badge) {
      if (!bothCompared) {
        badge.hidden = true; badge.textContent = ''; badge.className = 'ai-diff-badge';
      } else if (qualityDiff || adherenceDiff) {
        badge.hidden = false; badge.textContent = '⚠️ 与自评有分歧'; badge.className = 'ai-diff-badge is-diff';
      } else {
        badge.hidden = false; badge.textContent = '✓ 与自评一致'; badge.className = 'ai-diff-badge is-match';
      }
    }
    const meta = el('div', 'ai-meta-row');
    if (ai.adherence) {
      const c1 = el('span', 'ai-chip'); c1.append('是否按计划：', el('b', '', ADHERENCE_DISPLAY[ai.adherence] || ai.adherence)); meta.append(c1);
    }
    if (ai.quality) {
      const c2 = el('span', 'ai-chip'); c2.append('AI 评级：', el('b', '', QUALITY_DISPLAY[ai.quality] || ai.quality)); meta.append(c2);
    }
    if (ai.ruleVersion) meta.append(el('span', 'ai-chip', '规则 ' + ai.ruleVersion));
    if (ai.updatedAt) meta.append(el('span', 'ai-time', '保存于 ' + ai.updatedAt));
    if (meta.children.length) box.append(meta);

    if (qualityDiff || adherenceDiff) {
      const diffs = [];
      if (adherenceDiff) diffs.push(`按计划：你评「${ADHERENCE_DISPLAY[v.adherence] || v.adherence}」 vs AI 评「${ADHERENCE_DISPLAY[ai.adherence] || ai.adherence}」`);
      if (qualityDiff) diffs.push(`评级：你评「${QUALITY_DISPLAY[v.quality] || v.quality}」 vs AI 评「${QUALITY_DISPLAY[ai.quality] || ai.quality}」`);
      box.append(el('div', 'ai-diff-callout', '⚠️ 与你的原始自评存在分歧（你的原始自评已完整保留）：' + diffs.join(' ｜ ')));
    }
    if (Array.isArray(ai.warnings) && ai.warnings.length) {
      box.append(el('div', 'ai-diff-callout', 'ℹ️ 解析提示：' + ai.warnings.join('；')));
    }

    const lines = el('div', 'ai-review-lines');
    for (const [label, value] of [
      ['AI 简评', ai.summary],
      ['AI 看到的优点', ai.didWell],
      ['AI 指出的问题', [ai.mistake ? plainMistakeText(ai.mistake) : '', ai.cause].filter(Boolean).join(' · ')],
      ['AI 研究备注心态（未自动确认）', Array.isArray(ai.psychology) && ai.psychology.length ? ai.psychology.join(' + ') : '无（[]）'],
      ['AI 建议改一件事', ai.nextAction]
    ]) {
      if (!value) continue;
      const row = el('div', 'ai-review-line');
      row.append(el('b', '', label), el('span', '', value));
      lines.append(row);
    }
    if (lines.children.length) box.append(lines);
    if (ai.rawText && ai.rawText.length > (ai.summary || '').length) {
      const fullDet = el('details', 'extras');
      fullDet.append(el('summary', '', '展开 AI 完整自然语言评价'), el('pre', 'json-preview', ai.rawText));
      box.append(fullDet);
    }

    const actions = el('div', 'ai-review-actions');
    const clearBtn = el('button', 'custom-tag-del', '清空 AI 评测');
    clearBtn.type = 'button'; clearBtn.id = 'clear-ai-review';
    clearBtn.onclick = () => {
      const next = read();
      if (next.extensions) delete next.extensions.aiReview;
      const idx = catalogIndex.get(next.tradeId);
      if (idx !== undefined && catalog[idx]?.extensions) delete catalog[idx].extensions.aiReview;
      restore(next); save(); renderCatalog();
      pulseElement(byId('ai-review-card'));
      notice('已清空本笔的「B. AI 独立评测」，你的自评保持不变。', 'info');
      maybeAutoSyncGitHub('clear-ai');
    };
    actions.append(clearBtn);
    box.append(actions);
  }

  // Lightweight IndexedDB helper for optional local original-screenshot drafts (never LocalStorage Base64)
  const ScreenshotDB = {
    open() {
      if (typeof indexedDB === 'undefined') return Promise.reject(Error('浏览器不支持 IndexedDB'));
      return new Promise((resolve, reject) => {
        const req = indexedDB.open('tr-review-screenshots-v3', 1);
        req.onupgradeneeded = () => { if (!req.result.objectStoreNames.contains('files')) req.result.createObjectStore('files', { keyPath: 'key' }); };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
    },
    async put(tradeId, id, file) {
      const db = await this.open();
      return new Promise((resolve, reject) => {
        const tx = db.transaction('files', 'readwrite');
        tx.objectStore('files').put({ key: tradeId + '::' + id, tradeId, id, name: file.name, type: file.type, size: file.size, blob: file, savedAt: new Date().toISOString() });
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => reject(tx.error);
      });
    },
    async get(tradeId, id) {
      const db = await this.open();
      return new Promise((resolve, reject) => {
        const tx = db.transaction('files', 'readonly');
        const req = tx.objectStore('files').get(tradeId + '::' + id);
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => reject(req.error);
      });
    },
    async remove(tradeId, id) {
      const db = await this.open();
      return new Promise((resolve, reject) => {
        const tx = db.transaction('files', 'readwrite');
        tx.objectStore('files').delete(tradeId + '::' + id);
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => reject(tx.error);
      });
    }
  };

  function renderArchiveSection(r) {
    const g = r.extensions?.gdocArchive || {};
    const screenshots = Array.isArray(r.extensions?.screenshots) ? r.extensions.screenshots : [];
    const badge = byId('gdoc-archive-badge');
    const st = g.status || 'unarchived';
    const check = M.validateArchiveState(r);
    if (badge) {
      const text = M.ARCHIVE_STATUS_DISPLAY[st] || st;
      const expected = M.n(g.expectedImages) ?? screenshots.length;
      const embedded = M.n(g.embeddedImages) ?? 0;
      badge.textContent = expected > 0 ? `${text} · 图 ${embedded}/${expected}` : text;
      badge.className = 'conclusion-badge ' + (st === 'complete' && check.ok ? 'is-confirmed' : st === 'failed' ? 'is-error' : st === 'text_archived_images_pending' || st === 'pending_verification' ? 'is-pending' : '');
    }
    const panel = byId('archive-panel');
    if (panel) {
      const setArchiveField = (name, val) => {
        const ctrl = panel.querySelector(`[data-archive-field="${name}"]`);
        if (!ctrl) return;
        if (ctrl.type === 'checkbox') ctrl.checked = Boolean(val);
        else ctrl.value = val ?? '';
      };
      setArchiveField('status', st);
      setArchiveField('archivedDate', g.archivedDate || '');
      setArchiveField('docUrl', g.docUrl || M.WORKFLOW_DOCS.archive.url);
      setArchiveField('expectedImages', g.expectedImages !== undefined && g.expectedImages !== null ? g.expectedImages : (screenshots.length ? String(screenshots.length) : ''));
      setArchiveField('embeddedImages', g.embeddedImages !== undefined && g.embeddedImages !== null ? g.embeddedImages : '');
      setArchiveField('verified', Boolean(g.verified));
      setArchiveField('note', g.note || '');
    }
    const list = byId('screenshot-list');
    if (list) {
      list.replaceChildren();
      if (!screenshots.length) {
        list.append(el('p', 'hint', '尚未登记原始截图。选择原图文件后仅在记录中保留元信息清单（可选暂存到当前浏览器 IndexedDB，绝不写入 LocalStorage）。'));
      } else {
        screenshots.forEach(item => {
          const row = el('div', 'screenshot-item');
          const sizeKB = item.size ? Math.max(1, Math.round(item.size / 1024)) + ' KB' : '大小未知';
          row.append(el('span', '', `${item.role || '原图'} · ${item.name} (${sizeKB})` + (item.localDraftStored ? ' · 已暂存本地草稿' : ' · 仅清单')));
          const btns = el('div', 'actions');
          if (item.localDraftStored) {
            const dl = el('button', '', '导出原图');
            dl.type = 'button';
            dl.onclick = async () => {
              try {
                const entry = await ScreenshotDB.get(r.tradeId, item.id);
                if (!entry?.blob) { notice('浏览器 IndexedDB 中未找到该原图缓存，请重新选择原文件。', 'info'); return; }
                const url = URL.createObjectURL(entry.blob), a = el('a');
                a.href = url; a.download = item.name || 'screenshot.png'; a.click();
                setTimeout(() => URL.revokeObjectURL(url), 1000);
              } catch (err) { notice('读取原图失败：' + err.message, 'error'); }
            };
            btns.append(dl);
          }
          const del = el('button', 'custom-tag-del', '移除清单');
          del.type = 'button';
          del.onclick = async () => {
            const next = read();
            next.extensions = next.extensions || {};
            next.extensions.screenshots = (next.extensions.screenshots || []).filter(x => x.id !== item.id);
            if (item.localDraftStored) { try { await ScreenshotDB.remove(next.tradeId, item.id); } catch (e) {} }
            restore(next); save(); renderCatalog();
            notice('已从清单移除「' + item.name + '」。', 'info');
          };
          btns.append(del);
          row.append(btns);
          list.append(row);
        });
      }
    }
  }

  byId('toggle-archive-panel')?.addEventListener('click', () => {
    const panel = byId('archive-panel');
    if (!panel) return;
    panel.hidden = !panel.hidden;
    byId('toggle-archive-panel').setAttribute('aria-expanded', String(!panel.hidden));
  });
  byId('save-archive-state')?.addEventListener('click', () => {
    const panel = byId('archive-panel'), next = read();
    if (!panel) return;
    const g = {};
    panel.querySelectorAll('[data-archive-field]').forEach(ctrl => {
      g[ctrl.dataset.archiveField] = ctrl.type === 'checkbox' ? ctrl.checked : ctrl.value.trim();
    });
    const draftArchive = {
      status: g.status || 'unarchived',
      docUrl: g.docUrl || M.WORKFLOW_DOCS.archive.url,
      archivedDate: g.archivedDate || '',
      tradeId: next.tradeId,
      expectedImages: M.n(g.expectedImages) ?? (next.extensions?.screenshots?.length || 0),
      embeddedImages: M.n(g.embeddedImages) ?? 0,
      verified: Boolean(g.verified),
      verifiedAt: g.verified ? stamp() : '',
      note: g.note || ''
    };
    const testRec = { ...next, extensions: { ...(next.extensions || {}), gdocArchive: draftArchive } };
    const check = M.validateArchiveState(testRec);
    if (!check.ok) {
      notice(check.reason, 'error');
      flashButton(byId('save-archive-state'), '✕ 核验未通过', 'error', 2200);
      return;
    }
    next.extensions = testRec.extensions;
    restore(next); save(); renderCatalog();
    flashButton(byId('save-archive-state'), '✓ 已保存归档状态', 'done', 2200);
    notice('已更新 Google Docs 归档状态：' + (M.ARCHIVE_STATUS_DISPLAY[draftArchive.status] || draftArchive.status), 'success');
    maybeAutoSyncGitHub('archive');
  });
  byId('screenshot-picker')?.addEventListener('change', async event => {
    const files = [...(event.target.files || [])];
    if (!files.length) return;
    const role = byId('screenshot-role')?.value || 'Other';
    const saveIdb = Boolean(byId('save-screenshot-idb')?.checked);
    const next = read();
    next.extensions = next.extensions || {};
    next.extensions.screenshots = Array.isArray(next.extensions.screenshots) ? [...next.extensions.screenshots] : [];
    for (const file of files) {
      const sid = M.id();
      let stored = false;
      if (saveIdb) {
        try { await ScreenshotDB.put(next.tradeId, sid, file); stored = true; } catch (e) { notice('IndexedDB 暂存失败（仅保留清单）：' + e.message, 'info'); }
      }
      next.extensions.screenshots.push({ id: sid, name: file.name, size: file.size, type: file.type, role, addedAt: stamp(), localDraftStored: stored });
    }
    next.extensions.gdocArchive = { ...(next.extensions.gdocArchive || {}), tradeId: next.tradeId, expectedImages: Math.max(M.n(next.extensions?.gdocArchive?.expectedImages) ?? 0, next.extensions.screenshots.length) };
    event.target.value = '';
    restore(next); save(); renderCatalog();
    notice(`已登记 ${files.length} 张原始截图清单` + (saveIdb ? '（已同步暂存浏览器 IndexedDB 草稿，不等于 Google Docs 归档）' : ''), 'success');
  });

  byId('apply-ai-paste').onclick = () => {
    try {
      const pasteInput = byId('ai-paste-input'), rawText = pasteInput.value;
      const next = read();
      const targetId = pasteInput.dataset.targetTradeId;
      if (targetId && targetId !== next.tradeId) {
        throw Error('当前已切换到另一笔交易（' + next.tradeId + '），已阻止将旧交易评价写入本笔。');
      }
      const matchedIds = [...rawText.matchAll(/\b(?:TR-[A-Za-z0-9-]+|OKX-[A-Z0-9-]+-\d+)\b/g)].map(m => m[0]);
      if (matchedIds.length > 0 && !matchedIds.includes(next.tradeId)) {
        throw Error('粘贴文本中的 Trade ID（' + matchedIds[0] + '）与当前交易（' + next.tradeId + '）不匹配，已阻止串写。');
      }
      const patch = parseAiEvaluation(rawText);
      const jsonTradeId = typeof patch.unknownFields?.tradeId === 'string' ? patch.unknownFields.tradeId.trim() : '';
      if (jsonTradeId && jsonTradeId !== next.tradeId) {
        throw Error('AI JSON 中的 tradeId（' + jsonTradeId + '）与当前交易（' + next.tradeId + '）不匹配，已阻止串写。');
      }
      next.extensions = next.extensions || {};
      next.extensions.aiReview = { ...patch, tradeId: next.tradeId, ruleVersion: M.RULE_VERSION_META.version, updatedAt: stamp() };
      restore(next); save(); renderCatalog();
      pasteInput.value = '';
      delete pasteInput.dataset.targetTradeId;
      byId('ai-paste-panel').hidden = true;
      byId('toggle-ai-paste').setAttribute('aria-expanded', 'false');
      flashButton(byId('toggle-ai-paste'), '✓ 已保存评测', 'done', 2200);
      pulseElement(byId('ai-review-display'));
      notice('已保存到「B. AI 独立评测」，你的「A. 原始自评」未被覆盖！', 'success');
      maybeAutoSyncGitHub('ai-review');
    } catch (e) {
      flashButton(byId('apply-ai-paste'), '✕ 格式或对象有误', 'error', 2200);
      notice(e.message, 'error');
      byId('ai-paste-input')?.focus();
    }
  };

  for (const [id, name, addedMsg] of [
    ['add-target', 'targets', '已添加原始目标'],
    ['add-leg', 'riskLegs', '已添加建仓风险'],
    ['add-event', 'events', '已添加一条操作 / 风险备注'],
    ['add-reverse-signal', 'events', '已添加一条反向风险信号研究记录（无需操作）']
  ]) byId(id)?.addEventListener('click', () => {
    const next = read(); next[name].push({ id: M.id(), ...(name === 'events' ? { kind: 'warning', ...(id === 'add-reverse-signal' ? { signalStage: '反转警告', actualAction: '继续持有（无操作）' } : {}) } : {}) }); restore(next); save();
    if (name === 'events') byId('section-4').open = true;
    flashButton(byId(id), '✓ 已添加', 'done', 1400);
    pulseElement(byId(name).lastElementChild);
    notice(addedMsg, 'success');
  });
  form.onsubmit = event => event.preventDefault();
  ['generate-bottom', 'card-mode'].forEach(id => byId(id).onclick = () => { fullCard = false; setMode('card'); });
  byId('research-card-mode').onclick = () => { fullCard = true; setMode('card'); };
  ['edit-mode', 'return-edit'].forEach(id => byId(id).onclick = () => setMode('edit'));
  byId('simple-review').onclick = () => setViewScope('simple');
  byId('full-research').onclick = () => setViewScope('research');
  byId('summary-review').onclick = () => setViewScope('summary');
  byId('print-card').onclick = () => window.print();
  byId('new-trade').onclick = () => { setDrawerOpen(false); stage(M.normalize({ version: 2, values: {} }), '开始新的一笔'); };
  byId('confirm-reset').onclick = () => pendingAction?.();
  byId('cancel-reset').onclick = () => { pendingAction = null; byId('reset-confirm').hidden = true; };
  byId('export-json').onclick = () => {
    save();
    download(read().tradeId.replace(/[^A-Za-z0-9_-]/g, '_') + '.json', read());
    flashButton(byId('export-json'), '✓ 已导出 JSON', 'done', 2000);
    notice('已导出当前交易 JSON。', 'success');
  };
  byId('export-history').onclick = () => {
    try {
      const raw = localStorage.getItem(HISTORY) || '[]';
      download('trade-review-history.json', { schema: 'trade-review-archive', version: 2, records: [...compactHistory([...JSON.parse(localStorage.getItem(HISTORY + '-before-limit') || '[]'), ...JSON.parse(raw)], Number.MAX_SAFE_INTEGER), ...Object.values(JSON.parse(localStorage.getItem(REVIEWS) || '{}')).map(patch => ({ record: catalogIndex.has(patch.tradeId) ? E.mergeRecord(patch, catalog[catalogIndex.get(patch.tradeId)]) : patch }))], current: read(), legacyV1: localStorage.getItem(OLD_KEY) });
      flashButton(byId('export-history'), '✓ 已导出历史', 'done', 2000);
      notice('已导出全部草稿历史 JSON。', 'success');
    } catch (e) {
      flashButton(byId('export-history'), '✕ 导出失败', 'error', 2200);
      notice('历史读取失败，原存储未改动。', 'error');
    }
  };
  byId('restore-history').onclick = () => {
    try {
      const selected = byId('draft-history').value;
      if (selected === '') {
        flashButton(byId('restore-history'), '请先选草稿', 'error', 1800);
        notice('请先在左侧选择一条历史草稿。', 'info');
        return;
      }
      const history = JSON.parse(localStorage.getItem(HISTORY) || '[]');
      stage(M.normalize(history[Number(selected)].record), '已恢复历史草稿', { confirm: false, merge: false });
      flashButton(byId('restore-history'), '✓ 已恢复草稿', 'done', 2000);
    } catch (e) {
      flashButton(byId('restore-history'), '✕ 恢复失败', 'error', 2200);
      notice(e.message, 'error');
    }
  };
  byId('import-history').onclick = () => {
    const index = byId('history-select').value;
    if (index === '') {
      flashButton(byId('import-history'), '暂无可重载', 'error', 1800);
      notice('当前为手动新建交易，暂无可重新载入的列表记录。', 'info');
      return;
    }
    const incoming = catalog[Number(index)];
    let prior = null;
    try { prior = JSON.parse(localStorage.getItem(REVIEWS) || '{}')[incoming.tradeId]; } catch (error) {}
    stage(E.mergeRecord(prior, incoming), '已载入 ' + (incoming.values.symbol || '交易'), { confirm: false });
    flashButton(byId('import-history'), '✓ 已重新载入', 'done', 1800);
  };
  byId('history-select').onchange = () => { if (byId('history-select').value !== '') byId('import-history').onclick(); };
  byId('import-json').onchange = async event => {
    const file = event.target.files?.[0]; if (!file) return;
    try {
      if (file.size > 15 * 1024 * 1024) throw Error('文件超过 15MB，请先拆分或使用生成脚本提取导入库。');
      const data = JSON.parse(await file.text());
      if (data.schema === 'trade-review-candles') { const result = M.applyCandles(read(), data); result.record.extensions.candles = data; stage(result.record, '已导入行情，匹配 ' + result.count + ' 根参考 K 线', { confirm: false }); }
      else if (data.schema === 'trade-review-research') { if (data.version !== 2) throw Error('回算版本不支持。'); stage(M.mergeResearch(read(), data.research, data.tradeId), '已导入此交易的回算结果', { confirm: false }); }
      else if (data.schema === 'trade-review-user-sync') {
        const localBefore = readLocalUserSyncPayload();
        const { merged } = mergeUserSyncPayloads(localBefore, data);
        applyMergedUserSyncPayload(merged, localBefore);
        notice('已合并导入整库复盘，共 ' + Object.keys(merged.reviews).length + ' 笔。', 'success');
      }
      else {
        const records = M.importRecords(data).map(r => catalogIndex.has(r.tradeId) ? E.mergeRecord(r, catalog[catalogIndex.get(r.tradeId)]) : r);
        if (records.length === 1) stage(records[0], '已导入 ' + (records[0].values.symbol || '交易'), { confirm: false });
        else { const first = addCatalog(records, '本次 JSON · 最新在前'); byId('history-select').value = String(first); byId('import-history').onclick(); notice('已读取 ' + records.length + ' 笔交易，已自动载入最新一笔。', 'success'); }
      }
    } catch (e) { notice('导入失败：' + e.message + ' 原草稿未改变。', 'error'); } finally { event.target.value = ''; }
  };
  byId('copy-record').onclick = () => copyTextWithFallback(
    M.recordText(read(), mode === 'card' ? generatedAt : stamp()),
    '文字记录已复制，含全部事件、来源与回算明细。',
    { button: byId('copy-record'), doneLabel: '✓ 已复制文字' }
  );
  ['filter-date', 'filter-symbol', 'filter-direction', 'filter-review'].forEach(id => byId(id).oninput = renderCatalog);
  byId('refresh-trades').onclick = async () => {
    const btn = byId('refresh-trades');
    setButtonLoading(btn, true, '同步中…');
    try {
      const updated = await loadCatalog();
      setButtonLoading(btn, false);
      if (!updated) return;
      flashButton(btn, '✓ 已同步 (' + catalog.length + ' 笔)', 'done', 2200);
      notice('交易列表已同步，共 ' + catalog.length + ' 笔。', 'success');
    } catch (e) {
      setButtonLoading(btn, false);
      flashButton(btn, '✕ 同步失败', 'error', 2200);
      notice('同步失败：' + e.message, 'error');
    }
  };
  byId('recalculate').onclick = async () => {
    const btn = byId('recalculate');
    activeMarket = null;
    setButtonLoading(btn, true, '读取行情中…');
    const res = await recalcCurrent();
    setButtonLoading(btn, false);
    if (res?.ok) {
      flashButton(btn, '✓ 已刷新行情', 'done', 2000);
      notice('已重新读取行情并完成回算。', 'success');
    } else if (res && !res.stale) {
      flashButton(btn, '✕ 读取失败', 'error', 2200);
      notice(res.message || '行情读取失败。', 'error');
    }
  };
  byId('save-review').onclick = () => {
    record = read();
    const st = reviewStatus(record), finalized = canCompleteReview(record);
    record.values.reviewState = st === 'needs_info' ? 'needs_info' : finalized ? 'reviewed' : 'draft';
    if (!save()) return;
    renderCatalog();
    if (st === 'needs_info') {
      flashButton(byId('save-review'), '✓ 已保存待补充', 'done', 2200);
      notice('已保存为待补充；不用重复填写交易所已有数据。', 'info');
    } else if (finalized) {
      flashButton(byId('save-review'), '✓ 已完成复盘', 'done', 2200);
      notice('已完成复盘。', 'success');
    } else {
      flashButton(byId('save-review'), '✓ 已保存草稿', 'done', 2200);
      notice('已保存草稿。交易结束后选择自评评级即可完成复盘。', 'info');
    }
    maybeAutoSyncGitHub('save-review');
  };
  byId('save-and-next').onclick = () => {
    record = read();
    const st = reviewStatus(record), finalized = canCompleteReview(record);
    record.values.reviewState = st === 'needs_info' ? 'needs_info' : finalized ? 'reviewed' : 'draft';
    if (!save()) return;
    renderCatalog();
    maybeAutoSyncGitHub('save-and-next');
    goToNextUnreviewed({ fromSave: true, button: byId('save-and-next') });
  };

  function loadGhConfig() {
    try {
      const parsed = JSON.parse(localStorage.getItem(GH_SYNC_KEY) || '{}');
      return {
        repo: String(parsed.repo || GH_SYNC_DEFAULT.repo).trim() || GH_SYNC_DEFAULT.repo,
        branch: String(parsed.branch || GH_SYNC_DEFAULT.branch).trim() || GH_SYNC_DEFAULT.branch,
        path: String(parsed.path || GH_SYNC_DEFAULT.path).trim() || GH_SYNC_DEFAULT.path,
        token: typeof parsed.token === 'string' ? parsed.token.trim() : '',
        autoSync: parsed.autoSync !== false
      };
    } catch (e) { return { ...GH_SYNC_DEFAULT }; }
  }
  function saveGhConfig(cfg) {
    try { localStorage.setItem(GH_SYNC_KEY, JSON.stringify(cfg)); } catch (e) {}
  }
  function renderGhConfigControls(cfg = loadGhConfig()) {
    if (byId('gh-repo')) byId('gh-repo').value = cfg.repo;
    if (byId('gh-branch')) byId('gh-branch').value = cfg.branch;
    if (byId('gh-path')) byId('gh-path').value = cfg.path;
    if (byId('gh-token')) byId('gh-token').value = cfg.token;
    if (byId('gh-auto-sync')) byId('gh-auto-sync').checked = Boolean(cfg.autoSync);
    const badge = byId('gh-sync-badge');
    if (badge) badge.textContent = cfg.token ? (cfg.autoSync ? '自动读写' : '手动读写') : '只读';
  }
  function setGhSyncState(state, message) {
    const btn = byId('github-sync-btn'), statusEl = byId('gh-sync-status');
    if (btn) {
      btn.classList.remove('is-synced', 'is-syncing', 'is-sync-error');
      if (state === 'synced') btn.classList.add('is-synced');
      else if (state === 'syncing') btn.classList.add('is-syncing');
      else if (state === 'error') btn.classList.add('is-sync-error');
    }
    if (statusEl && message !== undefined) statusEl.textContent = message;
  }
  function readLocalUserSyncPayload() {
    let reviews = {};
    try {
      const parsed = JSON.parse(localStorage.getItem(REVIEWS) || '{}');
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) reviews = parsed;
    } catch (e) {}
    return normalizeUserSyncPayload({
      schema: 'trade-review-user-sync',
      version: 1,
      updatedAt: '',
      reviews,
      customTags: loadCustomTags()
    });
  }
  function applyMergedUserSyncPayload(payload, prevLocal = null) {
    const clean = normalizeUserSyncPayload(payload);
    try {
      localStorage.setItem(REVIEWS, JSON.stringify(clean.reviews));
    } catch (e) {
      notice('写入本地复盘索引失败：' + e.message, 'error');
    }
    saveCustomTags(clean.customTags);
    hydrateCustomCheckboxes();
    renderTagPickers();
    syncCustomTagManagerButtons();
    for (const [tid, patch] of Object.entries(clean.reviews)) {
      const idx = catalogIndex.get(tid);
      if (idx !== undefined) catalog[idx] = E.mergeRecord(patch, catalog[idx]);
    }
    renderCatalog();
    const curId = record?.tradeId;
    const prevCur = prevLocal?.reviews?.[curId];
    if (curId && clean.reviews[curId] && (!prevCur || E.stable(clean.reviews[curId]) !== E.stable(prevCur))) {
      const base = catalogIndex.has(curId) ? catalog[catalogIndex.get(curId)] : read();
      restore(E.mergeRecord(clean.reviews[curId], base));
    } else {
      syncTagPickers(read().values);
    }
  }
  function parseRepoSlug(repoStr) {
    const parts = String(repoStr || '').trim().replace(/^https?:\/\/github\.com\//i, '').replace(/\.git$/i, '').split('/').filter(Boolean);
    if (parts.length !== 2) throw Error('仓库格式应为 owner/repo，例如 ktzwei/trade-view');
    return { owner: parts[0], repo: parts[1] };
  }
  function encodeRepoPath(pathStr) {
    return String(pathStr || '').split('/').filter(Boolean).map(encodeURIComponent).join('/');
  }
  async function fetchRemoteUserReviews(cfg, { preferApi = false, bust = false } = {}) {
    const encodedPath = encodeRepoPath(cfg.path);
    if (cfg.token && preferApi) {
      const { owner, repo } = parseRepoSlug(cfg.repo);
      const url = `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents/${encodedPath}?ref=${encodeURIComponent(cfg.branch)}`;
      const res = await fetch(url, {
        cache: 'no-store',
        headers: { Authorization: 'Bearer ' + cfg.token, Accept: 'application/vnd.github+json' }
      });
      if (res.status === 404) return { exists: false, sha: null, payload: normalizeUserSyncPayload(null) };
      if (!res.ok) {
        if (res.status === 401 || res.status === 403) throw Error('GitHub Token 无效或缺少仓库 Contents 权限 (HTTP ' + res.status + ')');
        throw Error('读取 GitHub 失败 (HTTP ' + res.status + ')');
      }
      const meta = await res.json();
      const text = decodeBase64Utf8(meta.content || '');
      const parsed = text.trim() ? JSON.parse(text) : null;
      return { exists: true, sha: meta.sha || null, payload: normalizeUserSyncPayload(parsed) };
    }
    const url = cfg.path + (bust ? (cfg.path.includes('?') ? '&' : '?') + 't=' + Date.now() : '');
    const res = await fetch(url, { cache: 'no-cache' });
    if (res.status === 404) return { exists: false, sha: null, payload: normalizeUserSyncPayload(null) };
    if (!res.ok) throw Error('读取云端复盘文件失败 (HTTP ' + res.status + ')');
    const parsed = await res.json();
    return { exists: true, sha: null, payload: normalizeUserSyncPayload(parsed) };
  }
  async function pullUserReviews({ silent = true, bust = false } = {}) {
    const cfg = loadGhConfig();
    try {
      let remote;
      try {
        remote = await fetchRemoteUserReviews(cfg, { preferApi: Boolean(cfg.token), bust });
      } catch (apiErr) {
        if (!cfg.token) throw apiErr;
        remote = await fetchRemoteUserReviews(cfg, { preferApi: false, bust });
      }
      const localBefore = readLocalUserSyncPayload();
      const { merged, changedFromLocal } = mergeUserSyncPayloads(localBefore, remote.payload);
      if (changedFromLocal) applyMergedUserSyncPayload(merged, localBefore);
      const count = Object.keys(merged.reviews).length;
      setGhSyncState('synced', `已拉取云端复盘 · ${count} 笔 · ${shortTime()}`);
      return { ok: true, count, changedFromLocal };
    } catch (err) {
      setGhSyncState('error', '拉取云端复盘失败：' + err.message);
      if (!silent) notice('拉取云端复盘失败：' + err.message, 'error');
      return { ok: false, error: err.message };
    }
  }
  async function putRemoteUserReviews(cfg, payload, sha) {
    const { owner, repo } = parseRepoSlug(cfg.repo);
    const encodedPath = encodeRepoPath(cfg.path);
    const url = `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents/${encodedPath}`;
    const count = Object.keys(payload.reviews || {}).length;
    const body = {
      message: `Update user trade reviews (${count} trades)`,
      content: encodeBase64Utf8(JSON.stringify(payload, null, 2) + '\n'),
      branch: cfg.branch,
      ...(sha ? { sha } : {})
    };
    const res = await fetch(url, {
      method: 'PUT',
      headers: {
        Authorization: 'Bearer ' + cfg.token,
        Accept: 'application/vnd.github+json',
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(body)
    });
    if (res.status === 409) {
      const err = Error('SHA_CONFLICT');
      err.status = 409;
      throw err;
    }
    if (!res.ok) {
      let detail = '';
      try { detail = (await res.json())?.message || ''; } catch (e) {}
      if (res.status === 401 || res.status === 403) throw Error('GitHub Token 无效或缺少 Contents 写权限 (HTTP ' + res.status + ')');
      if (res.status === 404) throw Error('未找到仓库或分支：' + cfg.repo + '@' + cfg.branch);
      throw Error((detail || 'GitHub 写入失败') + ' (HTTP ' + res.status + ')');
    }
    return await res.json();
  }
  function openGhSyncPanel() {
    const more = byId('more-tools'), box = byId('github-sync-box');
    if (more) more.open = true;
    if (box) box.open = true;
    byId('gh-token')?.focus();
  }
  async function runGhSyncOnce({ interactive = false, reason = '' } = {}) {
    const cfg = loadGhConfig();
    if (!cfg.token) {
      if (interactive) {
        openGhSyncPanel();
        notice('请先填写 GitHub Token 以开启自动同步（只读拉取已可用）。', 'info');
      }
      return { ok: false, skipped: 'no_token' };
    }
    if (meaningful(read())) save();
    const btn = byId('github-sync-btn');
    setGhSyncState('syncing', '正在同步到 GitHub…');
    if (btn) btn.textContent = '☁️ 同步中…';
    try {
      let attempt = 0;
      while (attempt < 2) {
        attempt += 1;
        const remote = await fetchRemoteUserReviews(cfg, { preferApi: true, bust: true });
        const localBefore = readLocalUserSyncPayload();
        const { merged, changedFromRemote, changedFromLocal } = mergeUserSyncPayloads(localBefore, remote.payload);
        if (changedFromLocal) applyMergedUserSyncPayload(merged, localBefore);
        if (!changedFromRemote && remote.exists) {
          const count = Object.keys(merged.reviews).length;
          setGhSyncState('synced', `已是最新 · ${count} 笔 · ${shortTime()}`);
          if (btn) { btn.textContent = '☁️ 同步 GitHub'; flashButton(btn, '✓ 已同步', 'done', 1800); }
          if (interactive) notice('GitHub 复盘已同步，共 ' + count + ' 笔（无需新提交）。', 'success');
          return { ok: true, pushed: false, count };
        }
        try {
          await putRemoteUserReviews(cfg, merged, remote.sha);
          const count = Object.keys(merged.reviews).length;
          setGhSyncState('synced', `已提交到 GitHub · ${count} 笔 · ${shortTime()}`);
          if (btn) { btn.textContent = '☁️ 同步 GitHub'; flashButton(btn, '✓ 已同步 GitHub', 'done', 2000); }
          if (interactive) notice('已同步到 GitHub（共 ' + count + ' 笔复盘）。', 'success');
          return { ok: true, pushed: true, count };
        } catch (err) {
          if (err.status === 409 && attempt < 2) continue;
          throw err;
        }
      }
    } catch (err) {
      setGhSyncState('error', '同步失败：' + err.message);
      if (btn) { btn.textContent = '☁️ 同步 GitHub'; flashButton(btn, '✕ 同步失败', 'error', 2400); }
      notice('GitHub 同步失败：' + err.message + (reason ? '（本地已保存）' : ''), 'error');
      return { ok: false, error: err.message };
    }
  }
  function syncUserReviewsWithGitHub(opts = {}) {
    const task = (ghSyncPromise || Promise.resolve()).catch(() => {}).then(() => runGhSyncOnce(opts));
    ghSyncPromise = task;
    return task;
  }
  function maybeAutoSyncGitHub(reason) {
    const cfg = loadGhConfig();
    if (!cfg.token || !cfg.autoSync) return;
    syncUserReviewsWithGitHub({ interactive: false, reason });
  }
  function readGhConfigFromControls() {
    const prev = loadGhConfig();
    return {
      repo: String(byId('gh-repo')?.value || prev.repo).trim() || GH_SYNC_DEFAULT.repo,
      branch: String(byId('gh-branch')?.value || prev.branch).trim() || GH_SYNC_DEFAULT.branch,
      path: String(byId('gh-path')?.value || prev.path).trim() || GH_SYNC_DEFAULT.path,
      token: String(byId('gh-token')?.value ?? prev.token).trim(),
      autoSync: byId('gh-auto-sync') ? Boolean(byId('gh-auto-sync').checked) : prev.autoSync
    };
  }
  byId('github-sync-btn')?.addEventListener('click', () => {
    const cfg = loadGhConfig();
    if (!cfg.token) {
      openGhSyncPanel();
      notice('请先在「更多 → GitHub 云同步」填写 Token（仅存本地浏览器）。', 'info');
      return;
    }
    syncUserReviewsWithGitHub({ interactive: true, reason: 'manual' });
  });
  byId('save-gh-config')?.addEventListener('click', () => {
    try {
      const cfg = readGhConfigFromControls();
      parseRepoSlug(cfg.repo);
      saveGhConfig(cfg);
      renderGhConfigControls(cfg);
      flashButton(byId('save-gh-config'), '✓ 已保存配置', 'done', 1800);
      setGhSyncState(cfg.token ? 'synced' : 'idle', cfg.token ? '配置已保存 · 可点击立即同步' : '只读模式（未设置 Token）');
      notice('GitHub 同步配置已保存到当前浏览器。', 'success');
    } catch (err) {
      flashButton(byId('save-gh-config'), '✕ 格式有误', 'error', 2000);
      notice(err.message, 'error');
    }
  });
  byId('run-gh-sync')?.addEventListener('click', async () => {
    const cfg = readGhConfigFromControls();
    saveGhConfig(cfg);
    renderGhConfigControls(cfg);
    await syncUserReviewsWithGitHub({ interactive: true, reason: 'manual-panel' });
  });
  byId('clear-gh-token')?.addEventListener('click', () => {
    const cfg = { ...loadGhConfig(), token: '' };
    saveGhConfig(cfg);
    renderGhConfigControls(cfg);
    setGhSyncState('idle', '已清除本地 Token，当前为只读拉取模式');
    flashButton(byId('clear-gh-token'), '✓ 已清除', 'done', 1800);
    notice('已从当前浏览器清除 GitHub Token。', 'info');
  });
  byId('export-user-sync')?.addEventListener('click', () => {
    if (meaningful(read())) save();
    const payload = readLocalUserSyncPayload();
    payload.updatedAt = new Date().toISOString();
    download('trade-review-user-sync.json', payload);
    flashButton(byId('export-user-sync'), '✓ 已导出整库', 'done', 2000);
    notice('已导出整库复盘（共 ' + Object.keys(payload.reviews).length + ' 笔，可直接用于换设备导入合并）。', 'success');
  });
  renderGhConfigControls();

  try {
    const raw = localStorage.getItem(KEY), old = localStorage.getItem(OLD_KEY);
    if (raw) { record = M.normalize(JSON.parse(raw)); restored = true; }
    else if (old) { record = M.normalize(JSON.parse(old)); restored = true; notice('已迁移旧版草稿；旧版存储原样保留，不覆盖。'); }
  } catch (e) {
    try { protectedDraftRaw = localStorage.getItem(KEY); } catch (storageError) {}
    notice('草稿未自动恢复：' + e.message + '；原存储保持不变，保存新草稿前会先原样备份。');
  }
  restore(record); refreshHistory();
  if (restored) byId('draft-status').textContent = '已恢复草稿 · 旧版本原样保留';
  root.addEventListener('beforeunload', () => { if (meaningful(read())) save(); });
  document.documentElement.setAttribute('data-review-started', '');
  loadCatalog();
})(typeof globalThis !== 'undefined' ? globalThis : window);
