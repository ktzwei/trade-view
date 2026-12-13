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
    'N/A': '不适用'
  };
  const DEFAULT_AI_RULES = [
    '1. 交易框架：主要做三种——(A) 大小周期联动：大周期定趋势和关键位（前高低 / OB / FVG / OTE）→ 切小周期看清流动性扫除、好信号 K 线、后续 K 线强弱后再回调挂限价进；(B) 直接小周期做：小周期扫流动性 + 出现好信号 K 后直接市价或回调挂限价；(C) 只看单一周期：全程只看一个周期，在该周期上直接看趋势、折价/溢价区、关键位和反应信号后进场。',
    '2. 计划与盈亏比：计划 RR 原则上应大于 1.5R；止损放在合理结构失效点，不事后放宽止损扛单。',
    '3. 好坏交易判定红线（绝不按盈亏结果判好坏）：',
    '   - 严格按规则入场与止损，即使打止损也是「好交易 · 亏了」；',
    '   - 没到位置提前进、没等好信号 K 硬做、追单或乱改止损，即使赚钱也是「坏交易 · 赚了」。',
    '4. 缺信息禁止瞎猜：如果截图和文字里看不出当时的大周期判断或中途提前平仓原因，先向我追问 1–2 个关键问题，再给最终评级。'
  ].join('\n');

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
    return /SL 来源为用户|人工评级缺少依据|尚未结束.*评级|图示估算|多次建仓逐腿|幅度为原始百分比估算|当前 Entry.*旧回算|回算.*待|心理标签冲突/.test(message) ? 'info' : 'warning';
  }
  function splitTokens(text, pattern) {
    return String(text || '').split(pattern).map(s => s.trim()).filter(Boolean);
  }
  function plainMistakeList(raw) {
    return splitTokens(raw, /\s*\+\s*|[；;、]+/).filter(x => x && x !== 'None' && x !== '无明显问题' && x !== '确认无主要问题' && x !== 'other').map(x => LEGACY_MISTAKE_MAP[x] || x);
  }
  function plainMistakeText(raw) {
    if (!raw) return '';
    const tokens = splitTokens(raw, /\s*\+\s*|[；;、]+/);
    if (tokens.length === 1 && (tokens[0] === 'None' || tokens[0] === '无明显问题' || tokens[0] === '确认无主要问题')) return '无明显问题';
    return tokens.filter(x => x !== 'other').map(x => LEGACY_MISTAKE_MAP[x] || x).join(' + ');
  }
  function bucketEntryModel(record) {
    const selected = M.entrySelections(record, 'reviewModels');
    const candidates = [...selected, record.values?.reviewModel, record.values?.entryModel].filter(Boolean);
    const buckets = new Set();
    for (const item of candidates) {
      if (['HTF POI', 'Direct POI Entry', 'Reaction Pullback', 'Strict LTF Pullback', 'LTF Confirmation', 'Reaction + Pullback', 'Structure Confirmation', 'Strong Candle + HH'].includes(item)) buckets.add('HTF POI');
      else if (item === 'Single TF') buckets.add('Single TF');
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
  function tradeReviewState(r) {
    const v = r.values || {};
    return v.questions || v.qualityPending || !M.noFill(v) && (!v.initialSL || !v.initialTP && !r.targets?.length) ? 'needs_info' : v.reviewState === 'reviewed' ? 'reviewed' : 'unreviewed';
  }
  function isTradeReviewed(r) {
    const v = r?.values || {};
    if (v.reviewState === 'reviewed') return true;
    if (['Good Win', 'Good Loss', 'Bad Win', 'Bad Loss', 'N/A'].includes(v.quality)) return true;
    return Boolean((v.didWell || v.nextAction) && v.adherence);
  }
  function computeReviewInsights(records, { scope = 'all' } = {}) {
    const sorted = M.sortRecords((records || []).map(r => M.normalize(r)));
    let filtered = sorted;
    if (scope === 'rated') filtered = sorted.filter(r => ['Good Win', 'Good Loss', 'Bad Win', 'Bad Loss'].includes(r.values?.quality));
    else if (scope === 'recent10') filtered = sorted.slice(0, 10);
    else if (scope === 'recent20') filtered = sorted.slice(0, 20);

    const qualityBreakdown = { 'Good Win': 0, 'Good Loss': 0, 'Bad Win': 0, 'Bad Loss': 0 };
    let reviewedCount = 0, pendingCount = 0, needsInfoCount = 0, unreviewedCount = 0;
    let ratedCount = 0, goodCount = 0, badCount = 0;
    let adherenceCount = 0, followedCount = 0;
    let knownRCount = 0, totalR = 0;
    const strengthMap = new Map(), mistakeMap = new Map(), modelMap = new Map(), signalMap = new Map(), execMap = new Map(), alignMap = new Map();
    for (const m of PLAIN_ENTRY_MODELS) modelMap.set(m.value, { key: m.value, label: m.label, short: m.short, count: 0, ratedCount: 0, goodCount: 0, knownRCount: 0, totalR: 0 });
    for (const [k, label] of [['full', '3 个核心信号全齐（扫流动性 + 好信号 K + 后续 K 强）'], ['partial', '满足 1–2 个信号'], ['none', '未标注信号']]) signalMap.set(k, { key: k, label, count: 0, ratedCount: 0, goodCount: 0, knownRCount: 0, totalR: 0 });
    for (const ex of PLAIN_EXECUTIONS) execMap.set(ex.value, { key: ex.value, label: ex.label, count: 0, ratedCount: 0, goodCount: 0, knownRCount: 0, totalR: 0 });
    execMap.set('未标注', { key: '未标注', label: '未标注下单方式', count: 0, ratedCount: 0, goodCount: 0, knownRCount: 0, totalR: 0 });
    for (const [k, label] of [['trend_aligned', '顺大周期趋势'], ['trend_counter', '逆大周期 / 震荡'], ['zone_aligned', '顺区间（折价做多 / 溢价做空）'], ['zone_counter', '逆区间（溢价做多 / 折价做空）']]) {
      alignMap.set(k, { key: k, label, count: 0, ratedCount: 0, goodCount: 0, knownRCount: 0, totalR: 0 });
    }
    let alignmentUntaggedCount = 0;
    const nextActions = [];

    for (const r of filtered) {
      const v = r.values || {}, s = M.summary(r), account = s.research?.account || {};
      const actualR = account.netR ?? account.afterFeesR ?? s.cost?.net ?? s.cost?.beforeFunding ?? M.n(v.actualR);
      const hasR = actualR !== null && actualR !== undefined && Number.isFinite(actualR);
      const symbol = v.symbol === 'other' ? (v.customSymbol || '其他') : (v.symbol || v.instrument || '未命名');
      const info = { tradeId: r.tradeId, symbol, direction: v.direction || '', entryTime: v.entryTime || '', quality: v.quality || '', actualR: hasR ? actualR : null };

      if (isTradeReviewed(r)) reviewedCount++;
      else pendingCount++;
      const st = tradeReviewState(r);
      if (st === 'needs_info') needsInfoCount++;
      else if (st === 'unreviewed') unreviewedCount++;

      if (hasR) { knownRCount++; totalR += actualR; }
      if (Object.hasOwn(qualityBreakdown, v.quality)) {
        qualityBreakdown[v.quality]++;
        ratedCount++;
        if (v.quality === 'Good Win' || v.quality === 'Good Loss') goodCount++;
        else badCount++;
      }
      if (['Followed Plan', 'Deviation', 'Unplanned'].includes(v.adherence)) {
        adherenceCount++;
        if (v.adherence === 'Followed Plan') followedCount++;
      }

      const strengths = [...new Set(splitTokens(v.didWell, /[；;、+\n]+/).filter(x => !['无', '未记录', '无明显', 'none', 'None'].includes(x)))];
      for (const label of strengths) {
        const entry = strengthMap.get(label) || { label, count: 0, trades: [] };
        entry.count++;
        entry.trades.push(info);
        strengthMap.set(label, entry);
      }

      const mistakes = [...new Set(plainMistakeList(v.mistake))];
      const psychs = [...new Set((Array.isArray(v.psychology) ? v.psychology : []).filter(x => x && x !== '无明显心理干扰'))];
      const combinedIssues = [
        ...mistakes.map(label => ({ label, kind: 'mistake' })),
        ...psychs.filter(label => !mistakes.includes(label)).map(label => ({ label, kind: 'psychology' }))
      ];
      for (const issue of combinedIssues) {
        const entry = mistakeMap.get(issue.label) || { label: issue.label, kind: issue.kind, count: 0, knownRCount: 0, totalR: 0, trades: [] };
        entry.count++;
        if (hasR) { entry.knownRCount++; entry.totalR += actualR; }
        entry.trades.push(info);
        mistakeMap.set(issue.label, entry);
      }

      for (const key of bucketEntryModel(r)) {
        const row = modelMap.get(key) || { key, label: '未标注框架', short: '未标注', count: 0, ratedCount: 0, goodCount: 0, knownRCount: 0, totalR: 0 };
        row.count++;
        if (Object.hasOwn(qualityBreakdown, v.quality)) {
          row.ratedCount++;
          if (v.quality === 'Good Win' || v.quality === 'Good Loss') row.goodCount++;
        }
        if (hasR) { row.knownRCount++; row.totalR += actualR; }
        modelMap.set(key, row);
      }

      const sigKey = bucketSignalCompleteness(r), sigRow = signalMap.get(sigKey);
      sigRow.count++;
      if (Object.hasOwn(qualityBreakdown, v.quality)) {
        sigRow.ratedCount++;
        if (v.quality === 'Good Win' || v.quality === 'Good Loss') sigRow.goodCount++;
      }
      if (hasR) { sigRow.knownRCount++; sigRow.totalR += actualR; }

      for (const exKey of bucketExecutionMethods(r)) {
        const exRow = execMap.get(exKey);
        exRow.count++;
        if (Object.hasOwn(qualityBreakdown, v.quality)) {
          exRow.ratedCount++;
          if (v.quality === 'Good Win' || v.quality === 'Good Loss') exRow.goodCount++;
        }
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
        if (Object.hasOwn(qualityBreakdown, v.quality)) {
          aRow.ratedCount++;
          if (v.quality === 'Good Win' || v.quality === 'Good Loss') aRow.goodCount++;
        }
        if (hasR) { aRow.knownRCount++; aRow.totalR += actualR; }
      }

      const nextText = String(v.nextAction || '').trim();
      if (nextText) nextActions.push({ ...info, text: nextText });
    }

    const finalizeStats = map => [...map.values()].map(row => ({
      ...row,
      goodRate: row.ratedCount ? row.goodCount / row.ratedCount : null,
      avgR: row.knownRCount ? row.totalR / row.knownRCount : null
    }));
    const topStrengths = [...strengthMap.values()].sort((a, b) => b.count - a.count);
    const topMistakes = [...mistakeMap.values()].sort((a, b) => b.count - a.count || a.totalR - b.totalR);

    return {
      scope,
      total: filtered.length,
      reviewedCount,
      pendingCount,
      needsInfoCount,
      unreviewedCount,
      ratedCount,
      goodCount,
      badCount,
      goodRate: ratedCount ? goodCount / ratedCount : null,
      qualityBreakdown,
      adherenceCount,
      followedCount,
      adherenceRate: adherenceCount ? followedCount / adherenceCount : null,
      knownRCount,
      totalR: knownRCount ? totalR : null,
      avgR: knownRCount ? totalR / knownRCount : null,
      topStrengths,
      topMistakes,
      entryModelStats: finalizeStats(modelMap),
      signalStats: finalizeStats(signalMap),
      executionStats: finalizeStats(execMap),
      alignmentStats: finalizeStats(alignMap),
      alignmentUntaggedCount,
      nextActions
    };
  }

  function formatTradeFactsLines(r) {
    const v = r.values || {}, s = M.summary(r), a = s.research?.actual || {}, c = s.research?.account || {};
    const actualR = c.netR ?? c.afterFeesR ?? s.cost?.net ?? s.cost?.beforeFunding ?? M.n(v.actualR);
    const sym = v.symbol === 'other' ? (v.customSymbol || '其他') : (v.symbol || v.instrument || '未命名');
    const dir = v.direction === 'Long' ? '做多 Long' : v.direction === 'Short' ? '做空 Short' : '未记录';
    const biasTf = v.biasTF?.join('/') || '未选', execTf = v.executionTF?.join('/') || '未选';
    const selectedModels = M.entrySelections(r, 'reviewModels');
    const isSingleTf = selectedModels.includes('Single TF') && !selectedModels.includes('HTF POI');
    const frameworks = selectedModels.map(x => PLAIN_MODEL_DISPLAY[x] || x).join(' + ') || '未选';
    const singleTf = execTf !== '未选' ? execTf : biasTf;
    const trend = BIAS_DISPLAY[v.htfBias] || '未记录';
    const zones = (v.poi || []).filter(x => ZONE_DISPLAY[x]).map(x => ZONE_DISPLAY[x]).join(' + ') || '未选';
    const locations = (v.entryLocation || []).map(x => PLAIN_LOCATION_DISPLAY[x] || x).join(' + ') || '未选';
    const signals = M.entrySelections(r, 'entryConditions').map(x => PLAIN_SIGNAL_DISPLAY[x] || x).join(' + ') || '未选';
    const methods = M.entrySelections(r, 'entryMethods').map(x => PLAIN_EXECUTION_DISPLAY[x] || x).join(' + ') || '未选';
    const targetRR = s.risk?.targets?.[0]?.actual;
    const eventStats = M.eventStats(r);
    const hasOpening = !M.noFill(v) && Boolean(v.entryTime);
    const opLines = [];
    if (hasOpening) {
      opLines.push(`  - 操作1（开仓）: ${M.displayTime(v.entryTime)} @ ${M.str(v.entry)} 数量 ${M.str(v.quantity)}`);
    }
    (r.events || []).forEach((e, i) => {
      const st = eventStats[i];
      const opNo = i + (hasOpening ? 2 : 1);
      const kindText = e.kind === 'add' ? '加仓' : e.kind === 'adjust' ? '调整止损' : e.kind === 'warning' ? '风险备注' : (st?.valid && st.remaining === 0 ? '最终清仓' : '减仓/退出');
      const remText = st?.valid ? `（剩余 ${st.remaining}）` : '';
      opLines.push(`  - 操作${opNo}（${kindText}）: ${M.displayTime(e.executionTime)} @ ${e.price || '未知'} 数量 ${e.quantity || '未知'}${remText} ${e.reason || ''} ${e.note || ''}`.trim());
    });
    return [
      `- 交易：${sym} · ${dir}（${v.status || '未知状态'}）`,
      `- 时间：${M.displayTime(v.entryTime)} → ${v.exitTime ? M.displayTime(v.exitTime) : '未平仓/未知'}`,
      `- 分析方式：${frameworks}`,
      ...(isSingleTf ? [
        `- 【单一周期 · 趋势与关键位置】周期 ${singleTf} ｜ 趋势背景：${trend} ｜ 价格区间：${zones} ｜ 关键位置：${locations}`,
        `- 【单一周期 · 盘面情况描述】${v.originalPlan || '无'}`,
        `- 【单一周期 · 盘面反应与触发】周期 ${singleTf} ｜ 盘面反应：${signals}`,
        `- 【单一周期 · 反应补充描述】${v.logicNotes || '无'}`
      ] : [
        `- 【大周期分析】周期 ${biasTf} ｜ 趋势背景：${trend} ｜ 价格区间：${zones} ｜ 关键位置：${locations}`,
        `- 【大周期情况描述】${v.originalPlan || '无'}`,
        `- 【小周期反应】周期 ${execTf} ｜ 盘面反应：${signals}`,
        `- 【小周期情况描述】${v.logicNotes || '无'}`
      ]),
      `- 【入场与风控计划】下单方式：${methods} ｜ 入场 ${M.str(v.entry)} ｜ 原始 SL ${M.str(v.initialSL)} ｜ 原始 TP ${M.str(v.initialTP)} ｜ 实际出场 ${M.str(v.exit)}`,
      `- 风险与结果：目标盈亏比 ${targetRR ? M.displayNumber(targetRR) + 'R' : '未确认'} ｜ 实际净 R ${actualR !== null && actualR !== undefined ? M.displayNumber(actualR) + 'R' : '未知'} ｜ 最高浮盈/浮亏 ${M.metricDisplayText(a.mfe)} / ${M.metricDisplayText(a.mae)}`,
      `- 入场理由 / 计划补充：${v.thesis || '无'}`,
      ...(opLines.length ? ['- 完整操作与持仓管理：\n' + opLines.join('\n')] : [])
    ];
  }

  function buildAiContextPrompt(catalog = [], rulesText = DEFAULT_AI_RULES) {
    const insights = computeReviewInsights(catalog);
    const recentMistakes = insights.topMistakes.slice(0, 3).map(m => `${m.label}(${m.count}次)`).join('、') || '暂无';
    const recentActions = insights.nextActions.slice(0, 3).map(x => x.text).join('；') || '暂无';
    return [
      '请担任我的交易复盘教练，按自上而下的 ICT 思路帮我复盘。以下是我固定不变的交易规则、近期错题本画像和回复格式要求（后续每次我只发单笔交易记录与 K 线截图，不再重复这段大背景）：',
      '',
      '## 1. 我的交易规则与好坏评判标准',
      rulesText || DEFAULT_AI_RULES,
      '',
      '## 2. 我的近期复盘画像（自动汇总自错题本）',
      `- 历史好交易占比：${insights.goodRate === null ? '待累计' : M.displayNumber(insights.goodRate * 100) + '%'}（已评 ${insights.ratedCount} 笔）`,
      `- 最常踩的坑：${recentMistakes}`,
      `- 近期约定改进动作：${recentActions}`,
      '',
      '## 3. 后续每笔交易的固定回复格式',
      '① 先拆解判断链：趋势背景与折价/溢价区是否合理 → 盘面反应是否充分 → 入场与加减仓/风控执行是否到位；如果缺少关键背景，先问我 1–2 个问题再定级；',
      '② 给出简洁的教练点评（直接指出哪步做得好、哪里踩了坑）+ 一段方便我存 Google 文档的简短复盘记录；',
      '③ 在回复最末尾附带下面这段标准 JSON 块，方便我一键粘回复盘网页：',
      '```json',
      '{"adherence":"Followed Plan 或 Deviation 或 Unplanned","quality":"Good Win 或 Good Loss 或 Bad Win 或 Bad Loss 或 N/A","summary":"一句核心点评","didWell":"优点1；优点2","mistake":"踩坑1 + 踩坑2（没有就写 None）","psychology":["无明显心理干扰"],"cause":"简短经过","nextAction":"下次只改一件事"}',
      '```',
      '',
      '收到后请先回复“已记住规则与格式，请发第一笔交易”，之后我每次只发单笔交易记录与截图。'
    ].join('\n');
  }

  function buildAiTradePrompt(record) {
    const r = M.normalize(record), v = r.values || {};
    const selfNotes = [
      v.adherence ? `- 是否按计划：${ADHERENCE_DISPLAY[v.adherence] || v.adherence}` : '',
      v.quality ? `- 初步评级：${QUALITY_DISPLAY[v.quality] || v.quality}` : '',
      v.didWell ? `- 做得好的地方：${v.didWell}` : '',
      v.mistake ? `- 踩的坑：${plainMistakeText(v.mistake)}` : '',
      Array.isArray(v.psychology) && v.psychology.length ? `- 心态标签：${v.psychology.join(' + ')}` : '',
      v.cause ? `- 具体经过：${v.cause}` : '',
      v.nextAction ? `- 下次只改一件事：${v.nextAction}` : ''
    ].filter(Boolean);
    return [
      '请按我们约定的规则与格式，结合我附上的 K 线截图点评这一笔交易：',
      '',
      ...formatTradeFactsLines(r),
      ...(selfNotes.length ? ['', '### 我的初步复盘（供对照核查）', ...selfNotes] : []),
      '',
      '（请在末尾附带约定的 ```json 评价块，方便我一键回填到复盘网页）'
    ].join('\n');
  }

  function buildAiPrompt(record, catalog = [], rulesText = DEFAULT_AI_RULES) {
    const r = M.normalize(record);
    const insights = computeReviewInsights(catalog.length ? catalog : [r]);
    const recentMistakes = insights.topMistakes.slice(0, 3).map(m => `${m.label}(${m.count}次)`).join('、') || '暂无';
    const recentActions = insights.nextActions.slice(0, 3).map(x => x.text).join('；') || '暂无';

    return [
      '请担任我的交易复盘教练，按自上而下的 ICT 思路，结合以下 3 层背景与我附上的 K 线截图点评这笔交易：',
      '',
      '## 1. 我的交易规则与好坏评判标准',
      rulesText || DEFAULT_AI_RULES,
      '',
      '## 2. 我的近期复盘画像（自动汇总自错题本）',
      `- 历史好交易占比：${insights.goodRate === null ? '待累计' : M.displayNumber(insights.goodRate * 100) + '%'}（已评 ${insights.ratedCount} 笔）`,
      `- 最常踩的坑：${recentMistakes}`,
      `- 近期约定改进动作：${recentActions}`,
      '',
      '## 3. 本笔交易记录（先看技术分析，再看入场与结果）',
      ...formatTradeFactsLines(r),
      '',
      '## 4. 请你按以下格式回复',
      '① 先拆解判断链：大周期背景与折价/溢价区是否合理 → 小周期反应是否充分 → 入场与风控执行是否到位；如果缺少关键背景，先问我 1–2 个问题再定级；',
      '② 给出简洁的教练点评（直接指出哪步做得好、哪里踩了坑）+ 一段方便我存 Google 文档的简短复盘记录；',
      '③ 在回复最末尾附带下面这段标准 JSON 块，方便我一键粘回复盘网页：',
      '```json',
      '{"adherence":"Followed Plan 或 Deviation 或 Unplanned","quality":"Good Win 或 Good Loss 或 Bad Win 或 Bad Loss 或 N/A","summary":"一句核心点评","didWell":"优点1；优点2","mistake":"踩坑1 + 踩坑2（没有就写 None）","psychology":["无明显心理干扰"],"cause":"简短经过","nextAction":"下次只改一件事"}',
      '```'
    ].join('\n');
  }

  function parseAiEvaluation(rawText) {
    const text = String(rawText || '').trim();
    if (!text) throw Error('请先粘贴 AI 的评价内容。');
    const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
    let candidate = fenced ? fenced[1].trim() : '';
    if (!candidate) {
      const start = text.indexOf('{'), end = text.lastIndexOf('}');
      if (start >= 0 && end > start) candidate = text.slice(start, end + 1);
    }
    if (!candidate) throw Error('未在粘贴内容中找到 JSON 评价块（```json { ... } ```）。');
    let parsed;
    try { parsed = JSON.parse(candidate); } catch (e) { throw Error('JSON 格式有误，请检查是否完整复制了 { ... } 评价块。'); }
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw Error('评价内容必须是 JSON 对象。');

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
      'N/A': 'N/A', '不适用': 'N/A'
    };

    const out = {};
    if (parsed.adherence !== undefined) {
      const val = adherenceMap[String(parsed.adherence).trim()];
      if (val) out.adherence = val;
    }
    if (parsed.quality !== undefined) {
      const val = qualityMap[String(parsed.quality).trim()];
      if (val) out.quality = val;
    }
    if (parsed.didWell !== undefined) {
      out.didWell = Array.isArray(parsed.didWell) ? parsed.didWell.map(x => String(x).trim()).filter(Boolean).join('；') : String(parsed.didWell || '').trim();
    }
    if (parsed.mistake !== undefined) {
      const rawArr = Array.isArray(parsed.mistake) ? parsed.mistake : splitTokens(parsed.mistake, /\s*\+\s*|[；;、,]+/);
      const cleaned = rawArr.map(x => String(x).trim()).filter(Boolean);
      if (!cleaned.length || (cleaned.length === 1 && ['None', '无', '无明显问题', '确认无主要问题'].includes(cleaned[0]))) out.mistake = 'None';
      else out.mistake = cleaned.filter(x => !['None', '无', '无明显问题'].includes(x)).map(x => LEGACY_MISTAKE_MAP[x] || x).join(' + ');
    }
    if (parsed.psychology !== undefined) {
      const arr = Array.isArray(parsed.psychology) ? parsed.psychology : splitTokens(parsed.psychology, /[；;、+,，]+/);
      out.psychology = arr.map(x => String(x).trim()).filter(Boolean);
      if (out.psychology.includes('无明显心理干扰') && out.psychology.length > 1) out.psychology = ['无明显心理干扰'];
    }
    if (parsed.cause !== undefined) out.cause = String(parsed.cause || '').trim();
    if (parsed.nextAction !== undefined) out.nextAction = String(parsed.nextAction || '').trim();
    if (parsed.qualityBasis !== undefined) out.qualityBasis = String(parsed.qualityBasis || '').trim();
    const rawSummary = parsed.summary ?? parsed.comment ?? parsed.review;
    if (rawSummary !== undefined && String(rawSummary || '').trim()) {
      out.summary = String(rawSummary).trim().slice(0, 600);
    } else if (fenced) {
      const prose = text.replace(fenced[0], '').trim();
      if (prose) out.summary = prose.slice(0, 600);
    }
    return out;
  }

  M.DEFAULT_AI_RULES = DEFAULT_AI_RULES;
  M.isTradeReviewed = isTradeReviewed;
  M.buildAiContextPrompt = buildAiContextPrompt;
  M.buildAiTradePrompt = buildAiTradePrompt;
  M.buildAiPrompt = buildAiPrompt;
  M.parseAiEvaluation = parseAiEvaluation;
  M.compactHistory = compactHistory;
  M.issueLevel = issueLevel;
  M.computeReviewInsights = computeReviewInsights;
  if (typeof module === 'object' && module.exports) module.exports = M;
  else root.ReviewTemplate = M;
  if (typeof document === 'undefined') return;

  const form = document.getElementById('review-form');
  if (!form) return;
  const KEY = 'tr-review-template-draft-v2', OLD_KEY = 'tr-review-template-draft-v1', HISTORY = 'tr-review-template-history-v2', REVIEWS = 'tr-review-template-records-v2';
  const CUSTOM_TAGS_KEY = 'tr-review-custom-tags-v1', AI_RULES_KEY = 'tr-review-rules-v1';
  const byId = id => document.getElementById(id);
  const el = (tag, cls, value) => { const n = document.createElement(tag); if (cls) n.className = cls; if (value !== undefined) n.textContent = value; return n; };
  const stamp = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' }).format(new Date());
  const shortTime = () => stamp().slice(11, 19);
  const asValue = v => v === null || v === undefined ? '' : String(v);
  const options = o => (o || []).map(x => Array.isArray(x) ? x : [x, x]);
  const fieldLabels = { symbol: '品种', customSymbol: '具体合约代码', instrument: '行情合约', exchange: '交易所', instrumentType: '品种类型', status: '交易状态', direction: '方向', entryTime: '实际开仓时间', exitTime: '最终清仓时间', entry: '实际 Entry', plannedEntry: '计划 Entry', initialSL: '原始 SL', initialTP: '原始 TP', slEvidence: 'SL 证据', entryComposition: '入场构成', quantity: '首单初始数量', quantityUnit: '数量单位', riskAmount: '手填风险金额', minRR: '最低 RR', planTiming: '计划记录时点', planNotes: '计划补充', htfBias: '方向倾向', poi: 'POI 类型', orderType: '实际下单方式', reviewModel: '策略模型', thesis: '交易逻辑', actualR: '已记录实际 R', rBasis: '已记录 R 成本口径', fees: '成交费现金流 USDT', funding: '资金费现金流 USDT', adherence: '执行遵循', shouldTake: '该不该做', quality: '人工评级', mistake: '实际规则问题', cause: '问题经过', didWell: '做得好的', nextAction: '下次只改一件事', managementNotes: '管理补充', strategyExitTime: '策略退出时间', mfe: '旧版手填 MFE', mae: '旧版手填 MAE', equityPeakR: '旧版手填收益峰值' };
  Object.assign(M.labelMap, fieldLabels);

  let record = M.normalize({ version: 2, values: {} }), timer, mode = 'edit', viewScope = 'simple', summaryScope = 'all', generatedAt = '', pendingAction = null, fullCard = false;
  let drawerStatus = 'all', drawerSearch = '', drawerLimit = 20, drawerOpen = false;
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
  function loadAiRules() {
    try { const s = localStorage.getItem(AI_RULES_KEY); return s && s.trim() ? s : DEFAULT_AI_RULES; } catch (e) { return DEFAULT_AI_RULES; }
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
  mount('risk-fields',M.FIELDS.risk.filter(f=>f.name!=='originalPlan'));
  mount('htf-notes-field',M.FIELDS.risk.filter(f=>f.name==='originalPlan').map(f=>({...f,label:'大周期情况描述（可选）'})));
  mount('ltf-notes-field',M.FIELDS.logic.filter(f=>f.name==='logicNotes').map(f=>({...f,label:'小周期情况描述（可选）'})));
  mount('strategy-fields',M.FIELDS.logic.filter(f=>f.name==='reviewModels').map(f=>({...f,label:'分析方式（单选）',options:[['HTF POI','大小周期联动'],['Single TF','只看单一周期'],['直接小周期做','直接小周期做'],['Other','其他 / 临时试单']]})));
  mount('entry-location-fields',M.FIELDS.logic.filter(f=>f.name==='entryLocation').map(f=>({...f,label:'关键位置（选填，可多选）',options:[['前高/前低','前高 / 前低'],['OB','订单块 OB'],['FVG','缺口 FVG / IMB'],['OTE','OTE 回调区'],['其他关键位','其他关键位']]})));
  mount('logic-basic-fields',M.FIELDS.logic.filter(f=>f.name==='entryMethods').map(f=>({...f,label:'怎么下单进场的？',options:[['Reaction + Pullback','回调挂限价单'],['主动跟价入场','直接市价进'],['Direct POI Entry','到位提前挂单']]})));
  mount('reference-model-fields',M.FIELDS.logic.filter(f=>f.name==='reviewModels').map(f=>({...f,label:'历史 / 通用模型标签',options:f.options.filter(([key])=>!['HTF POI','Single TF','直接小周期做','Other'].includes(key))})));
  mount('entry-condition-fields',M.FIELDS.logic.filter(f=>f.name==='entryConditions').map(f=>({...f,label:'盘面反应 / 信号（勾选实际看到的）',options:[['Sweep','扫了流动性'],['Reaction','出现好信号 K'],['Displacement','后续 K 线够强'],['Structure','小周期结构转强']]})));
  mount('legacy-entry-fields',M.FIELDS.logic.filter(f=>f.name==='entryModel'));
  mount('timeframe-fields',M.FIELDS.logic.filter(f=>['biasTF','poiTF','executionTF'].includes(f.name)));
  mount('logic-advanced-fields',M.FIELDS.logic.filter(f=>!['entryModel','entryLocation','entryMethods','reviewModels','entryConditions','biasTF','poiTF','executionTF','logicNotes'].includes(f.name)));
  mount('management-fields',M.FIELDS.management);
  mount('result-basic-fields',M.FIELDS.result.filter(f=>f.name!=='costNotes'));
  mount('result-advanced-fields',M.FIELDS.result.filter(f=>f.name==='costNotes'));
  mount('psychology-fields',M.FIELDS.review.filter(f=>f.name==='psychology').map(f=>({...f,label:'心态干扰（有就点，没有就不选）'})));
  mount('review-fields',M.FIELDS.review.filter(f=>f.name!=='psychology'));

  // Enhance mounted plain-Chinese cards & dropdown labels without breaking VM mount test.
  for (const card of byId('strategy-fields').querySelectorAll('label')) {
    const input = card.querySelector('input'), span = card.querySelector('span');
    const info = PLAIN_ENTRY_MODELS.find(x => x.value === input?.value);
    if (info && span) span.replaceChildren(el('strong', '', info.label), el('small', '', info.summary));
  }
  for (const card of byId('logic-basic-fields').querySelectorAll('label')) {
    const input = card.querySelector('input'), span = card.querySelector('span');
    const info = PLAIN_EXECUTIONS.find(x => x.value === input?.value);
    if (info && span) span.replaceChildren(el('strong', '', info.label), el('small', '', info.summary));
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

  function syncTimeframeControls(v) {
    const biasSel = byId('tf-bias-select'), execSel = byId('tf-exec-select');
    if (biasSel) {
      const bVal = Array.isArray(v.biasTF) && v.biasTF.length ? v.biasTF[0] : '';
      if (bVal && ![...biasSel.options].some(o => o.value === bVal)) biasSel.append(new Option(bVal, bVal));
      biasSel.value = bVal;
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
  }

  for (const [selId, fieldName] of [['tf-bias-select', 'biasTF'], ['tf-exec-select', 'executionTF']]) {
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
    const hasHtfData = hasBias || Boolean(v.htfBias) || hasZone || (Array.isArray(v.entryLocation) && v.entryLocation.length > 0) || Boolean(v.originalPlan);
    const hasLtfData = (Array.isArray(v.executionTF) && v.executionTF.length > 0) || M.entrySelections(r, 'entryConditions').length > 0 || Boolean(v.logicNotes);
    if (byId('htf-analysis-card')) byId('htf-analysis-card').hidden = (onlyLtf || onlyOther) && !hasHtfData;
    if (byId('ltf-analysis-card')) byId('ltf-analysis-card').hidden = onlyOther && !hasLtfData;
    if (byId('tf-bias-wrap')) byId('tf-bias-wrap').hidden = onlySingle && !hasBias;
    if (byId('htf-card-title')) byId('htf-card-title').textContent = onlySingle ? '单一周期 · 趋势与关键位置' : '大周期分析（定方向 & 定区域）';
    if (byId('ltf-card-title')) byId('ltf-card-title').textContent = onlySingle ? '单一周期 · 盘面反应与触发' : '小周期反应（看价格到了位置怎么走）';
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
      labelEl.textContent = sym ? [sym, dir, dt].filter(Boolean).join(' · ') : (catalog.length ? '选择一笔交易（共 ' + catalog.length + ' 笔）' : '正在读取交易…');
    }
    if (byId('prev-trade')) byId('prev-trade').disabled = !sorted.length;
    if (byId('next-unreviewed')) byId('next-unreviewed').disabled = !sorted.length;
  }

  function filteredCatalog() {
    const symbol = byId('filter-symbol')?.value || '', direction = byId('filter-direction')?.value || '', review = byId('filter-review')?.value || '', date = byId('filter-date')?.value || '';
    const q = drawerSearch.trim().toLowerCase();
    return M.sortRecords(catalog).filter(r => {
      const v = r.values || {};
      if (symbol && v.symbol !== symbol) return false;
      if (direction && v.direction !== direction) return false;
      if (date && !v.entryTime?.startsWith(date)) return false;
      if (review && ![reviewStatus(r), v.status].includes(review)) return false;
      if (drawerStatus === 'pending' && isTradeReviewed(r)) return false;
      if (drawerStatus === 'reviewed' && !isTradeReviewed(r)) return false;
      if (drawerStatus === 'open' && v.status !== 'open') return false;
      if (q) {
        const dirCN = v.direction === 'Long' ? '做多 long' : v.direction === 'Short' ? '做空 short' : '';
        const haystack = [v.symbol, v.customSymbol, v.instrument, dirCN, v.entryTime, r.tradeId, v.thesis, v.nextAction, QUALITY_DISPLAY[v.quality]].join(' ').toLowerCase();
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
      listEl.append(el('p', 'empty-state', catalog.length ? '没有符合筛选条件的交易，换个关键词试试。' : '正在读取交易…'));
    } else {
      for (const r of visible) {
        const v = r.values || {}, net = tradeNetR(r), sym = (v.symbol === 'other' ? v.customSymbol : v.symbol) || v.instrument || '未命名';
        const btn = el('button', 'trade-item' + (r.tradeId === record.tradeId ? ' is-active' : ''));
        btn.type = 'button'; btn.setAttribute('role', 'option'); btn.setAttribute('aria-selected', String(r.tradeId === record.tradeId));
        const left = el('div', 'trade-item-main');
        const dirText = v.direction === 'Long' ? '做多' : v.direction === 'Short' ? '做空' : '';
        left.append(el('strong', '', [sym, dirText].filter(Boolean).join(' · ')), el('small', '', (v.entryTime || '时间未知').replace('T', ' ').slice(0, 16)));
        const right = el('div', 'trade-item-side');
        const tagText = v.status === 'open' ? '持仓中' : v.quality ? (QUALITY_DISPLAY[v.quality] || v.quality) : isTradeReviewed(r) ? '已复盘' : '待复盘';
        const tagClass = v.quality ? 'q-' + v.quality.replace(/[^A-Za-z]/g, '').toLowerCase() : isTradeReviewed(r) ? 'is-reviewed' : 'is-pending';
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
    record = M.normalize(next); record.values.tradeId = record.tradeId;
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
    if (expandedTradeId !== record.tradeId) { expandedTradeId = record.tradeId; setViewScope(viewScope); }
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
        for (const def of defs) { const field = definitionField(def, true); (name === 'events' && !mainNames.includes(def.name) ? extraBody : basics).append(field); }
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
        }
        row.querySelectorAll('[data-row-field]').forEach(c => setControl(c, data[c.dataset.rowField])); box.append(row);
        if (name !== 'events') row.querySelectorAll('[data-row-field]').forEach(c => { if (['time', 'entry', 'quantity', 'evidence'].includes(c.dataset.rowField)) readonlyField(c); });
        if (name === 'events') {
          const facts = el('p', 'execution-facts', data.kind === 'warning' ? '风险判断（非成交）' : time(data.executionTime) + ' · ' + (data.kind === 'add' ? '加仓' : data.kind === 'adjust' ? '调整止损' : '减仓 / 退出') + ' ' + qty(data.quantity) + ' @ ' + price(data.price)); header.after(facts);
          if (data.fillBillIds?.length) { const source = el('details', 'extras research-only'), pre = el('pre', 'json-preview', JSON.stringify((record.provenance.fills || []).filter(f => data.fillBillIds.includes(f.billId)), null, 2)); source.append(el('summary', '', '底层成交 · ' + data.fillBillIds.length + ' 笔'), pre); row.append(source); }
          row.querySelectorAll('[data-row-field]').forEach(c => { if (['kind', 'executionTime', 'signalTime', 'price', 'quantity', 'recordedRemaining', 'newSL', 'candleSource'].includes(c.dataset.rowField)) readonlyField(c); });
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
      reviews[record.tradeId] = { schema: 'trade-review', version: 2, tradeId: record.tradeId, values: Object.fromEntries(['tradeId', ...E.SUBJECTIVE].filter(k => record.values[k] !== undefined).map(k => [k, record.values[k]])), targets: record.targets, riskLegs: record.riskLegs.map(l => ({ id: l.id, sl: l.sl, evidence: l.evidence, note: l.note, userEditedKeys: l.userEditedKeys })), events: record.events.map(e => ({ id: e.id, kind: e.kind, fillBillIds: e.fillBillIds, userEditedKeys: e.userEditedKeys, ...Object.fromEntries(E.EVENT_NOTES.filter(k => e[k] !== undefined).map(k => [k, e[k]])) })), extensions: { removedRows: record.extensions.removedRows || [], ...(record.extensions.aiReview ? { aiReview: record.extensions.aiReview } : {}) }, provenance: { subjectivePatch: true, userEditedKeys: record.provenance.userEditedKeys || [], poiSelection: record.provenance.poiSelection }, updatedAt: record.updatedAt };
      localStorage.setItem(REVIEWS, JSON.stringify(reviews));
      const idx = catalogIndex.get(record.tradeId);
      if (idx !== undefined) catalog[idx] = E.mergeRecord(reviews[record.tradeId], catalog[idx]);
      updateTradeNav();
      const savedAt = shortTime();
      byId('draft-status').textContent = '已自动保存 · ' + savedAt + ' · 当前浏览器';
      const footerSave = byId('footer-save-status');
      if (footerSave) footerSave.textContent = record.values.reviewState === 'reviewed' ? '已保存 · ' + savedAt + ' · 已复盘' : '已自动保存 · ' + savedAt;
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
  function meaningful(r) { return Object.entries(r.values).some(([k, v]) => k !== 'tradeId' && v !== '' && v !== null && v !== undefined && (!Array.isArray(v) || v.length)) || r.events.length || r.targets.length || r.riskLegs.length || Object.keys(r.research).length; }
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
    titleWrap.append(el('h2', '', '复盘小结与错题本'), el('p', 'hint', '自动汇总所有已评和已复盘交易。点下方任意标签可直接跳回该笔修改或补全。'));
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
      box.append(el('p', 'empty-state', '正在读取交易记录，或当前暂无交易。'));
      return;
    }
    const stats = computeReviewInsights(catalog, { scope: summaryScope });

    const kpis = el('div', 'summary-kpis');
    const goodPct = stats.goodRate === null ? '待评级' : fmt(stats.goodRate * 100) + '%';
    const adhPct = stats.adherenceRate === null ? '暂未记录' : fmt(stats.adherenceRate * 100) + '%';
    const totalRText = stats.totalR === null ? '未知' : (stats.totalR > 0 ? '+' : '') + fmt(stats.totalR) + 'R';
    for (const [title, val, sub, cls] of [
      ['好交易占比', goodPct, '好交易 ' + stats.goodCount + ' 笔 · 坏交易 ' + stats.badCount + ' 笔', stats.goodRate !== null ? 'is-accent' : ''],
      ['复盘进度', stats.reviewedCount + ' / ' + stats.total, '已评 / 已复盘 ' + stats.reviewedCount + ' 笔 · 待复盘 ' + stats.pendingCount + ' 笔', ''],
      ['按计划执行', adhPct, stats.adherenceCount ? ('完全按计划 ' + stats.followedCount + ' / ' + stats.adherenceCount + ' 笔') : '写复盘时点选“是否按计划”即可统计', ''],
      ['已知净 R 合计', totalRText, '基于 ' + stats.knownRCount + ' 笔已知成本交易' + (stats.avgR !== null ? '（均 ' + (stats.avgR > 0 ? '+' : '') + fmt(stats.avgR) + 'R）' : ''), stats.totalR > 0 ? 'is-win' : stats.totalR < 0 ? 'is-loss' : '']
    ]) {
      const card = el('div', 'summary-kpi-card');
      card.append(el('span', 'kpi-label', title), el('strong', 'kpi-value ' + cls, val), el('small', 'kpi-sub', sub));
      kpis.append(card);
    }
    box.append(kpis);

    // 4-quadrant quality breakdown bar
    if (stats.ratedCount > 0) {
      const qPanel = el('section', 'summary-panel quadrant-panel');
      qPanel.append(el('h3', '', '好 / 坏交易分布（共 ' + stats.ratedCount + ' 笔已评级）'));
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
    badCol.append(el('h3', '', '错题本 · 最常踩的坑（重点盯防）'));
    if (!stats.topMistakes.length) {
      badCol.append(el('p', 'empty-state', '暂未记录踩坑标签或心态干扰。遇到亏单或乱动单时点选“踩的坑”，这里会帮你抓出重复毛病。'));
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

    // Clean, zero-scrollbar metric-row comparison cards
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
        line.append(metrics);
        list.append(line);
      }
      sec.append(list);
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
      const firstTag = c.modifiedBeforeFirstSeen ? '曾改' : '初版';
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
        for (const [idx, item] of slItems.entries()) {
          const badge = idx === 0 && !item.modified ? '初版' : item.tag;
          const metaText = [item.time, item.modified ? badge : '', item.rawState === 'canceled' ? '已撤' : ''].filter(Boolean).join(' · ');
          const tooltip = ['OKX 止损委托', badge, item.fullTime || item.time, item.state].filter(Boolean).join(' · ');
          const cls = 'candidate-pill' + (item.initial || (idx === 0 && !item.modified) ? ' is-initial' : '') + (item.modified ? ' is-modified' : '') + (M.n(v.initialSL) === M.n(item.price) ? ' is-active' : '');
          chips.append(makeCandidateBtn(cls, item.price, metaText, tooltip, () => {
            applyField('initialSL', item.price);
            notice('已从 OKX 委托填入原始 SL：' + item.price, 'success');
          }));
        }
      });
    }

    if (tpItems.length) {
      appendRow('TP 委托', chips => {
        for (const [idx, item] of tpItems.entries()) {
          const badge = idx === 0 && !item.modified ? '初版' : item.tag;
          const metaText = [item.time, item.modified ? badge : '', item.rawState === 'canceled' ? '已撤' : ''].filter(Boolean).join(' · ');
          const tooltip = ['OKX 止盈委托', badge, item.sz ? '数量 ' + item.sz : '', item.fullTime || item.time, item.state].filter(Boolean).join(' · ');
          const cls = 'candidate-pill' + (item.initial || (idx === 0 && !item.modified) ? ' is-initial' : '') + (item.modified ? ' is-modified' : '') + (M.n(v.initialTP) === M.n(item.price) ? ' is-active' : '');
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
      appendRow('SL 试算', chips => {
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

    box.hidden = box.children.length === 0;
  }

  function update() {
    const r = read(), v = r.values, s = M.summary(r), risk = s.risk;
    syncTagPickers(v);
    syncZonePills(v);
    syncTimeframeControls(v);
    syncFrameworkVisibility(r);
    renderPlanCandidates(r);
    const formula = entryFormulaText(r), formulaEl = byId('entry-formula-preview');
    if (formulaEl) { formulaEl.textContent = formula ? '本笔逻辑：' + formula : ''; formulaEl.hidden = !formula; }
    byId('custom-symbol-field').hidden = v.symbol !== 'other';
    byId('risk-legs-panel').hidden = v.entryComposition !== 'multiple';
    byId('add-leg').hidden = true;
    const auto = s.research.automatic || {}, target = risk.targets[0];
    byId('planned-r').textContent = target?.planned === null || !target ? '待确认' : fmt(target.planned) + 'R';
    byId('target-r').textContent = target?.actual === null || !target ? '待确认' : fmt(target.actual) + 'R';
    byId('computed-risk').textContent = risk.initialRisk === null ? '待确认' : price(risk.initialRisk) + ' USDT';
    byId('target-r-note').textContent = '计划 RR 只用计划 Entry；实际目标 RR 只用实际 Entry。计算需确认原始 SL / TP；多档目标分别保存。';
    byId('stop-metrics').textContent = '止损距离 ' + price(risk.distance) + '；占实际 Entry ' + fmt(risk.percent) + '%；ATR 倍数 ' + fmt(auto.slAtrMultiple) + '。' + (risk.legs.length ? '逐腿风险：' + risk.legs.map(fmt).join(' / ') + ' USDT（不反推初始 1R）' : '');
    renderIssues(s.warnings); updateBasicLocks(r); renderSummary(r, s); renderAiReviewSection(r);
    const hasOpening = !M.noFill(v) && Boolean(v.entryTime);
    const addCount = r.events.filter(e => e.kind === 'add').length;
    const exitCount = r.events.filter(e => e.kind === 'exit').length;
    const otherCount = r.events.length - addCount - exitCount;
    const summaryParts = ['开仓', addCount ? addCount + ' 次加仓' : '', exitCount ? exitCount + ' 次平仓' : '', otherCount ? otherCount + ' 条备注' : ''].filter(Boolean).join(' + ');
    byId('management-toggle').textContent = hasOpening && r.events.length
      ? '③ 完整操作与持仓管理 · 共 ' + (r.events.length + 1) + ' 笔操作（' + summaryParts + '）'
      : hasOpening
        ? '③ 完整操作与持仓管理 · 1 笔开仓（无中途加减仓）'
        : r.events.length
          ? '③ 完整操作与持仓管理 · ' + r.events.length + ' 条记录'
          : '③ 完整操作与持仓管理（无中途操作可略过）';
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
    for (const [label, value, cls] of [['做得好的地方', v.didWell, ''], ['踩的坑', [plainMistakeText(v.mistake), v.cause].filter(Boolean).join(' · '), ''], ['心态干扰', v.psychology?.join(' + '), ''], ['评级依据', v.qualityBasis, ''], ['下次只改一件事', v.nextAction, 'next']]) {
      if (!value && cls !== 'next') continue; const line = el('div', 'review-line ' + cls); line.append(el('b', '', label), el('p', '', value || '未记录')); review.append(line);
    }
    card.append(review);
    const alerts = s.warnings.filter(w => issueLevel(w) === 'warning'); if (alerts.length) { const list = el('ul', 'card-alert'); alerts.forEach(w => list.append(el('li', '', w))); card.append(list); }
    const foot = el('footer', 'card-foot'); foot.append(el('span', '', '北京时间 UTC+8 · 未知保留未知'), el('span', '', '整理于 ' + generatedAt)); card.append(foot);
  }

  function renderCompactCard(r, card, s) {
    const v = r.values, a = s.research.actual || {}, c = s.research.account || {}, actual = c.netR ?? c.afterFeesR ?? s.cost.net ?? s.cost.beforeFunding;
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
      [isSingleTf ? '盘面情况' : '大周期描述', v.originalPlan],
      [isSingleTf ? '盘面反应' : '小周期反应', sigs],
      [isSingleTf ? '补充说明' : '小周期描述', v.logicNotes]
    ]);
    appendFacts(card, '② 入场与执行', [
      ['下单方式', methods],
      ['入场补充', v.thesis]
    ]);
    const timelineRows = [];
    if (!M.noFill(v) && v.entryTime) timelineRows.push([v.entryTime.slice(5, 16).replace('T', ' '), '开仓 · ' + qty(v.quantity) + ' @ ' + price(v.entry)]);
    for (const e of r.events) timelineRows.push([e.executionTime ? e.executionTime.slice(5, 16).replace('T', ' ') : '风险备注', [e.kind === 'add' ? '加仓' : e.kind === 'warning' ? '观察' : e.kind === 'adjust' ? '调整止损' : '减仓 / 退出', e.quantity ? fmt(e.quantity) + ' @ ' + fmt(e.price) : '', e.reason, e.note].filter(Boolean).join(' · ')]);
    if (timelineRows.length) appendFacts(card, '真实管理时间轴', timelineRows);
    const results = el('div', 'card-result-grid');
    for (const [label, value] of [[(c.netR ?? s.cost.net) !== null && (c.netR ?? s.cost.net) !== undefined ? '已核实净 R' : '扣成交费未含资金费 R', actual === null ? '未知' : (actual > 0 ? '+' : '') + fmt(actual) + 'R'], ['最高浮盈 / 浮亏', metric(a.mfe) + ' / ' + metric(a.mae)], ['收益峰值 / 回吐', metric(c.peak) + ' / ' + metric(c.giveback)], ['这笔单算什么', displayValue('quality', v.quality)]]) {
      const item = el('div', 'result-item'); item.append(el('span', '', label), el('b', '', value)); results.append(item);
    }
    card.append(results);
    const review = el('div', 'review-lines');
    for (const [label, value, cls] of [
      ['是否按计划', v.adherence ? displayValue('adherence', v.adherence) : '', ''],
      ['做得好的地方', v.didWell, ''],
      ['踩的坑', [plainMistakeText(v.mistake), v.cause].filter(Boolean).join(' · '), ''],
      ['心态干扰', v.psychology?.join(' + '), ''],
      ['下次只改一件事', v.nextAction, 'next']
    ]) {
      if (!value && cls !== 'next') continue;
      const line = el('div', 'review-line ' + cls); line.append(el('b', '', label), el('p', '', value || '未记录')); review.append(line);
    }
    card.append(review);
    const ai = r.extensions?.aiReview;
    if (ai && typeof ai === 'object' && Object.keys(ai).length) {
      appendFacts(card, 'B. AI 教练评测', [
        ['AI 评级', ai.quality ? displayValue('quality', ai.quality) : ''],
        ['是否按计划', ai.adherence ? displayValue('adherence', ai.adherence) : ''],
        ['AI 简评', ai.summary],
        ['AI 指出的踩坑', [plainMistakeText(ai.mistake), ai.cause].filter(Boolean).join(' · ')],
        ['AI 建议改进', ai.nextAction]
      ]);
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
  async function loadCatalog() {
    byId('history-select').replaceChildren(new Option('选择后导入，不覆盖原始来源', ''));
    const response = await fetch('data/review-imports-v2.json?v=' + Math.floor(Date.now() / 60000), { cache: 'no-cache' }); if (!response.ok) throw Error('交易列表暂不可用'); const lib = await response.json();
    addCatalog(lib.records, '最新交易');
    try { const saved = JSON.parse(localStorage.getItem(REVIEWS) || '{}'); for (const [tid, patch] of Object.entries(saved)) { const idx = catalogIndex.get(tid); if (idx !== undefined) catalog[idx] = E.mergeRecord(patch, catalog[idx]); } } catch (error) { notice('历史复盘索引未载入，当前草稿仍保留。'); }
    renderCatalog(); byId('import-status').textContent = catalog.length + ' 笔交易 · 最新在前 · 成交档案截至 ' + M.bjTime(lib.archiveLastFillUtc).replace('T', ' ') + ' · 行情截点 ' + M.bjTime(lib.asofUtc).replace('T', ' ');
    const idx = catalogIndex.get(record.tradeId); if (idx !== undefined) { restore(E.mergeRecord(read(), catalog[idx])); byId('history-select').value = String(idx); }
  }

  form.addEventListener('input', event => {
    const field = event.target;
    if (!field.name && !field.dataset.rowField) return;
    if (field.name === 'psychology' && field.checked) {
      const group = flatControls().filter(c => c.name === 'psychology');
      if (field.value === '无明显心理干扰') group.forEach(c => c.checked = c.value === field.value);
      else group.filter(c => c.value === '无明显心理干扰').forEach(c => c.checked = false);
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
  if (byId('ai-rules-input')) byId('ai-rules-input').value = loadAiRules();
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
    '已复制本笔复盘内容给 AI（不含重复大背景），直接粘贴并附上 K 线图即可。',
    { button: byId('copy-ai-prompt'), doneLabel: '✓ 已复制复盘' }
  );
  if (byId('copy-ai-context')) {
    byId('copy-ai-context').onclick = () => copyTextWithFallback(
      buildAiContextPrompt(catalog, loadAiRules()),
      '已复制大背景与交易规则（含错题本画像与回复格式），新开 AI 对话发一次即可。',
      { button: byId('copy-ai-context'), doneLabel: '✓ 已复制规则' }
    );
  }
  byId('toggle-ai-paste').onclick = () => {
    const panel = byId('ai-paste-panel'); panel.hidden = !panel.hidden;
    byId('toggle-ai-paste').setAttribute('aria-expanded', String(!panel.hidden));
    if (!panel.hidden) {
      byId('ai-rules-panel').hidden = true;
      byId('toggle-ai-rules').setAttribute('aria-expanded', 'false');
      byId('ai-paste-input').focus();
    }
  };
  byId('close-ai-paste').onclick = () => {
    byId('ai-paste-panel').hidden = true;
    byId('toggle-ai-paste').setAttribute('aria-expanded', 'false');
  };
  byId('toggle-ai-rules').onclick = () => {
    const panel = byId('ai-rules-panel'); panel.hidden = !panel.hidden;
    byId('toggle-ai-rules').setAttribute('aria-expanded', String(!panel.hidden));
    if (!panel.hidden) {
      byId('ai-paste-panel').hidden = true;
      byId('toggle-ai-paste').setAttribute('aria-expanded', 'false');
      byId('ai-rules-input').value = loadAiRules();
    }
  };
  byId('close-ai-rules').onclick = () => {
    byId('ai-rules-panel').hidden = true;
    byId('toggle-ai-rules').setAttribute('aria-expanded', 'false');
  };
  byId('save-ai-rules').onclick = () => {
    try { localStorage.setItem(AI_RULES_KEY, byId('ai-rules-input').value.trim() || DEFAULT_AI_RULES); } catch (e) {}
    byId('ai-rules-panel').hidden = true;
    byId('toggle-ai-rules').setAttribute('aria-expanded', 'false');
    flashButton(byId('toggle-ai-rules'), '✓ 规则已保存', 'done', 2200);
    notice('交易规则已保存到本机浏览器，下次复制给 AI 时会自动带上。', 'success');
  };
  byId('reset-ai-rules').onclick = () => {
    byId('ai-rules-input').value = DEFAULT_AI_RULES;
    try { localStorage.removeItem(AI_RULES_KEY); } catch (e) {}
    flashButton(byId('reset-ai-rules'), '✓ 已恢复默认', 'done', 2000);
    notice('已恢复默认交易规则。', 'success');
  };
  function renderAiReviewSection(r) {
    const v = r.values || {}, ai = r.extensions?.aiReview;
    const badge = byId('ai-review-diff-badge'), box = byId('ai-review-display');
    if (!box) return;
    box.replaceChildren();
    if (!ai || typeof ai !== 'object' || !Object.keys(ai).length) {
      if (badge) { badge.hidden = true; badge.textContent = ''; badge.className = 'ai-diff-badge'; }
      box.append(el('p', 'ai-empty-hint', '还没有 AI 评测。点上方「复制本笔复盘给 AI」发给 AI 点评，再点「粘贴 AI 评价」即可在这里独立存档对照。'));
      return;
    }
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
    if (ai.updatedAt) meta.append(el('span', 'ai-time', '保存于 ' + ai.updatedAt));
    if (meta.children.length) box.append(meta);

    if (qualityDiff || adherenceDiff) {
      const diffs = [];
      if (adherenceDiff) diffs.push(`按计划：你评「${ADHERENCE_DISPLAY[v.adherence] || v.adherence}」 vs AI 评「${ADHERENCE_DISPLAY[ai.adherence] || ai.adherence}」`);
      if (qualityDiff) diffs.push(`评级：你评「${QUALITY_DISPLAY[v.quality] || v.quality}」 vs AI 评「${QUALITY_DISPLAY[ai.quality] || ai.quality}」`);
      box.append(el('div', 'ai-diff-callout', '⚠️ 与你的自评存在分歧：' + diffs.join(' ｜ ')));
    }

    const lines = el('div', 'ai-review-lines');
    for (const [label, value] of [
      ['AI 简评', ai.summary],
      ['AI 看到的优点', ai.didWell],
      ['AI 指出的踩坑', [ai.mistake ? plainMistakeText(ai.mistake) : '', ai.cause].filter(Boolean).join(' · ')],
      ['AI 识别心态', Array.isArray(ai.psychology) ? ai.psychology.join(' + ') : ''],
      ['AI 建议改一件事', ai.nextAction]
    ]) {
      if (!value) continue;
      const row = el('div', 'ai-review-line');
      row.append(el('b', '', label), el('span', '', value));
      lines.append(row);
    }
    if (lines.children.length) box.append(lines);

    const actions = el('div', 'ai-review-actions');
    const adoptBtn = el('button', '', '采用 AI 结论到我的自评');
    adoptBtn.type = 'button'; adoptBtn.id = 'adopt-ai-review';
    adoptBtn.onclick = () => {
      const next = read();
      next.provenance.userEditedKeys = next.provenance.userEditedKeys || [];
      for (const k of ['adherence', 'quality', 'didWell', 'mistake', 'psychology', 'cause', 'nextAction']) {
        if (ai[k] === undefined) continue;
        next.values[k] = Array.isArray(ai[k]) ? [...ai[k]] : ai[k];
        if (!next.provenance.userEditedKeys.includes(k)) next.provenance.userEditedKeys.push(k);
      }
      if (ai.quality && ai.quality !== 'N/A' && !next.values.qualityBasis) {
        next.values.qualityBasis = '采用 AI 教练评测结论';
        if (!next.provenance.userEditedKeys.includes('qualityBasis')) next.provenance.userEditedKeys.push('qualityBasis');
      }
      next.values.reviewState = reviewStatus(next) === 'needs_info' ? 'needs_info' : 'reviewed';
      restore(next); save(); renderCatalog();
      flashButton(byId('adopt-ai-review'), '✓ 已同步到自评', 'done', 2200);
      pulseElement(byId('self-review-card'));
      notice('已把 AI 评测结论同步到「A. 我的自评」，你仍可随时修改。', 'success');
    };
    const clearBtn = el('button', 'custom-tag-del', '清空 AI 评测');
    clearBtn.type = 'button'; clearBtn.id = 'clear-ai-review';
    clearBtn.onclick = () => {
      const next = read();
      if (next.extensions) delete next.extensions.aiReview;
      const idx = catalogIndex.get(next.tradeId);
      if (idx !== undefined && catalog[idx]?.extensions) delete catalog[idx].extensions.aiReview;
      restore(next); save(); renderCatalog();
      pulseElement(byId('ai-review-card'));
      notice('已清空本笔的「B. AI 教练评测」，你的自评保持不变。', 'info');
    };
    actions.append(adoptBtn, clearBtn);
    box.append(actions);
  }

  byId('apply-ai-paste').onclick = () => {
    try {
      const patch = parseAiEvaluation(byId('ai-paste-input').value);
      const next = read();
      next.extensions = next.extensions || {};
      next.extensions.aiReview = { ...patch, updatedAt: stamp() };
      restore(next); save(); renderCatalog();
      byId('ai-paste-input').value = '';
      byId('ai-paste-panel').hidden = true;
      byId('toggle-ai-paste').setAttribute('aria-expanded', 'false');
      flashButton(byId('toggle-ai-paste'), '✓ 已保存评测', 'done', 2200);
      pulseElement(byId('ai-review-display'));
      notice('已保存到「B. AI 教练评测」独立展示，你的自评未被覆盖！', 'success');
    } catch (e) {
      flashButton(byId('apply-ai-paste'), '✕ 格式有误', 'error', 2200);
      notice(e.message, 'error');
      byId('ai-paste-input')?.focus();
    }
  };

  for (const [id, name, addedMsg] of [
    ['add-target', 'targets', '已添加原始目标'],
    ['add-leg', 'riskLegs', '已添加建仓风险'],
    ['add-event', 'events', '已添加一条操作 / 风险备注']
  ]) byId(id).onclick = () => {
    const next = read(); next[name].push({ id: M.id(), ...(name === 'events' ? { kind: 'warning' } : {}) }); restore(next); save();
    if (name === 'events') byId('section-4').open = true;
    flashButton(byId(id), '✓ 已添加', 'done', 1400);
    pulseElement(byId(name).lastElementChild);
    notice(addedMsg, 'success');
  };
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
      await loadCatalog();
      setButtonLoading(btn, false);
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
    record = read(); record.values.reviewState = reviewStatus(record) === 'needs_info' ? 'needs_info' : 'reviewed';
    save(); renderCatalog();
    const isReviewed = record.values.reviewState === 'reviewed';
    flashButton(byId('save-review'), isReviewed ? '✓ 已完成复盘' : '✓ 已保存待补充', 'done', 2200);
    notice(isReviewed ? '复盘已保存，标记为已复盘。' : '已保存为待补充；不用重复填写交易所已有数据。', 'success');
  };
  byId('save-and-next').onclick = () => {
    record = read(); record.values.reviewState = reviewStatus(record) === 'needs_info' ? 'needs_info' : 'reviewed';
    save(); renderCatalog();
    goToNextUnreviewed({ fromSave: true, button: byId('save-and-next') });
  };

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
  loadCatalog().catch(e => notice('历史库暂不可用：' + e.message));
})(typeof globalThis !== 'undefined' ? globalThis : window);
