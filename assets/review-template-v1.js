(function (root) {
  'use strict';
  const KEY = 'tr-review-template-draft-v1';
  const empty = '未记录';
  const multiNames = ['htfTF', 'ltfTF', 'poi', 'required', 'structure', 'management'];
  const priceNames = ['entry', 'initialSL', 'initialTP', 'exit', 'plannedEntry', 'quantity', 'riskAmount', 'minRR'];
  const statusNames = {pending:'挂单未成交', open:'持仓中', partial:'部分平仓 / 留有残仓', closed:'已全部平仓'};
  const evidenceNames = {order:'精确原始委托', before:'开仓前明确文字记录', estimate:'图示 / 近似估值'};
  const basisNames = {Gross:'毛 R', 'After Fees Before Funding':'扣成交费，未含资金费', 'Net Including Funding':'净 R（已核实全部成本）'};
  const displayNames = {Long:'做多 Long', Short:'做空 Short', Bullish:'看多 Bullish', Bearish:'看空 Bearish', Neutral:'中性 Neutral', Trending:'趋势 Trending', Range:'区间 Range', Expansion:'扩张 Expansion', Compression:'收缩 Compression', Reversal:'反转 Reversal', Unclear:'不明确 Unclear', Yes:'Yes · 已出现', No:'No · 未出现', Partial:'Partial · 不充分', 'N/A':'不适用', 'Followed Plan':'按计划', Deviation:'有偏离', 'Before Entry':'原计划在交易前制定（本表为填写时点的记录）', Retrospective:'事后补建计划', single:'单次入场', multiple:'多次建仓 / 加仓'};
  const asText = value => typeof value === 'string' ? value.trim() : '';
  const list = value => Array.isArray(value) ? value.filter(v => typeof v === 'string' && v) : [];
  const number = value => asText(value) !== '' && Number.isFinite(Number(value)) ? Number(value) : null;
  const text = value => asText(value) || empty;
  const join = value => list(value).length ? list(value).join(' + ') : empty;
  const translated = value => displayNames[value] || text(value);
  const symbol = v => v.symbol === 'other' ? text(v.customSymbol) : text(v.symbol);
  const time = value => asText(value) ? value.replace('T', ' ') : empty;
  const withR = value => number(value) === null ? empty : asText(value) + 'R';
  const isPending = v => v.status === 'pending';
  const isClosed = v => v.status === 'closed';
  const actual = (v, name) => isPending(v) ? '' : asText(v[name]);

  function normalizeNone(values, last) {
    const v = [...new Set(list(values))];
    if (last === 'None' && v.includes('None')) return ['None'];
    return v.includes('None') && v.length > 1 ? v.filter(x => x !== 'None') : v;
  }

  function targetR(v) {
    const entry = number(v.entry), sl = number(v.initialSL), tp = number(v.initialTP);
    if (isPending(v) || v.entryComposition !== 'single' || !['order','before'].includes(v.slEvidence)) return null;
    if (![entry, sl, tp].every(n => n !== null && n > 0) || !['Long','Short'].includes(v.direction)) return null;
    const sign = v.direction === 'Long' ? 1 : -1;
    if (sign * (entry - sl) <= 0 || sign * (tp - entry) <= 0) return null;
    return sign * (tp - entry) / Math.abs(entry - sl);
  }

  function warnings(v) {
    const out = [];
    for (const name of priceNames) {
      if (asText(v[name]) && (number(v[name]) === null || number(v[name]) <= 0)) out.push('价格、仓位和风险金额应大于 0，请核对录入值。');
    }
    for (const name of ['mfe','mae','equityPeakR']) {
      if (asText(v[name]) && (number(v[name]) === null || number(v[name]) < 0)) out.push('MFE、MAE 和收益峰值以非负 R 记录；未知请留空。');
    }
    const entry = number(v.entry), sl = number(v.initialSL), tp = number(v.initialTP);
    if (entry !== null && sl !== null && ['Long','Short'].includes(v.direction)) {
      if ((v.direction === 'Long' && sl >= entry) || (v.direction === 'Short' && sl <= entry)) out.push('初始 SL 位于不符合所选方向的一侧，参考 R 暂不计算。');
    }
    if (entry !== null && tp !== null && ['Long','Short'].includes(v.direction)) {
      if ((v.direction === 'Long' && tp <= entry) || (v.direction === 'Short' && tp >= entry)) out.push('原始 TP 位于不符合所选方向的一侧，请核对。');
    }
    if (v.entryTime && v.exitTime && v.exitTime < v.entryTime) out.push('最终清仓时间早于开仓时间，请核对。');
    if (v.strategyExitTime && v.entryTime && v.strategyExitTime < v.entryTime) out.push('策略退出时间早于实际开仓，请核对。');
    if (v.strategyExitTime && v.exitTime && v.strategyExitTime > v.exitTime) out.push('策略退出晚于最终清仓时间，请核对残仓记录。');
    if (isClosed(v) && !asText(v.exitTime)) out.push('状态已全部平仓，但最终清仓时间未记录。');
    if (isPending(v) && (['entry','exit','entryTime','exitTime','actualR','mfe','mae','equityPeakR','strategyExitTime','quantity','fees','funding','managementNotes'].some(k => asText(v[k])) || list(v.management).length)) out.push('状态为未成交，实际成交字段存在冲突；截图和文字不把这些值当作已成交事实。');
    if (v.entryComposition === 'multiple') out.push('多次建仓须逐腿保留原始 SL 和风险预算，不按最终均价反推初始 R。');
    if (v.slEvidence === 'estimate') out.push('初始 SL 为图示 / 近似估值，不能纳入严格 R 统计。');
    if (v.reviewModel === 'LTF Confirmation' && list(v.required).includes('None')) out.push('LTF Confirmation 模型与“无需这些确认”存在歧义，请核对原计划；不自动改成符合规则。');
    if ((list(v.required).includes('None') && list(v.required).length > 1) || (list(v.structure).includes('None') && list(v.structure).length > 1)) out.push('None 不能与同组其他条件并选。');
    if (isClosed(v) && number(v.actualR) !== null && asText(v.quality)) {
      const r = number(v.actualR);
      if ((v.quality.endsWith('Win') && r <= 0) || (v.quality.endsWith('Loss') && r >= 0)) out.push('人工质量标签与手填实际 R 的胜负不一致，请核对。');
    }
    if (!isClosed(v) && asText(v.quality)) out.push('未全部结束的交易暂不套用胜负四象限；质量标注保留为待核查。');
    return [...new Set(out)];
  }

  function cardModel(v) {
    const rr = targetR(v);
    const status = statusNames[v.status] || empty;
    const outcome = isPending(v) ? '不适用（未成交）' : isClosed(v) ? withR(v.actualR) : asText(v.actualR) ? withR(v.actualR) + '（未结束）' : empty;
    const mistake = v.mistake === 'None' ? '人工确认无主要问题' : v.mistake === 'other' ? '其他 · 见问题经过' : text(v.mistake);
    return { symbol:symbol(v), direction:translated(v.direction), status,
      prices: isPending(v) ? [['计划入场',text(v.plannedEntry)],['计划 SL',text(v.initialSL)],['计划 TP',text(v.initialTP)],['实际成交','未成交']] : [['实际入场',text(v.entry)],['初始 SL',text(v.initialSL)],['原始 TP',text(v.initialTP)],['实际出场',text(v.exit)]],
      target:rr === null ? '未确认' : rr.toFixed(2) + 'R（参考）',
      outcome, quality:isClosed(v) ? text(v.quality) : asText(v.quality) ? v.quality + '（待核查）' : '未判定',
      mistake, warnings:warnings(v) };
  }

  function buildText(v, generatedAt) {
    const c = cardModel(v), lines = [];
    const add = (label,value) => lines.push('【' + label + '】' + (value || empty));
    lines.push(c.symbol + ' ' + (asText(v.direction) || empty) + '｜' + (isClosed(v) ? withR(v.actualR) : c.status));
    add('状态', {pending:'Pending / 未成交',open:'Open / 持仓中',partial:'Open / 未完全平仓',closed:'Closed / 已平仓'}[v.status]);
    add('交易时间', '开仓：' + time(actual(v,'entryTime')) + '；最终清仓：' + time(actual(v,'exitTime')) + '；北京时间 UTC+8');
    add('Exchange', text(v.exchange)); add('品种类型', text(v.instrumentType));
    add('执行', '实际 Entry：' + text(actual(v,'entry')) + '；初始 SL：' + (isPending(v) ? '未成交，见计划 SL' : text(v.initialSL)) + '；Exit：' + text(actual(v,'exit')));
    add('初始 SL 依据', evidenceNames[v.slEvidence] || empty);
    add('原始 TP', isPending(v) ? '未成交，见计划 TP' : text(v.initialTP));
    if (isPending(v)) { add('Planned SL', text(v.initialSL)); add('Planned TP', text(v.initialTP)); }
    add('Planned Entry', text(v.plannedEntry)); add('Plan Timing', text(v.planTiming));
    add('参考目标 R（按实际入场价格计算）', c.target);
    add('仓位构成', translated(v.entryComposition));
    add('Position Size', text(actual(v,'quantity')) + (actual(v,'quantity') ? ' ' + text(v.quantityUnit) : ''));
    add('风险金额', text(v.riskAmount)); add('Min RR', text(v.minRR)); add('多档目标 / 原始风险说明', text(v.planNotes));
    add('Review Model', text(v.reviewModel)); add('Confirmation Mode', text(v.confirmationMode));
    add('Required Confirmations', join(v.required)); add('Order Type', isPending(v) ? '未成交，实际方式未记录' : text(v.orderType));
    if (isPending(v) && v.orderType) add('未成交委托方式（待核对）', v.orderType);
    add('HTF 使用周期', join(v.htfTF)); add('LTF 使用周期', join(v.ltfTF));
    add('HTF Bias', text(v.htfBias)); add('Market Condition', text(v.marketCondition));
    add('HTF POI', join(v.poi)); add('流动性被扫', text(v.sweep)); add('Displacement', text(v.displacement));
    add('结构变化', join(v.structure)); add('Entry Trigger', text(v.trigger)); add('Invalidation 依据', text(v.invalidation));
    add('入场原因', text(v.thesis)); add('Execution Adherence', text(v.adherence)); add('Should I Take This Trade', text(v.shouldTake));
    if (isClosed(v)) add('结果', '已平仓；Actual R：' + withR(v.actualR));
    else if (!isPending(v)) add('已实现 R（未结束，非最终结果）', withR(v.actualR));
    add('Trade Quality', isClosed(v) ? text(v.quality) : '未判定');
    add('Primary Mistake', v.mistake && !['None','other'].includes(v.mistake) ? v.mistake : empty);
    add('主要问题', c.mistake); add('Cause Chain', text(v.cause)); add('做得好的', text(v.didWell)); add('下次规则', text(v.nextAction));
    add('Management Style', isPending(v) ? empty : join(v.management)); add('交易管理', text(actual(v,'managementNotes')));
    add('实际策略退出时间', time(actual(v,'strategyExitTime')));
    add('MFE', withR(actual(v,'mfe'))); add('MAE', withR(actual(v,'mae'))); add('真实收益峰值（已实现 + 剩余浮盈）', withR(actual(v,'equityPeakR')));
    add('R 成本口径', basisNames[v.rBasis] || empty); add('手续费现金流 USDT', text(actual(v,'fees'))); add('资金费现金流 USDT', text(actual(v,'funding')));
    add('本表整理时间', (generatedAt || empty) + '；本表整理时间不能证明计划在开仓前制定');
    if (c.warnings.length) add('记录待核查', c.warnings.join('；'));
    return lines.join('\n');
  }

  const api = { number, normalizeNone, targetR, warnings, cardModel, buildText };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.ReviewTemplate = api;
  if (typeof document === 'undefined') return;

  const form = document.getElementById('review-form');
  if (!form) return;
  const byId = id => document.getElementById(id);
  const controls = [...form.elements].filter(el => el.name);
  const names = [...new Set(controls.map(el => el.name))];
  let timer, generatedAt = '', mode = 'edit';
  const now = () => new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit'}).format(new Date());
  function read() {
    const data = {};
    for (const name of names) {
      const els = controls.filter(el => el.name === name);
      if (multiNames.includes(name)) data[name] = els.filter(el => el.checked).map(el => el.value);
      else if (els[0].type === 'radio') data[name] = els.find(el => el.checked)?.value || '';
      else data[name] = els[0].value;
    }
    return data;
  }
  function restore(values) {
    for (const el of controls) {
      const value = values[el.name];
      if (el.type === 'checkbox') el.checked = list(value).includes(el.value);
      else if (el.type === 'radio') el.checked = typeof value === 'string' && value === el.value;
      else if (typeof value === 'string') el.value = value;
    }
    for (const name of ['required','structure']) {
      const values = normalizeNone(read()[name]);
      controls.filter(el => el.name === name).forEach(el => el.checked = values.includes(el.value));
    }
  }
  function save() {
    try { localStorage.setItem(KEY,JSON.stringify({version:1,values:read()})); byId('draft-status').textContent='草稿已保存 · 当前浏览器'; }
    catch (e) { byId('draft-status').textContent='草稿保存不可用，请保留截图或复制记录'; }
  }
  function notice(message) {
    byId('notice').textContent = message; byId('notice').hidden = !message;
  }
  function update() {
    const v=read(), rr=targetR(v), notes=warnings(v);
    byId('custom-symbol-field').hidden=v.symbol!=='other';
    byId('target-r').textContent=rr===null?'待确认':rr.toFixed(2)+'R';
    byId('target-r-note').textContent=rr===null?'需方向、准确原始 SL、单次入场及价格记录；不使用移动 SL。':'按实际入场、初始 SL 与原 TP 推算，不是记录在案的计划 RR。';
    byId('price-warning').hidden=notes.length===0;
    byId('price-warning').textContent=notes.join(' ');
  }
  function el(tag,cls,value) {const n=document.createElement(tag);if(cls)n.className=cls;if(value!==undefined)n.textContent=value;return n;}
  function valueClass(value) {return [empty,'未判定','未确认'].includes(value)?'unrecorded':'';}
  function facts(title,items) {
    const section=el('section','card-block');section.append(el('h3','',title));
    const dl=el('dl');dl.style.margin='0';
    for (const [label,value] of items) {const line=el('div','fact-line');line.append(el('dt','',label),el('dd',valueClass(value),value));dl.append(line);}
    section.append(dl);return section;
  }
  function renderCard(v) {
    const c=cardModel(v), card=byId('review-card');card.replaceChildren();
    const head=el('header','card-head'),title=el('div'),side=el('div','card-side');
    title.append(el('div','card-overline','TRADING REVIEW / 单笔复盘'),el('h2','',c.symbol+' · '+c.direction));
    side.append(el('strong','',text(v.exchange)+' · '+text(v.instrumentType)),el('div','',isPending(v)?'未成交计划':'开仓 '+time(v.entryTime)),el('div','',isPending(v)?'':'最终清仓 '+time(v.exitTime)),el('span','card-status',c.status));
    head.append(title,side);card.append(head);
    const prices=el('div','card-price-grid');for(const [label,value]of c.prices){const item=el('div','price-item');item.append(el('span','',label),el('b',valueClass(value),value));prices.append(item);}card.append(prices);
    const meta=el('div','card-meta');meta.append(el('span','', 'SL 依据：'+(evidenceNames[v.slEvidence]||empty)),el('span','','仓位：'+translated(v.entryComposition)),el('span','','参考目标：'+c.target));card.append(meta);
    const grid=el('div','card-plan-grid');
    grid.append(facts('PLAN / 为什么做', [['模型',text(v.reviewModel)],['计划确认',text(v.confirmationMode)],['HTF / Bias',join(v.htfTF)+' / '+translated(v.htfBias)],['市场 / POI',translated(v.marketCondition)+' / '+join(v.poi)],['必需确认',join(v.required)],['失效依据',text(v.invalidation)]]));
    grid.append(facts('EXECUTION / 怎么执行', [['实际下单',isPending(v)?'未成交，实际方式未记录':text(v.orderType)],['LTF 周期',join(v.ltfTF)],['Sweep / 位移',translated(v.sweep)+' / '+translated(v.displacement)],['结构变化',join(v.structure)],['实际触发',text(v.trigger)],['执行遵循',translated(v.adherence)]]));card.append(grid);
    const thesis=el('p','card-statement');thesis.append(el('span','','交易逻辑'),document.createTextNode(text(v.thesis)));card.append(thesis);
    const result=el('div','card-result-grid');for(const [label,value]of [[isClosed(v)?'手填实际 R':'已记录 R / 状态',c.outcome],['人工质量',c.quality],['价格 MFE / MAE',withR(actual(v,'mfe'))+' / '+withR(actual(v,'mae'))],['真实收益峰值',withR(actual(v,'equityPeakR'))]]){const item=el('div','result-item');item.append(el('span','',label),el('b',valueClass(value),value));result.append(item);}card.append(result);
    const review=el('div','review-lines');for(const [label,value,cls]of [['做得好的',text(v.didWell),''],['主要问题',c.mistake+(asText(v.cause)?' · '+v.cause:''),''],['下次只改一件事',text(v.nextAction),'next']]){const row=el('div','review-line '+cls);row.append(el('b','',label),el('p',valueClass(value),value));review.append(row);}card.append(review);
    const optional=[];
    if(v.plannedEntry||v.planTiming||v.minRR||v.planNotes)optional.push(['计划补充','计划 Entry '+text(v.plannedEntry)+'；原计划时点 '+translated(v.planTiming)+'；最低 RR '+text(v.minRR)+(v.planNotes?'；'+v.planNotes:'')]);
    if(!isPending(v)&&(v.quantity||v.riskAmount))optional.push(['仓位 / 风险',text(v.quantity)+(v.quantity?' '+text(v.quantityUnit):'')+'；初始风险金额 '+text(v.riskAmount)+' USDT']);
    if(!isPending(v)&&(list(v.management).length||v.managementNotes||v.strategyExitTime))optional.push(['实际管理',join(v.management)+(v.strategyExitTime?'；策略退出 '+time(v.strategyExitTime):'')+(v.managementNotes?'；'+v.managementNotes:'')]);
    if(!isPending(v)&&(v.fees||v.funding||v.rBasis))optional.push(['成本口径',(basisNames[v.rBasis]||'未确认')+'；成交费现金流 '+text(v.fees)+'；资金费现金流 '+text(v.funding)+'（USDT）']);
    if(v.shouldTake)optional.push(['该不该做',({Yes:'应该做',No:'不该做',Borderline:'边缘单'})[v.shouldTake]||empty]);
    for(const [label,value]of optional){const p=el('p','card-optional');p.append(el('span','',label),document.createTextNode(value));card.append(p);}
    if(c.warnings.length)card.append(el('p','card-alert','待核查：'+c.warnings.join(' ')));
    const foot=el('footer','card-foot');foot.append(el('span','','时间：北京时间 UTC+8 · 未记录不等于 0 / No'),el('span','','整理于 '+generatedAt+' · 不证明计划事前制定'));card.append(foot);
  }
  function setMode(next) {
    const v=read();
    if(next==='card') {
      const bad=controls.find(input=>input.validity&&input.validity.badInput);
      if(bad){notice('有数字格式无法识别，请修正或留空。');bad.focus();return;}
      generatedAt=now();renderCard(v);
    }
    mode=next;document.body.classList.toggle('capture',next==='card');
    form.hidden=next==='card';byId('screenshot-view').hidden=next!=='card';
    byId('edit-mode').setAttribute('aria-pressed',String(next==='edit'));byId('card-mode').setAttribute('aria-pressed',String(next==='card'));
    notice('');window.scrollTo({top:0,behavior:'instant'});
  }
  async function copyRecord() {
    const v=read(),stamp=mode==='card'?generatedAt:now();
    const output=buildText(v,stamp);
    try {await navigator.clipboard.writeText(output);notice('文字记录已复制，可与图表截图一起发给复盘对话。');}
    catch(e){
      const area=el('textarea');area.value=output;area.setAttribute('aria-label','待复制的文字记录');document.body.append(area);area.select();
      let done=false;try{done=document.execCommand('copy');}catch(error){}area.remove();
      if(done)notice('文字记录已复制。');
      else {notice('当前浏览器不支持自动复制。下方文本可全选后复制。');const box=el('textarea');box.value=output;box.readOnly=true;box.rows=12;box.setAttribute('aria-label','可手动复制的文字记录');byId('notice').append(box);box.focus();box.select();}
    }
  }
  form.addEventListener('submit',event=>event.preventDefault());
  form.addEventListener('input',event=>{
    const field=event.target;
    if(['required','structure'].includes(field.name)&&field.checked){const values=normalizeNone(read()[field.name],field.value);controls.filter(el=>el.name===field.name).forEach(el=>el.checked=values.includes(el.value));}
    update();clearTimeout(timer);timer=setTimeout(save,180);
  });
  for(const id of ['generate','generate-bottom','card-mode'])byId(id).onclick=()=>setMode('card');
  for(const id of ['edit-mode','return-edit'])byId(id).onclick=()=>setMode('edit');
  byId('copy-record').onclick=copyRecord;
  function resetDraft() {
    clearTimeout(timer);form.reset();generatedAt='';
    try{localStorage.removeItem(KEY);}catch(e){}
    byId('reset-confirm').hidden=true;byId('draft-status').textContent='新的一笔 · 尚未保存';update();setMode('edit');
  }
  byId('new-trade').onclick=()=>{
    if(controls.some(c=>c.type==='checkbox'||c.type==='radio'?c.checked:asText(c.value))){byId('reset-confirm').hidden=false;byId('cancel-reset').focus();return;}
    resetDraft();
  };
  byId('confirm-reset').onclick=resetDraft;
  byId('cancel-reset').onclick=()=>{byId('reset-confirm').hidden=true;byId('new-trade').focus();};
  try {const saved=JSON.parse(localStorage.getItem(KEY)||'null');if(saved?.version===1&&saved.values&&typeof saved.values==='object'){restore(saved.values);byId('draft-status').textContent='已恢复当前浏览器的上一份草稿';}}
  catch(e){byId('draft-status').textContent='未恢复草稿；可以直接填写';}
  update();
  root.addEventListener('beforeunload',()=>{if(controls.some(c=>c.type==='checkbox'||c.type==='radio'?c.checked:asText(c.value)))save();});
})(typeof globalThis !== 'undefined' ? globalThis : window);
