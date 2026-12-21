/* 交易复盘系统 V4 · 复盘卡（简洁卡 / 完整研究卡）、自动研究详情与全库触达渲染模块 */
(function (root) {
  'use strict';

  function entryModelSummaryText(r, ctx) {
    const { M, displays } = ctx;
    const { PLAIN_MODEL_DISPLAY } = displays;
    const daily = r.extensions?.daily || {};
    const models = M.entrySelections(r, 'reviewModels');
    if (models.length) return models.map(k => {
      const label = PLAIN_MODEL_DISPLAY[k] || M.entryChoiceText('reviewModels', k);
      return k === 'Other' ? withOther(label, daily.otherReviewModel) : label;
    }).join(' + ');
    if (r.values.reviewModel) return PLAIN_MODEL_DISPLAY[r.values.reviewModel] || M.entryChoiceText('reviewModel', r.values.reviewModel);
    if (r.values.entryModel) return PLAIN_MODEL_DISPLAY[r.values.entryModel] || M.entryChoiceText('entryModel', r.values.entryModel);
    return '';
  }

  function displayValue(name, value, ctx) {
    const { M, time, flatControls, displays } = ctx;
    const {
      CATEGORY_DISPLAY, ADHERENCE_DISPLAY, QUALITY_DISPLAY, plainMistakeText,
      PLAIN_LOCATION_DISPLAY, PLAIN_SIGNAL_DISPLAY, PLAIN_EXECUTION_DISPLAY, PLAIN_MODEL_DISPLAY
    } = displays;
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
    if (Array.isArray(value)) return value.map(v => displayValue(name, v, ctx)).join(' + ');
    if (value === null || value === undefined || value === '') return '未记录';
    const radio = flatControls().find(c => c.name === name && c.type === 'radio' && c.value === String(value));
    if (radio) return radio.closest('label').querySelector('span')?.textContent || String(value);
    const control = flatControls().find(c => c.name === name && c.tagName === 'SELECT');
    return control ? [...control.options].find(o => o.value === String(value))?.textContent || String(value) : String(value);
  }

  function appendFacts(parent, title, items, { M, el }) {
    const filtered = items.filter(([, v]) => v !== undefined && v !== null && v !== '' && (!Array.isArray(v) || v.length));
    if (!filtered.length) return;
    const section = el('section', 'card-block' + (title === '真实管理时间轴' ? ' compact-timeline' : ''));
    section.append(el('h3', '', title));
    const dl = el('dl');
    filtered.forEach(([label, value]) => {
      const row = el('div', 'fact-line');
      row.append(el('dt', '', label), el('dd', '', M.str(value)));
      row.lastChild.title = M.str(value);
      dl.append(row);
    });
    section.append(dl);
    parent.append(section);
  }

  function renderReach(ctx) {
    const { E, byId, el, fmt, catalog } = ctx;
    const statistics = byId('library-research');
    if (!statistics) return;
    statistics.replaceChildren();
    for (const [title, key] of [['实际持仓窗口', 'actual'], ['原始 SL / TP 模拟窗口', 'simulation']]) {
      const section = el('section', 'research-window');
      section.append(el('h3', '', title));
      const table = el('table', 'reach-table');
      const header = el('tr');
      ['目标', '触达率', '确认样本', '未知 / 观察中 / 不适用'].forEach(text => header.append(el('th', '', text)));
      table.append(header);
      E.reachSummary(catalog, key).forEach(row => {
        const line = el('tr');
        [row.level + 'R', row.probability === null ? '未知' : fmt(row.probability * 100) + '%', row.hit + ' / ' + row.samples, row.unknown + ' / ' + row.observing + ' / ' + row.notApplicable].forEach(text => line.append(el('td', '', text)));
        table.append(line);
      });
      section.append(table);
      statistics.append(section);
    }
  }

  function renderResearch(r, s, ctx) {
    const { M, byId, el, fmt, price, time, metric, updateObjectiveOutputs } = ctx;
    const resolved = s || M.summary(r);
    updateObjectiveOutputs(r, resolved);
    const research = resolved.research, actual = research.actual || {}, simulation = research.simulation || {}, account = research.account || {};
    const brief = byId('research-summary');
    if (brief) {
      brief.replaceChildren();
      const actualR = account.netR ?? account.afterFeesR ?? resolved.cost.net ?? resolved.cost.beforeFunding;
      const tiles = [
        [(account.netR ?? resolved.cost.net) !== null && (account.netR ?? resolved.cost.net) !== undefined ? '已核实全部成本净 R' : '扣成交费未含资金费 R', actualR === null ? '未知' : fmt(actualR) + 'R'],
        ['持仓窗口 MFE / MAE', metric(actual.mfe) + ' / ' + metric(actual.mae)],
        ['实际仓位收益峰值', metric(account.peak)],
        ['同口径浮盈回吐', metric(account.giveback)]
      ];
      if (!Object.keys(research).length && actualR === null) brief.append(el('p', 'hint', '导入成交或回算后，统计会显示在这里；未知项可以留空。'));
      else for (const [title, value] of tiles) { const tile = el('div'); tile.append(el('span', '', title), el('strong', '', value)); brief.append(tile); }
    }
    const detail = byId('research-detail');
    if (!detail) return;
    detail.replaceChildren();
    for (const [title, window] of [['实际持仓窗口', actual], ['原始 SL / TP 模拟窗口', simulation]]) {
      const block = el('section', 'research-window');
      block.append(el('h3', '', title));
      block.append(el('p', 'hint', 'MFE / MAE：' + metric(window.mfe) + ' / ' + metric(window.mae)));
      const dl = el('div', 'research-touch-row');
      M.LEVELS.forEach(level => {
        const v = window.touches?.[level], state = window.touchStates?.[level];
        dl.append(el('span', v === true ? 'touched' : '', level + 'R ' + ({ hit: '确认触达', miss: '确认未触达', unknown: '未知', not_applicable: '不适用', observing: '仍在观察' }[state] || (v === true ? '确认触达' : v === false ? '确认未触达' : '未知'))));
      });
      block.append(dl);
      appendFacts(block, '来源与完整性', [['行情来源', window.source || '未知'], ['行情周期', window.timeframe || '未知'], ['完整性', window.completeness || '未知'], ['起点 / 终点', time(window.startTime) + ' / ' + time(window.endTime)], ['模拟结局', window.outcome || '']], ctx);
      detail.append(block);
    }
    appendFacts(detail, '成本与实际 R', [['已记录 R 成本口径', displayValue('rBasis', r.values.rBasis, ctx)], ['核验结果', resolved.cost.basis], ['自动扣成交费未含资金费 R', resolved.cost.beforeFunding === null ? '未知' : fmt(resolved.cost.beforeFunding) + 'R'], ['自动核实全部成本净 R', resolved.cost.net === null ? '未知' : fmt(resolved.cost.net) + 'R'], ['仓位峰值 / 回吐成本口径', account.costBasis || '未知']], ctx);
    const rText = v => v === null || v === undefined ? '未知' : fmt(v) + 'R', a = research.automatic || {}, poi = research.poiTouches || {}, retention = account.retentionPercentBounds;
    appendFacts(detail, '自动计算', [['持仓时间', a.holdingMs === null || a.holdingMs === undefined ? '未知' : fmt(a.holdingMs / 60000) + ' 分钟'], ['加权开仓 / 平仓', fmt(a.weightedEntry) + ' / ' + fmt(a.weightedExit)], ['毛 R', rText(account.grossR)], ['资金费账单', r.provenance.funding?.allCostsKnown ? '已核实' : r.provenance.funding?.note || '未知'], ['多档目标加权 RR', rText(a.weightedTargetRR)], ['ATR / 止损 ATR 倍数', price(a.atr) + ' / ' + fmt(a.slAtrMultiple) + '（' + (a.atrTF || '1H') + '，前14根 TR 简单均值）'], ['利润保留比例', retention?.[0] === null || !retention ? '未知' : (retention[0] === retention[1] ? fmt(retention[0]) : retention.map(fmt).join('～')) + '%'], ['POI 实际回踩', poi.count !== null && poi.count !== undefined ? poi.count + ' 次' : poi.reason || '未知'], ['交易时是否关注回踩', displayValue('poiAttention', r.values.poiAttention, ctx)], ['实际管理相对固定计划的毛 R 差', rText(research.managementComparison?.grossRDifference)]], ctx);
    appendFacts(detail, '分批止盈研究（毛 R，不是执行规则）', Object.entries(research.schemes || {}).map(([key, value]) => [({ noPartial: '不分批止盈', at15R40: '1.5R 减仓40%', at2RThird: '2R 减仓1/3', at2R40: '2R 减仓40%' })[key], rText(value.grossR) + ' · ' + (value.outcome || '未知') + (value.reason ? ' · ' + value.reason : '')]), ctx);
    for (const effect of research.management || []) {
      const ref = effect.reference;
      if (!ref) continue;
      const candle = c => time(M.bjTime(c.time)) + ' · ' + [c.open, c.high, c.low, c.close].map(price).join(' / ');
      const pair = (key, suffix = '') => fmt(ref.same[key]) + ' / ' + fmt(ref.opposite[key]) + suffix;
      appendFacts(detail, '事件力度研究 · ' + effect.id, [['同向参考 OHLC', candle(ref.forward)], ['反向信号 OHLC', candle(ref.reverse)], ['共同归一化分母', ref.normalizationPrice], ['完整振幅（同向 / 反向）', pair('rangePercent', '%')], ['方向实体幅度', pair('bodyMovePercent', '%')], ['实体占比', pair('bodyPercent', '%')], ['收盘位置（Low=0 / High=100）', pair('closePosition', '%')], ['振幅 ATR 倍数', pair('rangeAtrMultiple')], ['实体 ATR 倍数', pair('bodyAtrMultiple')], ['相对振幅 / 实体比', fmt(ref.relativeRange) + ' / ' + fmt(ref.directionalOffset)], ['原参考实体已回撤', fmt(ref.referenceBodyRetracedFraction * 100) + '%']], ctx);
    }
    const raw = el('details', 'extras');
    raw.append(el('summary', '', '查看导入的完整回算结构与来源'));
    raw.append(el('pre', 'json-preview', JSON.stringify(research, null, 2)));
    detail.append(raw);
  }

  function withOther(label, detail) {
    const clean = String(detail || '').trim();
    return clean ? `${label}（${clean}）` : label;
  }

  function renderCompactCard(r, card, s, ctx) {
    const { M, el, fmt, qty, price, metric, generatedAt, displays } = ctx;
    const { PLAIN_LOCATION_DISPLAY, PLAIN_SETUP_SIGNAL_DISPLAY, PLAIN_SIGNAL_DISPLAY, PLAIN_EXECUTION_DISPLAY, ZONE_DISPLAY, BIAS_DISPLAY, plainMistakeText, limitEntry } = displays;
    const v = r.values, daily = r.extensions?.daily || {}, a = s.research.actual || {}, c = s.research.account || {}, actual = c.netR ?? c.afterFeesR ?? s.cost.net ?? s.cost.beforeFunding;
    const ev = M.effectiveEvaluation(r), g = r.extensions?.gdocArchive;
    const setupSigs = (Array.isArray(daily.setupSignals) ? daily.setupSignals : []).map(x => x === 'OtherSetup' ? withOther((PLAIN_SETUP_SIGNAL_DISPLAY || {})[x] || x, daily.otherSetupSignal) : ((PLAIN_SETUP_SIGNAL_DISPLAY || {})[x] || x)).join(' + ');
    const locs = Array.isArray(v.entryLocation) && v.entryLocation.length ? v.entryLocation.map(x => x === '其他关键位' ? withOther(PLAIN_LOCATION_DISPLAY[x] || x, daily.otherLocation) : (PLAIN_LOCATION_DISPLAY[x] || x)).join(' + ') : '';
    const zones = Array.isArray(v.poi) ? v.poi.filter(x => ZONE_DISPLAY[x]).map(x => ZONE_DISPLAY[x]).join(' + ') : '';
    const sigs = M.entrySelections(r, 'entryConditions').map(x => x === 'OtherBasis' ? withOther(PLAIN_SIGNAL_DISPLAY[x] || M.entryChoiceText('entryConditions', x), daily.otherBasis) : (PLAIN_SIGNAL_DISPLAY[x] || M.entryChoiceText('entryConditions', x))).join(' + ');
    const methods = M.entrySelections(r, 'entryMethods').map(x => PLAIN_EXECUTION_DISPLAY[x] || M.entryChoiceText('entryMethods', x)).join(' + ');
    const bias = (v.biasTF || []).join('/'), exec = (v.executionTF || []).join('/');
    const models = M.entrySelections(r, 'reviewModels');
    const isSingleTf = (models.includes('Single TF') || models.includes('直接小周期做')) && !models.includes('HTF POI');
    const tfText = isSingleTf ? exec : bias && exec ? bias + ' → ' + exec : (exec || bias);
    const fwText = entryModelSummaryText(r, ctx);
    const htfSummary = [BIAS_DISPLAY[v.htfBias] || '', zones, locs].filter(Boolean).join(' · ');
    appendFacts(card, '① 技术分析', [
      ['分析方式', fwText ? (tfText ? fwText + '（' + tfText + '）' : fwText) : tfText],
      ...(setupSigs ? [[isSingleTf ? '前置观察' : '大周期前置观察', setupSigs]] : []),
      [isSingleTf ? '回调 / 关键位置' : '趋势与关键位置', htfSummary],
      ['原始目标 DOL', v.originalDOL],
      [isSingleTf ? '盘面情况' : '大周期描述', v.originalPlan],
      [isSingleTf ? '入场触发' : '小周期入场触发', sigs],
      [isSingleTf ? '补充说明' : '小周期描述', v.logicNotes]
    ], ctx);
    const pullbackText = daily.pullback === '其他' ? withOther(daily.pullback, daily.otherPullback) : daily.pullback;
    const slText = v.invalidation === '其他' ? withOther(v.invalidation, daily.otherInvalidation) : v.invalidation;
    const tpText = v.tpBasis === '其他' ? withOther(v.tpBasis, daily.otherTpBasis) : v.tpBasis;
    appendFacts(card, '② 入场与执行', [
      ['入场方式', methods],
      ['挂单回调参考', limitEntry(r) ? pullbackText : ''],
      ['持仓管理', daily.actionsTaken?.join('、')],
      ['SL / TP 依据', [slText ? 'SL:' + slText : '', tpText ? 'TP:' + tpText : ''].filter(Boolean).join(' ｜ ')],
      ['入场补充', v.thesis]
    ], ctx);
    const timelineRows = [];
    if (!M.noFill(v) && v.entryTime) timelineRows.push([v.entryTime.slice(5, 16).replace('T', ' '), '开仓 · ' + qty(v.quantity) + ' @ ' + price(v.entry)]);
    for (const e of r.events) {
      const reasonText = e.reason === '其他' ? withOther(e.reason, e.otherReason) : e.reason;
      const actionText = e.actualAction === '其他' ? withOther(e.actualAction, e.otherActualAction) : e.actualAction;
      timelineRows.push([e.executionTime ? e.executionTime.slice(5, 16).replace('T', ' ') : '风险信号', [e.kind === 'add' ? '加仓' : e.kind === 'warning' ? '风险观察' : e.kind === 'adjust' ? '调整止损' : '减仓 / 退出', e.quantity ? fmt(e.quantity) + ' @ ' + fmt(e.price) : '', e.signalStage || reasonText, actionText, e.note].filter(Boolean).join(' · ')]);
    }
    if (timelineRows.length) appendFacts(card, '真实管理时间轴', timelineRows, ctx);
    const results = el('div', 'card-result-grid');
    for (const [label, value] of [
      [(c.netR ?? s.cost.net) !== null && (c.netR ?? s.cost.net) !== undefined ? '已核实净 R' : '扣成交费未含资金费 R', actual === null ? '未知' : (actual > 0 ? '+' : '') + fmt(actual) + 'R'],
      ['最高浮盈 / 浮亏', metric(a.mfe) + ' / ' + metric(a.mae)],
      ['收益峰值 / 回吐', metric(c.peak) + ' / ' + metric(c.giveback)],
      [ev.tier === 'final' ? '历史评级' : '自评评级', ev.quality ? displayValue('quality', ev.quality, ctx) : '未判定']
    ]) {
      const item = el('div', 'result-item');
      item.append(el('span', '', label), el('b', '', value));
      results.append(item);
    }
    card.append(results);
    const review = el('div', 'review-lines');
    for (const [label, value, cls] of [
      ['是否按计划', ev.adherence ? displayValue('adherence', ev.adherence, ctx) : '', ''],
      ['做得好的地方', ev.didWell, ''],
      ['踩的坑', [plainMistakeText(ev.mistake), ev.cause].filter(Boolean).join(' · '), ''],
      ['心态干扰', ev.psychology?.join(' + '), ''],
      ['下次只改一件事', ev.nextAction, 'next']
    ]) {
      if (!value && cls !== 'next') continue;
      const line = el('div', 'review-line ' + cls);
      line.append(el('b', '', label), el('p', '', value || '未记录'));
      review.append(line);
    }
    card.append(review);
    const ai = r.extensions?.aiReview;
    if (ai && typeof ai === 'object' && Object.keys(ai).length) {
      appendFacts(card, 'B. AI 独立评测', [
        ['AI 评级', ai.quality ? displayValue('quality', ai.quality, ctx) : ''],
        ['是否按计划', ai.adherence ? displayValue('adherence', ai.adherence, ctx) : ''],
        ['AI 简评', ai.summary],
        ['AI 指出的踩坑', [plainMistakeText(ai.mistake), ai.cause].filter(Boolean).join(' · ')],
        ['AI 建议改进', ai.nextAction]
      ], ctx);
    }
    if (g?.status) {
      appendFacts(card, '归档状态', [['状态', M.ARCHIVE_STATUS_DISPLAY[g.status] || g.status], ['原图核验', `${M.n(g.embeddedImages) ?? 0} / ${M.n(g.expectedImages) ?? (r.extensions?.screenshots?.length || 0)}`]], ctx);
    }
    const foot = el('footer', 'card-foot');
    foot.append(el('span', '', '北京时间 UTC+8 · 未知保留未知'), el('span', '', '整理于 ' + generatedAt));
    card.append(foot);
  }

  function renderCard(r, ctx) {
    const { M, byId, el, fmt, qty, price, time, metric, options, fullCard, generatedAt, displays } = ctx;
    const { issueLevel, supplementText, plainMistakeText } = displays;
    const v = r.values, s = M.summary(r), card = byId('review-card');
    if (!card) return;
    card.replaceChildren();
    const head = el('header', 'card-head'), title = el('div');
    title.append(el('div', 'card-overline', 'TRADING REVIEW / 单笔复盘'), el('h2', '', (v.symbol === 'other' ? M.str(v.customSymbol) : M.str(v.symbol)) + ' · ' + (v.direction === 'Long' ? '做多' : v.direction === 'Short' ? '做空' : M.str(v.direction))));
    const side = el('div', 'card-side');
    const daily = r.extensions?.daily || {};
    const exchangeText = v.exchange === '其他' ? withOther(M.str(v.exchange), daily.otherExchange) : M.str(v.exchange);
    side.append(el('strong', '', exchangeText), el('span', 'card-status', displayValue('status', v.status, ctx)));
    if (v.entryTime) side.append(el('div', '', '开仓 ' + v.entryTime.replace('T', ' ')));
    if (v.exitTime) side.append(el('div', '', '清仓 ' + v.exitTime.replace('T', ' ')));
    side.append(el('div', '', r.tradeId));
    head.append(title, side);
    card.append(head);
    const prices = el('div', 'card-price-grid');
    for (const [label, value] of [['实际入场', M.noFill(v) ? null : v.entry], ['原始止损 SL', v.initialSL], ['原始目标 TP', v.initialTP], ['实际出场', M.noFill(v) ? null : v.exit]]) {
      const div = el('div', 'price-item');
      div.append(el('span', '', label), el('b', value === null || value === '' ? 'unrecorded' : '', price(value)));
      prices.append(div);
    }
    card.append(prices);
    const meta = el('div', 'card-meta');
    const cashRisk = s.risk.initialRisk ?? s.risk.firstLegRisk;
    meta.append(el('span', '', 'SL 来源：' + displayValue('slEvidence', v.slEvidence, ctx)), el('span', '', '首单数量：' + M.str(M.noFill(v) ? null : v.quantity)), el('span', '', '原始 1R 风险：' + (cashRisk === null ? '未确认' : price(cashRisk) + ' USDT' + (s.risk.initialRisk === null ? '（首单）' : ''))));
    card.append(meta);
    if (!fullCard) { renderCompactCard(r, card, s, ctx); return; }
    const grid = el('div', 'card-plan-grid');
    const fmtMultiOther = (name, values, trigger, detail) => {
      if (!values.length) return '';
      return values.map(item => {
        const label = displayValue(name, item, ctx);
        return item === trigger ? withOther(label, detail) : label;
      }).join(' + ');
    };
    const categoryText = v.tradeCategory === '其他' ? withOther(displayValue('tradeCategory', v.tradeCategory, ctx), daily.otherTradeCategory) : displayValue('tradeCategory', v.tradeCategory, ctx);
    const setupModelText = v.entrySetupModel === 'Other' ? withOther(displayValue('entrySetupModel', v.entrySetupModel, ctx), daily.otherEntrySetupModel) : displayValue('entrySetupModel', v.entrySetupModel, ctx);
    const instTypeText = v.instrumentType === '其他' ? withOther(displayValue('instrumentType', v.instrumentType, ctx), daily.otherInstrumentType) : displayValue('instrumentType', v.instrumentType, ctx);
    const invalidationText = v.invalidation === '其他' ? withOther(displayValue('invalidation', v.invalidation, ctx), daily.otherInvalidation) : displayValue('invalidation', v.invalidation, ctx);
    const tpBasisText = v.tpBasis === '其他' ? withOther(displayValue('tpBasis', v.tpBasis, ctx), daily.otherTpBasis) : displayValue('tpBasis', v.tpBasis, ctx);
    const pullbackText = daily.pullback === '其他' ? withOther(daily.pullback, daily.otherPullback) : daily.pullback;
    const locationsText = fmtMultiOther('entryLocation', Array.isArray(v.entryLocation) ? v.entryLocation : [], '其他关键位', daily.otherLocation);
    const conditionsText = fmtMultiOther('entryConditions', M.entrySelections(r, 'entryConditions'), 'OtherBasis', daily.otherBasis);
    const setupMap = displays.PLAIN_SETUP_SIGNAL_DISPLAY || {};
    const setupSigsText = (Array.isArray(daily.setupSignals) ? daily.setupSignals : []).map(item => {
      const label = setupMap[item] || item;
      return item === 'OtherSetup' ? withOther(label, daily.otherSetupSignal) : label;
    }).join(' + ');
    const modelSel = M.entrySelections(r, 'reviewModels');
    const isSingleTfFull = (modelSel.includes('Single TF') || modelSel.includes('直接小周期做')) && !modelSel.includes('HTF POI');
    appendFacts(grid, '入场计划与依据', [['交易类型', categoryText], ['品种类型', v.instrumentType ? instTypeText : ''], ['怎么进场的', entryModelSummaryText(r, ctx)], ['实际入场模型', v.entrySetupModel ? setupModelText : ''], ['进场方式组合', displayValue('entryMethods', M.entrySelections(r, 'entryMethods'), ctx)], ['挂单回调参考', displays.limitEntry(r) ? pullbackText : ''], ...(setupSigsText ? [[isSingleTfFull ? '前置观察' : '大周期前置观察', setupSigsText]] : []), ['回调 / 关键位置', locationsText], [isSingleTfFull ? '入场触发' : '小周期入场触发', conditionsText], ['SL 失效依据', v.invalidation ? invalidationText : ''], ['TP 依据', v.tpBasis ? tpBasisText : ''], ['具体规则与顺序', v.entryRuleNotes], ['方向 / POI / 执行周期', [v.biasTF?.join('+'), v.poiTF?.join('+'), v.executionTF?.join('+')].filter(Boolean).join(' / ')], ['实际下单', M.noFill(v) ? '未成交' : displayValue('orderType', v.orderType, ctx)], ['入场理由', v.thesis]], ctx);
    const optionalNames = ['plannedEntry', 'tpEvidence', 'slType', 'movedSL', 'stopFillPrice', 'atr', 'atrTF', 'atrPeriod', 'riskEvidenceNote', 'poiFormedTime', 'poiTouches', 'poiLow', 'poiHigh', 'poiRetestTime', 'sameDisplacement', 'oppositeDisplacement', 'displacementTF', 'breakLevel', 'closeConfirmation', 'logicNotes', 'positionRemainder'];
    appendFacts(grid, '补充与结构字段', optionalNames.filter(k => v[k] !== '' && v[k] !== null && v[k] !== undefined).map(k => [M.labelMap[k] || k, displayValue(k, v[k], ctx)]), ctx);
    card.append(grid);
    if (r.targets.length) appendFacts(card, '原始目标', r.targets.map((t, i) => ['TP' + (i + 1), price(t.price) + (t.percent ? ' · ' + fmt(t.percent) + '%' : '') + ' · ' + displayValue('tpEvidence', t.evidence, ctx)]), ctx);
    if (r.riskLegs.length) appendFacts(card, '逐腿建仓', r.riskLegs.map((l, i) => ['建仓 ' + (i + 1), time(l.time) + ' · Entry ' + price(l.entry) + ' · SL ' + price(l.sl) + ' · 数量 ' + qty(l.quantity)]), ctx);
    if (r.events.length && !M.noFill(v)) {
      const section = el('section', 'card-events');
      section.append(el('h3', '', '持仓管理事件'));
      r.events.forEach((e, i) => {
        const st = s.events[i], p = el('p', 'card-optional'), kind = options(M.EVENT[0].options).find(([val]) => val === e.kind)?.[1] || '未分类事件';
        const reasonText = e.reason === '其他' ? withOther(e.reason, e.otherReason) : e.reason;
        const sigTypeText = e.signalType === '其他' ? withOther(e.signalType, e.otherSignalType) : e.signalType;
        const actionText = e.actualAction === '其他' ? withOther(e.actualAction, e.otherActualAction) : e.actualAction;
        let line = (i + 1) + '. ' + kind + (reasonText ? ' · ' + reasonText : '') + (sigTypeText ? ' · ' + sigTypeText : '') + (actionText ? ' · ' + actionText : '') + '；风险信号 ' + time(e.signalTime) + ' → 实际执行 ' + time(e.executionTime);
        if (e.price || e.quantity) line += '；价格 ' + price(e.price) + ' / 数量 ' + qty(e.quantity);
        if (st.valid) line += '；占初始 ' + fmt(st.initialPercent) + '%，占当时剩余 ' + fmt(st.remainingPercent) + '%，余 ' + qty(st.remaining);
        if (e.note) line += '；' + e.note;
        p.textContent = line;
        section.append(p);
      });
      card.append(section);
    }
    const actual = s.research.actual || {}, account = s.research.account || {}, result = el('div', 'card-result-grid');
    const automaticR = s.cost.net ?? s.cost.beforeFunding;
    const results = [[M.n(v.actualR) !== null ? '已记录实际 R' : '自动实际 R', M.noFill(v) ? '不适用' : M.n(v.actualR) !== null ? fmt(v.actualR) + 'R' : automaticR === null ? '未确认' : fmt(automaticR) + 'R'], ['成本口径', s.cost.basis === '成本未核实' ? s.cost.basis : displayValue('rBasis', s.cost.basis, ctx)], ['最高浮盈 / 浮亏', metric(actual.mfe) + ' / ' + metric(actual.mae)], ['这笔单算什么', displayValue('quality', v.quality, ctx)]];
    for (const [label, value] of results) { const item = el('div', 'result-item'); item.append(el('span', '', label), el('b', '', value)); result.append(item); }
    card.append(result);
    if (account.peak?.state && account.peak.state !== 'unknown') appendFacts(card, '仓位收益研究', [['峰值 / 同口径回吐', metric(account.peak) + ' / ' + metric(account.giveback) + ' · ' + M.str(account.costBasis)]], ctx);
    appendFacts(card, '已记录补充', [['手动补录', supplementText(r)], ['持仓管理', r.extensions?.daily?.actionsTaken?.join('、')], ['是否按计划', displayValue('adherence', v.adherence, ctx)], ['该不该做', v.shouldTake], ['管理补充', v.managementNotes]], ctx);
    renderResearch(r, s, ctx);
    const study = byId('research-detail').cloneNode(true);
    study.removeAttribute('id');
    study.querySelectorAll('pre').forEach(p => p.closest('details').remove());
    card.append(study);
    const review = el('div', 'review-lines');
    const ev = M.effectiveEvaluation(r);
    for (const [label, value, cls] of [
      ['AI 评级', r.extensions?.aiReview?.quality ? displayValue('quality', r.extensions.aiReview.quality, ctx) : '', ''],
      ['我的原始自评', v.quality ? (displayValue('quality', v.quality, ctx) + (v.adherence ? ' · ' + displayValue('adherence', v.adherence, ctx) : '')) : '', ''],
      ['做得好的地方', ev.didWell || v.didWell, ''],
      ['踩的坑', [plainMistakeText(ev.mistake || v.mistake), ev.cause || v.cause].filter(Boolean).join(' · '), ''],
      ['心态干扰', (ev.psychology?.length ? ev.psychology : v.psychology)?.join(' + '), ''],
      ['管理研究标签', (ev.managementIssues?.length ? ev.managementIssues : v.managementIssues)?.join(' + '), ''],
      ['评级依据', ev.qualityBasis || v.qualityBasis, ''],
      ['下次只改一件事', ev.nextAction || v.nextAction, 'next']
    ]) {
      if (!value && cls !== 'next') continue;
      const line = el('div', 'review-line ' + cls);
      line.append(el('b', '', label), el('p', '', value || '未记录'));
      review.append(line);
    }
    card.append(review);
    const g = r.extensions?.gdocArchive;
    if (g && g.status) {
      appendFacts(card, 'Google Docs 归档状态', [['归档状态', M.ARCHIVE_STATUS_DISPLAY[g.status] || g.status], ['归档日期', g.archivedDate || '未记录'], ['图片核验', `${M.n(g.embeddedImages) ?? 0} / ${M.n(g.expectedImages) ?? (r.extensions?.screenshots?.length || 0)} 张` + (g.verified ? ' · 已核验' : ' · 未核验')]], ctx);
    }
    const alerts = s.warnings.filter(w => issueLevel(w) === 'warning');
    if (alerts.length) {
      const list = el('ul', 'card-alert');
      alerts.forEach(w => list.append(el('li', '', w)));
      card.append(list);
    }
    const foot = el('footer', 'card-foot');
    foot.append(el('span', '', '北京时间 UTC+8 · 未知保留未知'), el('span', '', '整理于 ' + generatedAt));
    card.append(foot);
  }

  const api = {
    entryModelSummaryText, displayValue, appendFacts,
    renderResearch, renderReach, renderCard, renderCompactCard
  };

  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.ReviewCard = api;
})(typeof globalThis !== 'undefined' ? globalThis : window);
