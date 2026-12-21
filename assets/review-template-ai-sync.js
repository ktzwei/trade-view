/* 交易复盘系统 V4 · AI 提示词构建、七字段 JSON 解析与 GitHub 双向同步引擎 */
(function (root) {
  'use strict';

  const M = typeof module === 'object' && module.exports ? require('./review-template-model.js') : root.ReviewModel;
  const E = typeof module === 'object' && module.exports ? require('./review-template-engine.js') : root.ReviewEngine;
  const INS = typeof module === 'object' && module.exports ? require('./review-template-insights.js') : root.ReviewInsights;

  const {
    PLAIN_MODEL_DISPLAY, PLAIN_LOCATION_DISPLAY, PLAIN_SETUP_SIGNAL_DISPLAY, PLAIN_SIGNAL_DISPLAY, PLAIN_EXECUTION_DISPLAY,
    ZONE_DISPLAY, BIAS_DISPLAY, ADHERENCE_DISPLAY, QUALITY_DISPLAY, LEGACY_MISTAKE_MAP,
    splitTokens, isProseMistake, plainMistakeText, limitEntry, supplementText, applyDailyQuality
  } = INS;

  function withOther(label, detail) {
    const clean = String(detail || '').trim();
    return clean ? `${label}（${clean}）` : label;
  }

  function formatTradeFactsLines(r) {
    const v = r.values || {}, daily = r.extensions?.daily || {}, s = M.summary(r), a = s.research?.actual || {}, c = s.research?.account || {};
    const actualR = c.netR ?? c.afterFeesR ?? s.cost?.net ?? s.cost?.beforeFunding ?? M.n(v.actualR);
    const sym = v.symbol === 'other' ? (v.customSymbol || '其他') : (v.symbol || v.instrument || '未命名');
    const dir = v.direction === 'Long' ? '做多 Long' : v.direction === 'Short' ? '做空 Short' : '未记录';
    const biasTf = v.biasTF?.join('/') || '未选', poiTf = v.poiTF?.join('/') || '未选', execTf = v.executionTF?.join('/') || '未选';
    const selectedModels = M.entrySelections(r, 'reviewModels');
    const direct = selectedModels.includes('直接小周期做') && !selectedModels.includes('HTF POI');
    const isSingleTf = selectedModels.includes('Single TF') && !selectedModels.includes('HTF POI');
    const frameworks = selectedModels.map(x => x === 'Other' ? withOther(PLAIN_MODEL_DISPLAY[x] || x, daily.otherReviewModel) : (PLAIN_MODEL_DISPLAY[x] || x)).join(' + ') || '未选';
    const singleTf = execTf !== '未选' || r.provenance.userEditedKeys?.includes('reviewModels') ? execTf : biasTf;
    const trend = BIAS_DISPLAY[v.htfBias] || '未记录';
    const mktCond = v.marketCondition || '未记录';
    const zones = (v.poi || []).filter(x => ZONE_DISPLAY[x]).map(x => ZONE_DISPLAY[x]).join(' + ') || '未选';
    const locations = (v.entryLocation || []).map(x => x === '其他关键位' ? withOther(PLAIN_LOCATION_DISPLAY[x] || x, daily.otherLocation) : (PLAIN_LOCATION_DISPLAY[x] || x)).join(' + ') || '未选';
    const setupSignals = (Array.isArray(daily.setupSignals) ? daily.setupSignals : []).map(x => x === 'OtherSetup' ? withOther(PLAIN_SETUP_SIGNAL_DISPLAY[x] || x, daily.otherSetupSignal) : (PLAIN_SETUP_SIGNAL_DISPLAY[x] || x)).join(' + ');
    const signalLabel = daily.basisRecorded ? '入场触发' : '盘面反应';
    const signals = M.entrySelections(r, 'entryConditions').map(x => x === 'OtherBasis' ? withOther(PLAIN_SIGNAL_DISPLAY[x] || x, daily.otherBasis) : (PLAIN_SIGNAL_DISPLAY[x] || x)).join(' + ') || '未选';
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
      const revDetails = M.REVERSE_SIGNAL.filter(f => e[f.name] !== undefined && e[f.name] !== null && e[f.name] !== '').map(f => {
        const raw = e[f.name];
        const text = (f.name === 'actualAction' && raw === '其他') ? withOther(raw, e.otherActualAction) : raw;
        return `${f.label}:${text}`;
      }).join('，');
      const sigTypeText = e.signalType === '其他' ? withOther(e.signalType, e.otherSignalType) : e.signalType;
      const reasonText = e.reason === '其他' ? withOther(e.reason, e.otherReason) : e.reason;
      const sigMeta = [e.signalTime ? `信号时间 ${M.displayTime(e.signalTime)}` : '', e.signalTF ? `信号周期 ${e.signalTF}` : '', sigTypeText ? `信号类型:${sigTypeText}` : '', revDetails].filter(Boolean).join('；');
      opLines.push(`  - 操作${opNo}（${kindText}）: ${e.kind === 'warning' ? '无成交执行' : `${M.displayTime(e.executionTime)} @ ${e.price || '未知'} 数量 ${e.quantity || '未知'}`}${remText} ${reasonText || ''} ${e.note || ''}${sigMeta ? ' ｜ 风险信号：' + sigMeta : ''}`.trim());
    });
    const requiredText = Array.isArray(v.required) && v.required.length ? v.required.map(x => M.ENTRY_LABELS.required[x] || x).join(' + ') : '未记录';
    const htfExtra = [poiTf !== '未选' ? `POI周期:${poiTf}` : '', v.dealingRange ? `Dealing Range:${v.dealingRange}` : '', v.htfSweep ? `HTF Sweep:${v.htfSweep}` : '', v.originalDOL ? `原始DOL:${v.originalDOL}` : '', v.intermediateDOL ? `中间DOL:${v.intermediateDOL}` : ''].filter(Boolean).join(' ｜ ');
    const setupModelText = v.entrySetupModel === 'Other' ? withOther(v.entrySetupModel, daily.otherEntrySetupModel) : v.entrySetupModel;
    const ltfExtra = [setupModelText ? `入场模型:${setupModelText}` : '', `原计划必需确认:${requiredText}`, v.sweep ? `Sweep:${v.sweep}` : '', v.signalCandleQuality ? `信号K:${v.signalCandleQuality}` : '', v.displacement ? `Displacement:${v.displacement}` : '', v.followThrough ? `Follow Through:${v.followThrough}` : '', Array.isArray(v.structure) && v.structure.length ? `结构:${v.structure.join('+')}` : '', v.breakLevel ? `突破级别:${v.breakLevel}` : '', v.ltfEntryPoi ? `LTF POI:${v.ltfEntryPoi}` : '', v.trigger ? `触发:${v.trigger}` : ''].filter(Boolean).join(' ｜ ');
    const slInvalidText = v.invalidation === '其他' ? withOther(v.invalidation, daily.otherInvalidation) : v.invalidation;
    const tpBasisText = v.tpBasis === '其他' ? withOther(v.tpBasis, daily.otherTpBasis) : v.tpBasis;
    const slMeta = [slInvalidText ? `SL失效依据:${slInvalidText}` : '', tpBasisText ? `TP依据:${tpBasisText}` : '', v.stopTriggerPrice ? `止损触发价:${v.stopTriggerPrice}` : '', v.movedSL ? `调整后SL:${v.movedSL}` : '', v.stopFillPrice ? `实际止损成交价:${v.stopFillPrice}` : '', M.n(v.minRR) > 0 ? `事前强制最低RR:${v.minRR}R` : ''].filter(Boolean).join(' ｜ ');
    const pullbackText = daily.pullback === '其他' ? withOther(daily.pullback, daily.otherPullback) : daily.pullback;
    return [
      `- 交易标识：${r.tradeId}`,
      `- 交易：${sym} · ${dir}（${v.status || '未知状态'}）`,
      `- 时间：${M.displayTime(v.entryTime)} → ${v.exitTime ? M.displayTime(v.exitTime) : '未平仓/未知'}`,
      `- 分析方式：${frameworks}`,
      ...(direct ? [
        `- 【直接小周期交易】执行周期 ${execTf} ｜ 趋势背景：${trend}${setupSignals ? ` ｜ 前置观察：${setupSignals}` : ''} ｜ 价格区间：${zones} ｜ 关键位置：${locations} ｜ 入场触发：${signals}`,
        ...[v.originalPlan, v.logicNotes, ltfExtra].filter(Boolean)
      ] : isSingleTf ? [
        `- 【单一周期 · 趋势与关键位置】周期 ${singleTf} ｜ 趋势背景：${trend} ｜ 市场环境：${mktCond}${setupSignals ? ` ｜ 前置观察：${setupSignals}` : ''} ｜ 价格区间：${zones} ｜ 关键位置：${locations}`,
        ...(htfExtra ? [`- 【单一周期 · 区间与目标】${htfExtra}`] : []),
        `- 【单一周期 · 盘面情况描述】${v.originalPlan || '无'}`,
        `- 【单一周期 · 盘面反应与触发】周期 ${singleTf} ｜ ${signalLabel}：${signals}`,
        ...(ltfExtra ? [`- 【单一周期 · 结构与 PA 观察】${ltfExtra}`] : []),
        `- 【单一周期 · 反应补充描述】${v.logicNotes || '无'}`
      ] : [
        `- 【大周期分析】周期 ${biasTf} ｜ 趋势背景：${trend} ｜ 市场环境：${mktCond}${setupSignals ? ` ｜ 前置观察：${setupSignals}` : ''} ｜ 价格区间：${zones} ｜ 关键位置：${locations}`,
        ...(htfExtra ? [`- 【大周期区间与流动性目标】${htfExtra}`] : []),
        `- 【大周期情况描述】${v.originalPlan || '无'}`,
        `- 【小周期反应】周期 ${execTf} ｜ ${signalLabel}：${signals}`,
        ...(ltfExtra ? [`- 【小周期结构与 PA 观察】${ltfExtra}`] : []),
        `- 【小周期情况描述】${v.logicNotes || '无'}`
      ]),
      `- 【入场与风控计划】下单方式：${methods} ｜ 实际Entry ${M.str(v.entry)} ｜ 原始 SL ${M.str(v.initialSL)} ｜ 原始 TP ${M.str(v.initialTP)} ｜ 实际出场 ${M.str(v.exit)}`,
      ...(limitEntry(r) && pullbackText ? ['- 挂单回调参考：' + pullbackText] : []),
      ...(slMeta ? [`- 【SL/TP 依据与止损核对】${slMeta}`] : []),
      (() => {
        const cashRisk = s.risk?.initialRisk ?? s.risk?.firstLegRisk;
        const riskText = cashRisk ? M.priceText(cashRisk) + ' USDT' + (s.risk?.initialRisk == null ? '（首单 1R）' : '') : '待确认';
        return `- 风险与结果：计划 RR ${plannedRR ? M.displayNumber(plannedRR) + 'R' : '未确认'} ｜ 目标盈亏比 ${targetRR ? M.displayNumber(targetRR) + 'R' : '未确认'} ｜ 初始风险 ${riskText} ｜ 实际 R（${(c.netR ?? s.cost.net) != null ? "含全部成本" : (c.afterFeesR ?? s.cost.beforeFunding) != null ? "扣手续费，未含资金费" : "原记录"}） ${actualR !== null && actualR !== undefined ? M.displayNumber(actualR) + 'R' : '未知'} ｜ 最高浮盈/浮亏 ${M.metricDisplayText(a.mfe)} / ${M.metricDisplayText(a.mae)}`;
      })(),
      `- 入场理由 / 计划补充：${v.thesis || '无'}`,
      ...(supplementText(r) ? ['- 手动补录（与成交档案分开）：' + supplementText(r)] : []),
      ...(r.extensions?.daily?.actionsTaken?.length ? ['- 持仓管理：' + r.extensions.daily.actionsTaken.join('、'),
        ...(!r.extensions.daily.actionsTaken.includes('全程未干预') ? ['操作时机、原因及备注：' + [r.extensions.daily.actionTiming, r.extensions.daily.actionReason, r.extensions.daily.actionNote].filter(Boolean).join(' · ')] : [])] : []),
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
      '- 分开判断计划执行与机会质量。只认当时采用的依据，不用成交后走势补证，不给提前挂单追加确认条件。',
      '- 区分主波段、内部波段和信号 K，说明做对的动作与主要问题。nextAction 只写一句「再遇到…，我会…」或继续执行。',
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
    for (const extKey of ['aiReview', 'finalReview', 'gdocArchive', 'screenshots', 'ruleMeta', 'daily']) {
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
    for (const k of ['aiReview', 'finalReview', 'gdocArchive', 'daily']) {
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

  // The calculation engine treats unknown extensions as incoming metadata.
  // A daily review belongs to the same user patch as the six-way rating.
  function mergeReview(prior, incoming) {
    const merged = E.mergeRecord(prior, incoming);
    if (prior?.extensions?.daily) merged.extensions.daily = { ...prior.extensions.daily };
    return incoming.provenance?.subjectivePatch ? merged : applyDailyQuality(merged);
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
        const mergedPatch = extractReviewPatch(mergeReview(newer, older));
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

  const api = {
    formatTradeFactsLines, buildAiTradePrompt, extractBalancedJsonObjects, parseAiEvaluation,
    encodeBase64Utf8, decodeBase64Utf8, extractReviewPatch, hasUserReviewContent,
    normalizeUserSyncPayload, userSyncDigest, mergeReview, mergeUserSyncPayloads
  };

  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.ReviewAiSync = api;
})(typeof globalThis !== 'undefined' ? globalThis : window);
