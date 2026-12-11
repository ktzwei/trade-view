(function (root) {
  'use strict';
  const M = typeof module === 'object' && module.exports ? require('./review-template-model.js') : root.ReviewModel;
  const E=typeof module==='object'&&module.exports?require('./review-template-engine.js'):root.ReviewEngine;
  // Pure UI helpers keep the V2 archive envelope and data precision unchanged.
  function compactHistory(history,limit=40){
    if(!Array.isArray(history))throw Error('历史草稿必须为数组。');
    const ordered=history.map((item,index)=>{const r=item?.record;if(!r||typeof r!=='object'||Array.isArray(r)||!Object.keys(r).length)throw Error('历史草稿结构无效。');M.normalize(r);return {item,index,time:Date.parse(item.archivedAt||r.updatedAt||'')};}).sort((a,b)=>Number.isFinite(a.time)&&Number.isFinite(b.time)?a.time-b.time||a.index-b.index:a.index-b.index);
    const seen=new Set(),out=[];
    for(const {item} of ordered.reverse()){const {updatedAt,research,...snapshot}=item.record,key=E.stable(snapshot);if(seen.has(key))continue;seen.add(key);out.push(item);if(out.length>=limit)break;}
    return out.reverse();
  }
  function issueLevel(message){return /SL 来源为用户|人工评级缺少依据|尚未结束.*评级|图示估算|多次建仓逐腿|幅度为原始百分比估算|当前 Entry.*旧回算|回算.*待|心理标签冲突/.test(message)?'info':'warning';}
  M.compactHistory=compactHistory;M.issueLevel=issueLevel;
  if (typeof module === 'object' && module.exports) module.exports = M;
  else root.ReviewTemplate = M;
  if (typeof document === 'undefined') return;
  const form = document.getElementById('review-form');
  if (!form) return;
  const KEY='tr-review-template-draft-v2', OLD_KEY='tr-review-template-draft-v1', HISTORY='tr-review-template-history-v2', REVIEWS='tr-review-template-records-v2';
  const byId=id=>document.getElementById(id);
  const el=(tag,cls,value)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(value!==undefined)n.textContent=value;return n;};
  const stamp=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit'}).format(new Date());
  const asValue=v=>v===null||v===undefined?'':String(v);
  const options=o=>(o||[]).map(x=>Array.isArray(x)?x:[x,x]);
  const fieldLabels={symbol:'品种',customSymbol:'具体合约代码',instrument:'行情合约',exchange:'交易所',instrumentType:'品种类型',status:'交易状态',direction:'方向',entryTime:'实际开仓时间',exitTime:'最终清仓时间',entry:'实际 Entry',plannedEntry:'计划 Entry',initialSL:'原始 SL',initialTP:'原始 TP',slEvidence:'SL 证据',entryComposition:'入场构成',quantity:'首单初始数量',quantityUnit:'数量单位',riskAmount:'手填风险金额',minRR:'最低 RR',planTiming:'计划记录时点',planNotes:'计划补充',htfBias:'方向倾向',poi:'POI 类型',orderType:'实际下单方式',reviewModel:'策略模型',thesis:'交易逻辑',actualR:'已记录实际 R',rBasis:'已记录 R 成本口径',fees:'成交费现金流 USDT',funding:'资金费现金流 USDT',adherence:'执行遵循',shouldTake:'该不该做',quality:'人工评级',mistake:'实际规则问题',cause:'问题经过',didWell:'做得好的',nextAction:'下次只改一件事',managementNotes:'管理补充',strategyExitTime:'策略退出时间',mfe:'旧版手填 MFE',mae:'旧版手填 MAE',equityPeakR:'旧版手填收益峰值'};
  Object.assign(M.labelMap,fieldLabels);
  let record=M.normalize({version:2,values:{}}), timer, mode='edit', generatedAt='', pendingAction=null, fullCard=false;
  const catalog=[],catalogIndex=new Map(),marketCache=new Map();let activeMarket=null,calcTimer,loadingMarketId='',marketSequence=0;
  let restored=false, protectedDraftRaw=null,researchMode=false,manualBasics=false,expandedTradeId='';
  const fmt=M.displayNumber,metric=M.metricDisplayText;
  const qty=value=>M.n(value)===null?M.str(value):M.n(value).toLocaleString('en-US',{maximumFractionDigits:10});
  const price=value=>{
    const number=M.n(value),tick=M.n(record.extensions.contractMetadata?.tickSz);
    if(number===null||Math.abs(number)<1||!(tick>0))return M.priceDisplayText(value);
    const precision=Math.min(10,Math.max(2,Math.ceil(-Math.log10(tick))));
    return number.toLocaleString('en-US',{maximumFractionDigits:precision});
  };
  const time=M.displayTime;
  function notice(message,kind='info'){const n=byId('notice');n.textContent=message;n.hidden=!message;n.dataset.kind=kind;}
  function definitionField(def, row=false){
    const choice=def.type==='multi',label=el(choice?'fieldset':'label',choice?'choice-field':'');
    label.append(el(choice?'legend':'span','',def.label));
    if(choice){
      const choices=el('div','choices'+(def.type==='multi'?'':' pills'));
      for(const [value,title]of options(def.options)){const l=el('label'),c=el('input');c.type='checkbox';c.name=def.name;c.value=value;const text=el('span','',M.ENTRY_LABELS[def.name]?.[value]||title),definition=def.name==='entryMethods'?M.ENTRY_METHODS.find(x=>x.value===value):def.name==='reviewModels'?M.PERSONAL_SETUPS.find(x=>x.value===value):null;if(definition){text.replaceChildren(el('strong','',definition.label),el('small','',definition.summary));}l.append(c,text);choices.append(l);}label.append(choices);return label;
    }
    const control=el(def.type==='select'?'select':def.type==='textarea'?'textarea':'input');
    if(row)control.dataset.rowField=def.name;else control.name=def.name;
    if(def.type==='select'){control.append(new Option('未知 / 未记录',''));for(const [value,title]of options(def.options))control.append(new Option(M.ENTRY_LABELS[def.name]?.[value]||title,value));}
    else if(def.type==='textarea'){control.rows=2;control.maxLength=1600;}
    else{control.type=def.type;if(def.type==='number')control.step='any';if(def.type==='datetime-local')control.step='1';else if(def.type==='text')control.maxLength=400;}
    if(def.readonly)control.readOnly=true;control.dataset.label=def.label;label.append(control);return label;
  }
  function mount(id,defs){const target=byId(id);for(const def of defs)target.append(definitionField(def));}
  mount('plan-category',M.FIELDS.basic.filter(f=>f.name==='tradeCategory'));
  mount('basic-fields',M.FIELDS.basic.filter(f=>f.name!=='tradeCategory'));
  mount('risk-fields',M.FIELDS.risk);
  mount('logic-basic-fields',M.FIELDS.logic.filter(f=>f.name==='entryMethods'));
  mount('strategy-fields',M.FIELDS.logic.filter(f=>f.name==='reviewModels').map(f=>({...f,options:M.PERSONAL_SETUPS.map(x=>[x.value,x.label])})));
  mount('reference-model-fields',M.FIELDS.logic.filter(f=>f.name==='reviewModels').map(f=>({...f,label:'通用模型与位置标签 · 可多选',options:f.options.filter(([key])=>key!=='LTF Confirmation'&&!M.PERSONAL_SETUPS.some(x=>x.value===key))})));
  mount('entry-condition-fields',M.FIELDS.logic.filter(f=>f.name==='entryConditions'));
  mount('legacy-entry-fields',M.FIELDS.logic.filter(f=>f.name==='entryModel'));
  mount('timeframe-fields',M.FIELDS.logic.filter(f=>['biasTF','poiTF','executionTF'].includes(f.name)));
  mount('logic-advanced-fields',M.FIELDS.logic.filter(f=>!['entryModel','entryMethods','reviewModels','entryConditions','biasTF','poiTF','executionTF'].includes(f.name)));
  mount('management-fields',M.FIELDS.management);
  mount('result-basic-fields',M.FIELDS.result.filter(f=>f.name!=='costNotes'));
  mount('result-advanced-fields',M.FIELDS.result.filter(f=>f.name==='costNotes'));
  mount('review-fields',M.FIELDS.review);
  for(const control of flatControls()){
    const labels=M.ENTRY_LABELS[control.name];if(!labels)continue;
    if(control.tagName==='SELECT')for(const option of control.options)if(labels[option.value])option.textContent=labels[option.value];
    if(control.type==='checkbox'||control.type==='radio'){const text=control.closest('label')?.querySelector('span');if(text&&labels[control.value])text.textContent=labels[control.value];}
  }
  function renderEntryGuide(){
    const personal=byId('personal-guide-content');personal.append(el('p','hint','以下来自《交易复盘》的已写明流程。HTF = 高周期，LTF = 低周期，POI = 计划关注区；流程可因分笔执行而组合，条件仍按本笔事前约定。'));
    for(const setup of M.PERSONAL_SETUPS){
      const d=el('details','guide-item'),dl=el('dl','setup-rules');d.append(el('summary','',setup.label+' · '+setup.status));
      for(const [label,text]of [['前提与步骤',setup.conditions],['实际触发',setup.trigger],['失效与止损','必须记录本笔原计划的结构失效点；Swing 高低点与 OB 边界是不同止损模型，不事后放宽止损维持原仓位。'],['目标与风险','目标对应流动性、Swing、IMB 或高周期目标；最低 RR 按当时生效规则。'],['适用边界',setup.boundary],['原文例子',setup.examples]]){const row=el('div');row.append(el('dt','',label),el('dd','',text));dl.append(row);}d.append(dl);personal.append(d);
    }
    personal.append(el('p','hint','最近的 CL 12/7 是“信号阳线反应 → 等回调 → 参考该信号 K 高点附近入场”的单笔实例；原文明确位置灵活，不固定为阳线 50%、IMB 或 OTE，也不推广为所有交易的规则。'));
    personal.append(el('p','hint','文档 11/1 补充的当前 RR 筛选为严格 > 1.5R；10/19 BTC 的历史门槛为 > 1R。开头助手约定另有“达到阈值”的措辞，等号边界需保留这处差异，实际复盘依本笔事前明确规则。'));
    const source=el('a','guide-source','查看 Google《交易复盘》原文 ↗');source.href=M.MODEL_DOC_URL;source.target='_blank';source.rel='noopener noreferrer';personal.append(source);
    const target=byId('entry-guide-content');target.append(el('h3','','进场方式 · 本项目定义'));
    for(const method of M.ENTRY_METHODS){const d=el('details','guide-item');d.append(el('summary','',method.label+' · '+method.value),el('p','',method.detail));target.append(d);}
    target.append(el('h3','','策略与框架 · 核心识别要点'));
    for(const [key,title]of M.ICT_SETUPS.filter(([key])=>!['HTF POI','LTF Confirmation'].includes(key))){const guide=M.SETUP_GUIDES[key],d=el('details','guide-item');d.append(el('summary','',title+' · '+key),el('p','',guide.conditions),el('p','guide-boundary','边界：'+guide.boundary));if(guide.source){const a=el('a','guide-source',guide.sourceLabel+' ↗');a.href=guide.source;a.target='_blank';a.rel='noopener noreferrer';d.append(a);}target.append(d);}
  }
  renderEntryGuide();
  function updateEntrySelection(r){
    const methods=M.entrySelections(r,'entryMethods'),models=M.entrySelections(r,'reviewModels'),conditions=M.entrySelections(r,'entryConditions'),reference=models.filter(key=>!M.PERSONAL_SETUPS.some(x=>x.value===key));
    byId('entry-combination').textContent=models.length?'本笔已记录：'+M.entryChoiceText('reviewModels',models):'本笔流程尚未确认，可先留空；不会从旧进场方式自动推断。';
    byId('method-selection').textContent=methods.length?M.entryChoiceText('entryMethods',methods):'未记录';
    byId('strategy-selection').textContent=reference.length?M.entryChoiceText('reviewModels',reference):'未添加';
    byId('condition-selection').textContent=conditions.length?'已选 '+conditions.length+' 项':'未记录';
  }
  form.querySelectorAll('[type="datetime-local"]').forEach(c=>c.step='1');
  const OBJECTIVE=['symbol','customSymbol','exchange','instrumentType','status','direction','entryTime','exitTime','entry','exit','quantity','entryComposition','quantityUnit','riskAmount','quantityEvidence','pointValue','contractEvidence','contractType','actualR','rBasis','fees','funding','grossPnl','atr','atrPeriod','mfe','mae','equityPeakR','movedSL','stopFillPrice','poiTouches','poiLow','poiHigh','poiFormedTime','poiRetestTime','tradeId','slEvidence','tpEvidence','orderType','strategyExitTime','resultStatus','costNotes','entryModel','reviewModel'];
  const NUMERIC_OUTPUTS=new Set(['actualR','entry','exit','quantity','riskAmount','pointValue','fees','funding','grossPnl','atr','atrPeriod','mfe','mae','equityPeakR','movedSL','stopFillPrice','poiLow','poiHigh','price','recordedRemaining','newSL']);
  function readonlyField(control){
    if(control.dataset.autoLocked)return;control.dataset.autoLocked='true';control.hidden=true;control.disabled=true;
    const label=control.type==='radio'?control.closest('fieldset'):control.closest('label');if(!label)return;
    if(control.type==='radio'){const choices=label.querySelector('.choices');if(choices)choices.hidden=true;if(label.querySelector('[data-auto-name="direction"]'))return;}
    const output=el('output','auto-value');output.dataset.autoName=control.name||control.dataset.rowField;
    if(control.dataset.rowField)output.dataset.autoRow=control.closest('[data-row-id]')?.dataset.rowId;
    label.append(output);
  }
  flatControls().filter(c=>OBJECTIVE.includes(c.name)).forEach(readonlyField);
  const mistakes=form.querySelector('[name="mistake"]');['FOMO','Revenge Trade'].forEach(value=>{const option=[...mistakes.options].find(o=>o.value===value);if(option)option.remove();});
  function updateObjectiveOutputs(r){
    const research=M.summary(r).research,a=research.automatic||{},account=research.account||{};
    document.querySelectorAll('[data-auto-name]').forEach(output=>{
      const key=output.dataset.autoName,e=output.dataset.autoRow?[...r.events,...r.riskLegs,...r.targets].find(e=>e.id===output.dataset.autoRow):null;
      let value=e?e[key]:r.values[key];
      if(!e&&key==='actualR')value=account.netR??account.afterFeesR??M.cost(r).net??M.cost(r).beforeFunding;
      if(!e&&key==='resultStatus'){const result=account.netR;value=M.noFill(r.values)?'不适用':r.values.status!=='closed'?'未结束':result===null||result===undefined?'成本未知':Math.abs(result)<1e-8?'保本':result>0?'盈利':'亏损';}
      if(!e&&key==='atr')value=a.atr;if(!e&&key==='atrPeriod')value=14;
      if(!e&&key==='riskAmount')value=M.risk(r).initialRisk;
      if(key==='direction')value=r.values.direction==='Long'?'做多 Long':r.values.direction==='Short'?'做空 Short':null;
      output.textContent=NUMERIC_OUTPUTS.has(key)&&M.n(value)!==null?(key==='actualR'?M.rText(value):['quantity','recordedRemaining'].includes(key)?qty(value):price(value)):displayValue(key,value);
      output.classList.toggle('unknown',!valPresent(value));
    });
  }
  const MANUAL_FIELDS=new Set(['symbol','customSymbol','exchange','instrumentType','status','direction','entryTime','exitTime','entry','exit','quantity','entryComposition']);
  function updateBasicLocks(r){
    manualBasics=!catalogIndex.has(r.tradeId)&&!r.provenance.fills?.length&&!r.extensions.marketFile&&!Object.keys(r.provenance.importMapping||{}).length;
    const manual=byId('manual-basic');manual.hidden=!manualBasics&&!researchMode;manual.querySelector('summary').textContent=manualBasics?'填写新交易的基础信息':'成交基础信息 · 自动读取';if(researchMode||manualBasics&&!r.values.symbol)manual.open=true;
    flatControls().filter(c=>MANUAL_FIELDS.has(c.name)).forEach(c=>{
      const locked=!manualBasics;c.hidden=locked;c.disabled=locked;
      const field=c.type==='radio'?c.closest('fieldset'):c.closest('label');field.querySelectorAll('[data-auto-name]').forEach(output=>output.hidden=!locked);
      if(c.type==='radio')field.querySelector('.choices').hidden=locked;
    });
  }
  function setResearchMode(full){
    researchMode=!!full;document.body.dataset.reviewScope=full?'research':'simple';
    byId('simple-review').setAttribute('aria-pressed',String(!full));byId('full-research').setAttribute('aria-pressed',String(full));
    form.querySelectorAll('.event-advanced').forEach(d=>d.open=full);
    const stats=M.eventStats(read()),mid=record.events.some((e,i)=>e.kind==='add'||e.kind==='adjust'||e.kind==='exit'&&stats[i]?.remaining>1e-9);
    byId('section-4').open=full||mid;updateBasicLocks(read());mountResearchCharts();
  }
  function renderSummary(r,s){
    const v=r.values,a=s.research.actual||{},account=s.research.account||{},net=account.netR??s.cost.net,after=account.afterFeesR??s.cost.beforeFunding,recorded=M.n(v.actualR),actual=net??after??recorded;
    const label=net!==null&&net!==undefined?'实际净 R':after!==null&&after!==undefined?'R · 扣费未含资金费':'已记录 R';
    const summary=byId('summary-line');summary.replaceChildren();
    const empty=M.noFill(v),heading=el('div','trade-heading'),identity=el('div','trade-identity');
    identity.append(el('h2','',[v.symbol==='other'?v.customSymbol:v.symbol,v.direction==='Long'?'做多':v.direction==='Short'?'做空':''].filter(Boolean).join(' · ')||'新的一笔'),el('span','trade-state',displayValue('status',v.status)));
    const result=el('div','trade-performance');result.append(el('strong','',empty?'未成交':actual===null||actual===undefined?'R 未知':M.rText(actual)),el('span','',label));heading.append(identity,result);
    const dates=el('p','trade-dates',empty?'未成交':time(v.entryTime)+' → '+(v.exitTime?time(v.exitTime):v.status==='open'?'持仓中':'清仓时间未知'));
    const facts=el('div','trade-facts');[['入场',price(v.entry)],['出场',price(v.exit)],['数量',qty(v.quantity)],['MFE / MAE',metric(a.mfe)+' / '+metric(a.mae)]].forEach(([name,value])=>{const item=el('span');item.append(el('small','',name+' '),el('b','',empty?'—':value));facts.append(item);});
    summary.append(heading,dates,facts);
  }

  function renderIssues(warnings){
    const info=warnings.filter(w=>issueLevel(w)==='info'),alerts=warnings.filter(w=>issueLevel(w)!=='info');
    byId('info-notes').hidden=!info.length;byId('info-count').textContent='来源与填写提示 · '+info.length;
    byId('info-list').replaceChildren(...info.map(w=>el('li','',w)));byId('warning-list').replaceChildren(...alerts.map(w=>el('li','',w)));byId('price-warning').hidden=!alerts.length;
  }
  const valPresent=v=>v!==null&&v!==undefined&&v!=='';
  function reviewStatus(r){return r.values.questions||r.values.qualityPending||!M.noFill(r.values)&&(!r.values.initialSL||!r.values.initialTP&&!r.targets.length)?'needs_info':r.values.reviewState==='reviewed'?'reviewed':'unreviewed';}
  function renderCatalog(){
    const selected=byId('history-select').value,sel=byId('history-select');sel.replaceChildren(new Option('选择一笔交易',''));
    const symbol=byId('filter-symbol')?.value||'',direction=byId('filter-direction')?.value||'',review=byId('filter-review')?.value||'',date=byId('filter-date')?.value||'';
    for(const r of M.sortRecords(catalog)){
      if(symbol&&r.values.symbol!==symbol||direction&&r.values.direction!==direction||date&&!r.values.entryTime?.startsWith(date))continue;
      if(review&&![reviewStatus(r),r.values.status].includes(review))continue;
      const status=r.values.status==='open'?'持仓中':reviewStatus(r)==='reviewed'?'已复盘':reviewStatus(r)==='needs_info'?'待补充':'未复盘';
      sel.append(new Option((r.values.entryTime||'时间未知').replace('T',' ')+' · '+(r.values.symbol||r.values.instrument)+' '+(r.values.direction||'')+' · '+status,String(catalogIndex.get(r.tradeId))));
    }
    if([...sel.options].some(o=>o.value===selected))sel.value=selected;
    const statistics=byId('library-research');statistics.replaceChildren();
    for(const [title,key]of [['实际持仓窗口','actual'],['原始 SL / TP 模拟窗口','simulation']]){
      const section=el('section','research-window');section.append(el('h3','',title));const table=el('table','reach-table');
      const header=el('tr');['目标','触达率','确认样本','未知 / 观察中 / 不适用'].forEach(text=>header.append(el('th','',text)));table.append(header);
      E.reachSummary(catalog,key).forEach(row=>{const line=el('tr');[row.level+'R',row.probability===null?'未知':fmt(row.probability*100)+'%',row.hit+' / '+row.samples,row.unknown+' / '+row.observing+' / '+row.notApplicable].forEach(text=>line.append(el('td','',text)));table.append(line);});section.append(table);statistics.append(section);
    }
    if(byId('filter-symbol')){const value=byId('filter-symbol').value;byId('filter-symbol').replaceChildren(new Option('全部品种',''));[...new Set(catalog.map(r=>r.values.symbol).filter(Boolean))].sort().forEach(s=>byId('filter-symbol').append(new Option(s,s)));byId('filter-symbol').value=value;}
  }
  async function marketFor(r){
    const file=r.extensions.marketFile;if(!file)throw Error('未发布此交易的行情包，后台同步后自动重试。');
    const key=file+'|'+(r.extensions.marketVersion||r.research?.asof||'');if(marketCache.has(key))return marketCache.get(key);
    const response=await fetch(file+'?v='+encodeURIComponent(r.extensions.marketVersion||r.research?.asof||''));if(!response.ok)throw Error('行情包暂不可用。');
    let data;
    if(r.extensions.marketCompression==='gzip'){
      if(typeof DecompressionStream==='function')data=await new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).json();
      else if(r.extensions.marketFallbackFile){const fallback=await fetch(r.extensions.marketFallbackFile);if(!fallback.ok)throw Error('行情回退文件不可用。');data=await fallback.json();}
      else throw Error('此浏览器暂不支持压缩行情，已保留后台计算结果。');
    }else data=await response.json();
    data=E.validateMarket(r,data);marketCache.set(key,data);return data;
  }
  async function recalcCurrent(){
    const snapshot=read(),sequence=++marketSequence;byId('recalc-status').textContent='正在自动读取行情与回算…';
    try{
      const loaded=await marketFor(snapshot);
      if(sequence!==marketSequence||read().tradeId!==snapshot.tradeId)return;
      activeMarket=loaded;loadingMarketId=snapshot.tradeId;
      const next=E.recalculate(read(),activeMarket);record=next;update();save();mountResearchCharts();
      const names={actual:'实际窗口',simulation:'原始计划模拟',account:'仓位与成本'};
      byId('recalc-status').textContent='已自动回算：'+(next.research.updatedWindows.map(k=>names[k]).join('、')||'数据未改变')+'。缺失行情保留未知。';
    }catch(error){if(sequence===marketSequence){byId('recalc-status').textContent=manualBasics?'手动记录：缺少成交或行情证据的指标保留未知。':'待回算：'+error.message;update();}}
  }
  function queueRecalc(){clearTimeout(calcTimer);byId('recalc-status').textContent='正在自动读取行情与回算…';calcTimer=setTimeout(recalcCurrent,350);}
  function mountResearchCharts(){
    if(!researchMode||!activeMarket||!root.ReviewChart)return;
    const current=read();
    current.events.forEach((event,i)=>{
      const chart=byId('events').children[i]?.querySelector('.event-chart');if(!chart||chart.dataset.mountedFor===current.tradeId+event.id)return;chart.dataset.mountedFor=current.tradeId+event.id;
      root.ReviewChart.mount(chart,{rows:activeMarket.priceRows,engine:E,entryTime:msValue(current.values.entryTime),initialTime:msValue(event.executionTime||current.values.entryTime),timeframe:event.candleTF||event.signalTF||'1H',onPick:(action,candle,tf)=>{
        const next=read(),e=next.events.find(e=>e.id===event.id);if(!e)return;
        const cutoff=Number.isFinite(E.eventTime(e))?E.eventTime(e):E.strategyEnd(next,activeMarket.asofMs);if(Number.isFinite(cutoff)&&candle.time+candle.durationMs>cutoff)throw Error('所选K线收盘晚于实际执行，不能用未来行情解释管理。');
        if(action==='风险信号'){
          e.signalTF=tf;e.signalCandle=candle;e.signalTime=e.confirmation==='收盘确认'?M.bjTime(candle.time+candle.durationMs):'';
          if(!e.signalTime)e.note=(e.note||'')+'（已选风险K线；盘中确切信号时刻未知）';
        }else{e[action==='同向参考'?'forwardTime':'reverseTime']=M.bjTime(candle.time);e.candleTF=tf;}
        restore(next);save();queueRecalc();
      }});
    });
    const chart=byId('poi-chart');if(chart&&!chart.dataset.mountedFor){chart.dataset.mountedFor=current.tradeId;root.ReviewChart.mount(chart,{rows:activeMarket.priceRows,engine:E,entryTime:msValue(current.values.entryTime),actions:['确认 POI 区域'],onPick:(_,candle)=>{const next=E.setPoiFromCandle(read(),candle,activeMarket.priceRows,read().values.poi?.find(p=>['IMB','FVG'].includes(p))||'candle');restore(next);save();queueRecalc();}});}
  }
  const msValue=M.epoch;
  function flatControls(){return [...form.elements].filter(c=>c.name&&!c.dataset.rowField);}
  function read(){
    const controls=flatControls(),v={...record.values};
    for(const name of new Set(controls.map(c=>c.name))){
      const group=controls.filter(c=>c.name===name);
      if(group[0].type==='checkbox'){
        const known=new Set(group.map(c=>c.value)),previous=Array.isArray(v[name])?v[name]:v[name]?[v[name]]:[];
        const selected=[...group.filter(c=>c.checked).map(c=>c.value),...previous.filter(x=>!known.has(x))];
        if(!['entryMethods','reviewModels','entryConditions'].includes(name)||E.stable(selected)!==E.stable(M.entrySelections(record,name)))v[name]=selected;
      }else v[name]=group[0].type==='radio'?(group.find(c=>c.checked)?.value||''):group[0].value;
    }
    const next={...record,values:v,tradeId:v.tradeId||record.tradeId};
    for(const name of ['targets','riskLegs','events'])next[name]=[...byId(name).children].filter(c=>c.dataset.rowId).map(row=>{
      const prev=record[name].find(r=>r.id===row.dataset.rowId)||{};const out={...prev,id:row.dataset.rowId};
      row.querySelectorAll('[data-row-field]').forEach(c=>out[c.dataset.rowField]=c.value);return out;
    });
    return next;
  }
  function setControl(control,value){
    const val=asValue(value);
    if(control.type==='checkbox')control.checked=Array.isArray(value)&&value.includes(control.value);
    else if(control.type==='radio')control.checked=val===control.value;
    else {
      if(control.tagName==='SELECT'&&val&&![...control.options].some(o=>o.value===val))control.append(new Option(val+'（导入原值）',val));
      if(control.dataset.numericFallback&&M.n(val)!==null){control.type='number';delete control.dataset.numericFallback;}
      control.value=val;
      if(val&&control.value!==val&&control.type==='number'){control.type='text';control.dataset.numericFallback='true';control.value=val;}
    }
  }
  function restore(next){
    record=M.normalize(next);record.values.tradeId=record.tradeId;if(!record.values.poiAttention&&record.values.poiTouches==='当时未关注')record.values.poiAttention='未关注';
    for(const name of ['targets','riskLegs','events'])record[name]=record[name].map(r=>({...r,id:r.id||M.id()}));
    if(loadingMarketId!==record.tradeId||activeMarket&&activeMarket.instrument!==record.values.instrument){activeMarket=null;loadingMarketId='';if(byId('poi-chart'))delete byId('poi-chart').dataset.mountedFor;}
    for(const name of ['tradeCategory','entryModel','adherence','quality']){
      const value=asValue(record.values[name]),controls=flatControls().filter(c=>c.name===name);
      if(value&&controls.some(c=>c.type==='radio')&&!controls.some(c=>c.value===value)){const l=el('label'),c=el('input');c.type='radio';c.name=name;c.value=value;l.append(c,el('span','',value+'（导入原值）'));controls[0].closest('fieldset').querySelector('.choices').append(l);}
    }
    const viewValues={...record.values,...Object.fromEntries(['entryMethods','reviewModels','entryConditions'].map(key=>[key,M.entrySelections(record,key)]))};
    for(const [name,values]of Object.entries(viewValues))if(Array.isArray(values)){
      const controls=flatControls().filter(c=>c.name===name&&c.type==='checkbox');if(!controls.length)continue;
      for(const value of values)if(!controls.some(c=>c.value===value)){const l=el('label'),c=el('input');c.type='checkbox';c.name=name;c.value=value;l.append(c,el('span','',M.entryChoiceText(name,value)+'（导入原值）'));controls[0].closest('fieldset').querySelector('.choices').append(l);}
    }
    flatControls().forEach(c=>setControl(c,viewValues[c.name]));renderRows();update();
    if(expandedTradeId!==record.tradeId){expandedTradeId=record.tradeId;setResearchMode(researchMode);}
    byId('history-select').value=catalogIndex.has(record.tradeId)?String(catalogIndex.get(record.tradeId)):'';queueRecalc();
  }
  function renderRows(){
    for(const [name,defs]of [['targets',M.TARGET],['riskLegs',M.LEG],['events',M.EVENT]]){
      const box=byId(name);box.replaceChildren();
      record[name].forEach((data,index)=>{
        const row=el('div','repeat-row');row.dataset.rowId=data.id;
        const header=el('div','repeat-head');header.append(el('strong','',(name==='targets'?'原始目标 ':name==='riskLegs'?'建仓风险 ':'管理事件 ')+(index+1)));
        const remove=el('button','','移除');remove.type='button';remove.hidden=name==='events'&&data.fillBillIds?.length>0;remove.onclick=()=>{const next=read();next[name]=next[name].filter(r=>r.id!==data.id);next.extensions.removedRows=next.extensions.removedRows||[];next.extensions.removedRows.push({collection:name,removedAt:stamp(),value:read()[name].find(r=>r.id===data.id)});restore(next);save();};header.append(remove);row.append(header);
        const basics=el('div','fields three'), advanced=el('details','extras'), extraBody=el('div','fields three mt');advanced.append(el('summary','','信号与仓位明细（选填）'),extraBody);
        const mainNames=['reason','note'];advanced.classList.add('research-only','event-advanced');advanced.open=researchMode;
        for(const def of defs){const field=definitionField(def,true);(name==='events'&&!mainNames.includes(def.name)?extraBody:basics).append(field);}
        row.append(basics);if(name==='events'){
          const output=el('p','event-output hint research-only');output.dataset.eventOutput=data.id;row.append(output,advanced);
          const research=el('section','strength-panel conditional research-only');research.dataset.strengthPanel=data.id;
          research.append(el('h3','','反向力度研究'),el('p','hint','含影线区间、实体与推动波段分别计算；没有强制退出阈值。'));
          const chartDetails=el('details','extras event-chart-container research-only');chartDetails.append(el('summary','','在历史图表选择风险 K 线'));const chart=el('div','event-chart');chartDetails.append(chart);row.append(chartDetails);
          const picks=el('div','fields two mt');picks.hidden=true;
          for(const prefix of ['forward','reverse']){
            const l=el('label','',(prefix==='forward'?'同向':'反向')+'参考历史 K 线');const select=el('select');const bundle=record.extensions.candles;select.append(new Option('从完整 '+(bundle?.timeframe||'1H')+' 行情选择（选填）',''));
            if(bundle && bundle.instrument && bundle.instrument === record.values.instrument)(bundle.candles||[]).forEach(c=>select.append(new Option(M.bjTime(c.time).replace('T',' '),M.bjTime(c.time))));
            select.value=data[prefix+'Time']||'';
            select.onchange=()=>{
              if(!select.value||!bundle||!bundle.instrument||bundle.instrument!==record.values.instrument)return;
              const next=read(),e=next.events[index];if(!e)return;e.candleHistory=e.candleHistory||[];e.candleHistory.push({prefix,time:e[prefix+'Time']||null,ohlc:Object.fromEntries(['Open','High','Low','Close'].map(k=>[k,e[prefix+k]||null]))});
              e[prefix+'Time']=select.value;e.candleTF=bundle.timeframe;['Open','High','Low','Close'].forEach(k=>e[prefix+k]='');
              try{const applied=M.applyCandles(next,bundle);restore(applied.record);save();}catch(error){notice(error.message);}
            };
            l.append(select);picks.append(l);
          }
          research.append(picks);
          const strengthFields=el('details','extras');strengthFields.append(el('summary','','结构意义与原始观察（选填）'));const grid=el('div','fields three mt');
          M.STRENGTH.filter(def=>['structureBreak','strengthNote'].includes(def.name)).forEach(def=>grid.append(definitionField(def,true)));strengthFields.append(grid);research.append(strengthFields);
          const strengthOutput=el('p','strength-output hint');strengthOutput.dataset.strengthOutput=data.id;research.append(strengthOutput);row.append(research);
        }
        row.querySelectorAll('[data-row-field]').forEach(c=>setControl(c,data[c.dataset.rowField]));box.append(row);
        if(name!=='events')row.querySelectorAll('[data-row-field]').forEach(c=>{if(['time','entry','quantity','evidence'].includes(c.dataset.rowField))readonlyField(c);});
        if(name==='events'){
          const facts=el('p','execution-facts',data.kind==='warning'?'风险判断（非成交）':time(data.executionTime)+' · '+(data.kind==='add'?'加仓':data.kind==='adjust'?'调整止损':'减仓 / 退出')+' '+qty(data.quantity)+' @ '+price(data.price));header.after(facts);
          if(data.fillBillIds?.length){const source=el('details','extras research-only'),pre=el('pre','json-preview',JSON.stringify((record.provenance.fills||[]).filter(f=>data.fillBillIds.includes(f.billId)),null,2));source.append(el('summary','','底层成交 · '+data.fillBillIds.length+' 笔'),pre);row.append(source);}
          row.querySelectorAll('[data-row-field]').forEach(c=>{if(['kind','executionTime','signalTime','price','quantity','recordedRemaining','newSL','candleSource'].includes(c.dataset.rowField))readonlyField(c);});
        }
      });
    }
  }
  function save(){
    clearTimeout(timer);record=read();record.updatedAt=new Date().toISOString();
    try{
      if(protectedDraftRaw!==null){localStorage.setItem(KEY+'-unreadable-backup-'+Date.now(),protectedDraftRaw);protectedDraftRaw=null;}
      localStorage.setItem(KEY,JSON.stringify(record));
      const rawReviews=localStorage.getItem(REVIEWS)||'{}';let reviews;
      try{reviews=JSON.parse(rawReviews);if(!reviews||Array.isArray(reviews)||typeof reviews!=='object')throw Error('shape');}catch(error){localStorage.setItem(REVIEWS+'-backup-'+Date.now(),rawReviews);reviews={};}
      reviews[record.tradeId]={schema:'trade-review',version:2,tradeId:record.tradeId,values:Object.fromEntries(['tradeId',...E.SUBJECTIVE].filter(k=>record.values[k]!==undefined).map(k=>[k,record.values[k]])),targets:record.targets,riskLegs:record.riskLegs.map(l=>({id:l.id,sl:l.sl,evidence:l.evidence,note:l.note,userEditedKeys:l.userEditedKeys})),events:record.events.map(e=>({id:e.id,kind:e.kind,fillBillIds:e.fillBillIds,userEditedKeys:e.userEditedKeys,...Object.fromEntries(E.EVENT_NOTES.filter(k=>e[k]!==undefined).map(k=>[k,e[k]]))})),extensions:{removedRows:record.extensions.removedRows||[]},provenance:{subjectivePatch:true,userEditedKeys:record.provenance.userEditedKeys||[],poiSelection:record.provenance.poiSelection},updatedAt:record.updatedAt};
      localStorage.setItem(REVIEWS,JSON.stringify(reviews));byId('draft-status').textContent='复盘已自动保存 · 当前浏览器';return true;
    }
    catch(e){byId('draft-status').textContent='草稿保存失败，请导出 JSON';notice('浏览器存储不可用或已满。请先导出 JSON；当前内容仍留在页面。');return false;}
  }
  function archiveCurrent(){
    if(!meaningful(read()))return true;
    try{const raw=localStorage.getItem(HISTORY)||'[]',history=JSON.parse(raw);if(!Array.isArray(history))throw Error('history');
      const next=compactHistory([...history,{archivedAt:new Date().toISOString(),record:read()}]);
      if(next.length<history.length+1&&!localStorage.getItem(HISTORY+'-before-limit'))localStorage.setItem(HISTORY+'-before-limit',raw);
      localStorage.setItem(HISTORY,JSON.stringify(next));return true;}
    catch(e){notice('当前草稿无法归档，已保留页面内容。请先导出 JSON 或历史，再重试。');return false;}
  }
  function meaningful(r){return Object.entries(r.values).some(([k,v])=>k!=='tradeId'&&v!==''&&v!==null&&v!==undefined&&(!Array.isArray(v)||v.length))||r.events.length||r.targets.length||r.riskLegs.length||Object.keys(r.research).length;}
  function stage(next,message,{confirm=true,merge=true}={}){
    if(merge&&next.tradeId===read().tradeId)next=E.mergeRecord(read(),next);
    else if(merge){try{const prior=JSON.parse(localStorage.getItem(REVIEWS)||'{}')[next.tradeId];if(prior)next=E.mergeRecord(prior,next);}catch(error){/* Current draft archives independently. */}}
    const replace=()=>{if(!archiveCurrent())return;if(meaningful(read())&&!save())return;clearTimeout(timer);restore(next);save();setMode('edit');refreshHistory();byId('reset-confirm').hidden=true;pendingAction=null;notice(message+' · 原草稿已归档');};
    if(!confirm||!meaningful(read())){replace();return;}
    pendingAction=replace;byId('reset-message').textContent=message+'。当前草稿先归档，不覆盖旧记录。';byId('reset-confirm').hidden=false;byId('cancel-reset').focus();byId('reset-confirm').scrollIntoView({block:'center'});
  }
  function displayValue(name,value){
    if((name==='time'||/(?:Time|FormedTime|RetestTime)$/.test(name))&&value)return time(value);
    if(['entryModel','reviewModel','entryMethods','reviewModels','entryConditions'].includes(name)&&value!==null&&value!==undefined&&value!=='')return M.entryChoiceText(name,value);
    if(M.ENTRY_LABELS[name]?.[value])return M.ENTRY_LABELS[name][value];
    if(Array.isArray(value))return value.map(v=>displayValue(name,v)).join(' + ');
    if(value===null||value===undefined||value==='')return '未记录';
    const radio=flatControls().find(c=>c.name===name&&c.type==='radio'&&c.value===String(value));if(radio)return radio.closest('label').querySelector('span')?.textContent||String(value);
    const control=flatControls().find(c=>c.name===name&&c.tagName==='SELECT');return control?[...control.options].find(o=>o.value===String(value))?.textContent||String(value):String(value);
  }
  function appendFacts(parent,title,items){
    const filtered=items.filter(([,v])=>v!==undefined&&v!==null&&v!==''&&(!Array.isArray(v)||v.length));if(!filtered.length)return;
    const section=el('section','card-block'+(title==='真实管理时间轴'?' compact-timeline':''));section.append(el('h3','',title));const dl=el('dl');
    filtered.forEach(([label,value])=>{const row=el('div','fact-line');row.append(el('dt','',label),el('dd','',M.str(value)));row.lastChild.title=M.str(value);dl.append(row);});section.append(dl);parent.append(section);
  }
  function renderResearch(r){
    const s=M.summary(r),research=s.research,actual=research.actual||{},simulation=research.simulation||{},account=research.account||{};
    const brief=byId('research-summary');brief.replaceChildren();
    const actualR=account.netR??account.afterFeesR??s.cost.net??s.cost.beforeFunding;
    const tiles=[[(account.netR??s.cost.net)!==null&&(account.netR??s.cost.net)!==undefined?'已核实全部成本净 R':'扣成交费未含资金费 R',actualR===null?'未知':fmt(actualR)+'R'],['持仓窗口 MFE / MAE',metric(actual.mfe)+' / '+metric(actual.mae)],['实际仓位收益峰值',metric(account.peak)],['同口径浮盈回吐',metric(account.giveback)]];
    if(!Object.keys(research).length&&actualR===null){brief.append(el('p','hint','导入成交或回算后，统计会显示在这里；未知项可以留空。'));}
    else
    for(const [title,value]of tiles){const tile=el('div');tile.append(el('span','',title),el('strong','',value));brief.append(tile);}
    const detail=byId('research-detail');detail.replaceChildren();
    for(const [title,window]of [['实际持仓窗口',actual],['原始 SL / TP 模拟窗口',simulation]]){
      const block=el('section','research-window');block.append(el('h3','',title));
      block.append(el('p','hint','MFE / MAE：'+metric(window.mfe)+' / '+metric(window.mae)));
      const dl=el('div','research-touch-row');M.LEVELS.forEach(level=>{const v=window.touches?.[level],state=window.touchStates?.[level];dl.append(el('span',v===true?'touched':'',level+'R '+({hit:'确认触达',miss:'确认未触达',unknown:'未知',not_applicable:'不适用',observing:'仍在观察'}[state]||(v===true?'确认触达':v===false?'确认未触达':'未知'))));});block.append(dl);
      appendFacts(block,'来源与完整性',[['行情来源',window.source||'未知'],['行情周期',window.timeframe||'未知'],['完整性',window.completeness||'未知'],['起点 / 终点',time(window.startTime)+' / '+time(window.endTime)],['模拟结局',window.outcome||'']]);detail.append(block);
    }
    appendFacts(detail,'成本与实际 R',[['已记录 R 成本口径',displayValue('rBasis',r.values.rBasis)],['核验结果',s.cost.basis],['自动扣成交费未含资金费 R',s.cost.beforeFunding===null?'未知':fmt(s.cost.beforeFunding)+'R'],['自动核实全部成本净 R',s.cost.net===null?'未知':fmt(s.cost.net)+'R'],['仓位峰值 / 回吐成本口径',account.costBasis||'未知']]);
    const rText=v=>v===null||v===undefined?'未知':fmt(v)+'R',a=research.automatic||{},poi=research.poiTouches||{},retention=account.retentionPercentBounds;
    appendFacts(detail,'自动计算',[['持仓时间',a.holdingMs===null||a.holdingMs===undefined?'未知':fmt(a.holdingMs/60000)+' 分钟'],['加权开仓 / 平仓',fmt(a.weightedEntry)+' / '+fmt(a.weightedExit)],['毛 R',rText(account.grossR)],['资金费账单',r.provenance.funding?.allCostsKnown?'已核实':r.provenance.funding?.note||'未知'],['多档目标加权 RR',rText(a.weightedTargetRR)],['ATR / 止损 ATR 倍数',price(a.atr)+' / '+fmt(a.slAtrMultiple)+'（'+(a.atrTF||'1H')+'，前14根 TR 简单均值）'],['利润保留比例',retention?.[0]===null||!retention?'未知':(retention[0]===retention[1]?fmt(retention[0]):retention.map(fmt).join('～'))+'%'],['POI 实际回踩',poi.count!==null&&poi.count!==undefined?poi.count+' 次':poi.reason||'未知'],['交易时是否关注回踩',displayValue('poiAttention',r.values.poiAttention)],['实际管理相对固定计划的毛 R 差',rText(research.managementComparison?.grossRDifference)]]);
    appendFacts(detail,'分批止盈研究（毛 R，不是执行规则）',Object.entries(research.schemes||{}).map(([key,value])=>[({noPartial:'不分批止盈',at15R40:'1.5R 减仓40%',at2RThird:'2R 减仓1/3',at2R40:'2R 减仓40%'})[key],rText(value.grossR)+' · '+(value.outcome||'未知')+(value.reason?' · '+value.reason:'')]));
    for(const effect of research.management||[]){const ref=effect.reference;if(!ref)continue;const candle=c=>time(M.bjTime(c.time))+' · '+[c.open,c.high,c.low,c.close].map(price).join(' / '),pair=(key,suffix='')=>fmt(ref.same[key])+' / '+fmt(ref.opposite[key])+suffix;
      appendFacts(detail,'事件力度研究 · '+effect.id,[['同向参考 OHLC',candle(ref.forward)],['反向信号 OHLC',candle(ref.reverse)],['共同归一化分母',ref.normalizationPrice],['完整振幅（同向 / 反向）',pair('rangePercent','%')],['方向实体幅度',pair('bodyMovePercent','%')],['实体占比',pair('bodyPercent','%')],['收盘位置（Low=0 / High=100）',pair('closePosition','%')],['振幅 ATR 倍数',pair('rangeAtrMultiple')],['实体 ATR 倍数',pair('bodyAtrMultiple')],['相对振幅 / 实体比',fmt(ref.relativeRange)+' / '+fmt(ref.directionalOffset)],['原参考实体已回撤',fmt(ref.referenceBodyRetracedFraction*100)+'%']]);
    }
    const raw=el('details','extras');raw.append(el('summary','','查看导入的完整回算结构与来源'));const pre=el('pre','json-preview',JSON.stringify(research,null,2));raw.append(pre);detail.append(raw);
  }
  function update(){
    updateEntrySelection(read());
    const r=read(),v=r.values,s=M.summary(r),risk=s.risk;
    byId('custom-symbol-field').hidden=v.symbol!=='other';byId('risk-legs-panel').hidden=v.entryComposition!=='multiple';byId('add-leg').hidden=true;
    const auto=s.research.automatic||{},target=risk.targets[0];byId('planned-r').textContent=target?.planned===null||!target?'待确认':fmt(target.planned)+'R';byId('target-r').textContent=target?.actual===null||!target?'待确认':fmt(target.actual)+'R';byId('computed-risk').textContent=risk.initialRisk===null?'待确认':price(risk.initialRisk)+' USDT';
    byId('target-r-note').textContent='计划 RR 只用计划 Entry；实际目标 RR 只用实际 Entry。计算需确认原始 SL / TP；多档目标分别保存。';
    byId('stop-metrics').textContent='止损距离 '+price(risk.distance)+'；占实际 Entry '+fmt(risk.percent)+'%；ATR 倍数 '+fmt(auto.slAtrMultiple)+'。'+(risk.legs.length?'逐腿风险：'+risk.legs.map(fmt).join(' / ')+' USDT（不反推初始 1R）':'');
    renderIssues(s.warnings);updateBasicLocks(r);renderSummary(r,s);
    byId('management-toggle').textContent=r.events.length?'持仓管理 · '+r.events.length+' 条记录':'持仓管理 · 无中途操作可略过';
    byId('opening-event').textContent=v.entryTime?v.entryTime.replace('T',' ')+' · 开仓 '+qty(v.quantity)+' @ '+price(v.entry):'选择交易后自动生成真实成交时间轴。';
    byId('events-summary').textContent=s.events.length?'按实际执行时间与数量推算；最后剩余 '+qty(s.events.at(-1).remaining)+'。未知执行不推算仓位。':'没有事件也可以生成卡片；不要把风险警告时间代替实际执行时间。';
    for(const [i,e]of r.events.entries()){
      const row=byId('events').children[i],st=s.events[i];if(!row)continue;
      row.querySelector('[data-event-output]').textContent=st.valid?'占初始 '+fmt(st.initialPercent)+'% · 占当时剩余 '+fmt(st.remainingPercent)+'% · 推算剩余 '+qty(st.remaining):e.kind==='warning'?'仅风险警告：不计作成交或退出。':'比例等待可靠执行时间、数量与仓位记录。';
      row.querySelector('[data-strength-panel]').hidden=e.reason!=='反向力度防御';
      row.querySelector('.event-chart-container').hidden=!['反向力度防御','反向信号后延迟退出','结构破位防御','移动止损'].includes(e.reason)&&e.kind!=='warning';
      row.querySelectorAll('[data-row-field="preplannedPercent"],[data-row-field="intentionalRemainder"]').forEach(c=>c.closest('label').hidden=e.kind!=='exit'||st.remaining===0&&!e[c.dataset.rowField]);
      row.querySelectorAll('[data-row-field="newSL"]').forEach(c=>c.closest('label').hidden=e.reason!=='移动止损'&&e.kind!=='adjust');
      const strength=M.strength(e);row.querySelector('[data-strength-output]').textContent='同向 '+fmt(strength.forwardPercent)+'% · 反向 '+fmt(strength.reversePercent)+'% · 反向 / 同向 '+fmt(strength.ratio)+'；'+(strength.state==='interval-estimate'?'百分比原始估算，分母 '+(e.estimateDenominator||'未知'):strength.state==='calculated'?'由 OHLC / 波段端点与明确分母计算':'等待参考 K 线或原始估算')+'。反向实体占比 '+fmt(strength.reverse.bodyPercent)+'%；收盘位置 '+fmt(strength.reverse.closePosition)+'%（Low=0%，High=100%）。';
    }
    renderResearch(r);updateObjectiveOutputs(r);
    const missing=[];if(!M.noFill(v)&&!v.initialSL)missing.push('原始 SL');if(!M.noFill(v)&&!v.initialTP&&!r.targets.some(t=>t.price))missing.push('原始 TP');
    byId('missing-plan').textContent=missing.length?'待补 '+missing.join('、'):'';
    const effects=s.research.management||[];
    r.events.forEach((e,i)=>{
      const output=byId('events').children[i]?.querySelector('[data-strength-output]'),effect=effects.find(x=>x.id===e.id);
      if(output&&effect){const ref=effect.reference;output.textContent=ref?'同口径振幅 '+fmt(ref.same.rangePercent)+'% / '+fmt(ref.opposite.rangePercent)+'%；相对振幅 '+fmt(ref.relativeRange)+'；实体幅度比 '+fmt(ref.directionalOffset)+'；参考实体已回撤 '+fmt(ref.referenceBodyRetracedFraction*100)+'%'+'。实体、收盘位置和ATR倍数均已自动计算。':effect.researchWarnings.length?effect.researchWarnings.join(' '):'在图上选两根参考K线，自动读取 OHLC 和力度；不会生成强制退出规则。';}
      const row=byId('events').children[i];if(row&&effect){let detail=row.querySelector('.effect-output');if(!detail){detail=el('p','effect-output hint research-only');row.append(detail);}detail.textContent='信号 R '+fmt(effect.signalR)+'；执行价格 R '+fmt(effect.executionR)+'；信号至执行 '+(effect.delayMs===null?'未知':fmt(effect.delayMs/60000)+' 分钟')+'；等待期间 R 变化 '+fmt(effect.rChange)+'；执行前 / 后账户 R '+fmt(effect.accountBeforeR)+' / '+fmt(effect.accountAfterR)+'（扣成交费未含资金费）';}
    });
    if(mode==='card')renderCard(r);
  }
  function renderCard(r){
    const v=r.values,s=M.summary(r),card=byId('review-card');card.replaceChildren();
    const head=el('header','card-head'),title=el('div');title.append(el('div','card-overline','TRADING REVIEW V2 / 单笔复盘'),el('h2','',(v.symbol==='other'?M.str(v.customSymbol):M.str(v.symbol))+' · '+M.str(v.direction)));
    const side=el('div','card-side');side.append(el('strong','',M.str(v.exchange)),el('span','card-status',displayValue('status',v.status)));
    if(v.entryTime)side.append(el('div','','开仓 '+v.entryTime.replace('T',' ')));
    if(v.exitTime)side.append(el('div','','清仓 '+v.exitTime.replace('T',' ')));
    side.append(el('div','',r.tradeId));head.append(title,side);card.append(head);
    const prices=el('div','card-price-grid');for(const [label,value]of [['实际 Entry',M.noFill(v)?null:v.entry],['原始 SL',v.initialSL],['原始 TP',v.initialTP],['实际退出',M.noFill(v)?null:v.exit]]){const div=el('div','price-item');div.append(el('span','',label),el('b',value===null||value===''?'unrecorded':'',price(value)));prices.append(div);}card.append(prices);
    const meta=el('div','card-meta');meta.append(el('span','','SL：'+displayValue('slEvidence',v.slEvidence)),el('span','','首单数量：'+M.str(M.noFill(v)?null:v.quantity)),el('span','','原始风险：'+(s.risk.initialRisk===null?'未确认':price(s.risk.initialRisk)+' USDT')));card.append(meta);
    if(!fullCard){renderCompactCard(r,card,s);return;}
    const grid=el('div','card-plan-grid');appendFacts(grid,'PLAN / 市场与入场',[['交易类别',v.tradeCategory],['策略 / 框架',M.entryChoiceText('reviewModels',M.entrySelections(r,'reviewModels'))],['进场方式组合',M.entryChoiceText('entryMethods',M.entrySelections(r,'entryMethods'))],['入场条件',M.entryChoiceText('entryConditions',M.entrySelections(r,'entryConditions'))],['具体规则与顺序',v.entryRuleNotes],['入场位置',displayValue('entryLocation',v.entryLocation)],['方向 / POI / 执行周期',[v.biasTF?.join('+'),v.poiTF?.join('+'),v.executionTF?.join('+')].filter(Boolean).join(' / ')],['POI 回踩',v.poiTouches],['实际下单',M.noFill(v)?'未成交':displayValue('orderType',v.orderType)],['交易逻辑',v.thesis]]);
    const optionalNames=['plannedEntry','tpEvidence','slType','movedSL','stopFillPrice','atr','atrTF','atrPeriod','riskEvidenceNote','poiFormedTime','poiTouches','poiLow','poiHigh','poiRetestTime','sameDisplacement','oppositeDisplacement','displacementTF','breakLevel','closeConfirmation','logicNotes','positionRemainder'];appendFacts(grid,'CONTEXT / 已填写补充',optionalNames.filter(k=>v[k]!==''&&v[k]!==null&&v[k]!==undefined).map(k=>[M.labelMap[k]||k,displayValue(k,v[k])]));card.append(grid);
    if(r.targets.length)appendFacts(card,'原始目标',r.targets.map((t,i)=>['TP'+(i+1),price(t.price)+(t.percent?' · '+fmt(t.percent)+'%':'')+' · '+displayValue('tpEvidence',t.evidence)]));
    if(r.riskLegs.length)appendFacts(card,'逐腿建仓',r.riskLegs.map((l,i)=>['建仓 '+(i+1),time(l.time)+' · Entry '+price(l.entry)+' · SL '+price(l.sl)+' · 数量 '+qty(l.quantity)]));
    if(r.events.length&&!M.noFill(v)){
      const section=el('section','card-events');section.append(el('h3','','MANAGEMENT / 管理事件'));
      r.events.forEach((e,i)=>{
        const st=s.events[i],p=el('p','card-optional'),kind=options(M.EVENT[0].options).find(([val])=>val===e.kind)?.[1]||'未分类事件';
        let line=(i+1)+'. '+kind+(e.reason?' · '+e.reason:'')+'；风险信号 '+time(e.signalTime)+' → 实际执行 '+time(e.executionTime);
        if(e.price||e.quantity)line+='；价格 '+price(e.price)+' / 数量 '+qty(e.quantity);
        if(st.valid)line+='；占初始 '+fmt(st.initialPercent)+'%，占当时剩余 '+fmt(st.remainingPercent)+'%，余 '+qty(st.remaining);
        if(e.preplannedPercent)line+='；比例 '+(e.preplannedPercent==='no'?'主观 / 临场决定':'事前制定');
        if(e.intentionalRemainder)line+='；'+(e.intentionalRemainder==='yes'?'有意保留':e.intentionalRemainder==='no'?'操作残余':'已无剩余');
        if(e.signalTF||e.confirmation)line+='；'+M.str(e.signalTF)+' '+M.str(e.confirmation);
        if(e.signalRole||e.signalType)line+='；'+[e.signalRole,e.signalType].filter(Boolean).join(' / ');
        if(e.newSL)line+='；调整后 SL '+price(e.newSL);
        if(e.recordedRemaining!==''&&e.recordedRemaining!==undefined&&e.recordedRemaining!==null)line+='；记录余仓 '+qty(e.recordedRemaining);
        if(e.reason==='反向力度防御'){
          const q=M.strength(e),measure=options(M.STRENGTH.find(f=>f.name==='measure').options).find(([k])=>k===e.measure)?.[1]||'口径未知';line+='；'+measure+' 同向 '+fmt(q.forwardPercent)+'% / 反向 '+fmt(q.reversePercent)+'%，比 '+fmt(q.ratio)+'；分母 '+M.str(e.estimateDenominator||e.denominator);
          for(const prefix of ['forward','reverse'])if(e[prefix+'Open'])line+='；'+(prefix==='forward'?'同向':'反向')+'K '+time(e[prefix+'Time'])+' OHLC '+['Open','High','Low','Close'].map(k=>price(e[prefix+k])).join('/')+'，实体占比 '+fmt(q[prefix].bodyPercent)+'%，收盘位置 '+fmt(q[prefix].closePosition)+'%';
          if(e.structureBreak)line+='；同时结构突破 '+e.structureBreak;
        }
        if(e.note)line+='；'+e.note;p.textContent=line;section.append(p);
      });card.append(section);
    }
    const actual=s.research.actual||{},account=s.research.account||{},result=el('div','card-result-grid');
    const automaticR=s.cost.net??s.cost.beforeFunding;
    const results=[[M.n(v.actualR)!==null?'已记录实际 R':'自动实际 R',M.noFill(v)?'不适用':M.n(v.actualR)!==null?fmt(v.actualR)+'R':automaticR===null?'未确认':fmt(automaticR)+'R'],['成本口径',s.cost.basis==='成本未核实'?s.cost.basis:displayValue('rBasis',s.cost.basis)],['实际 MFE / MAE',metric(actual.mfe)+' / '+metric(actual.mae)],['人工评级',displayValue('quality',v.quality)]];
    for(const [label,value]of results){const item=el('div','result-item');item.append(el('span','',label),el('b','',value));result.append(item);}card.append(result);
    if(account.peak?.state&&account.peak.state!=='unknown')appendFacts(card,'仓位收益研究',[['峰值 / 同口径回吐',metric(account.peak)+' / '+metric(account.giveback)+' · '+M.str(account.costBasis)]]);
    appendFacts(card,'已记录补充',[['结果状态',v.resultStatus||(!s.cost.allCostsKnown&&v.status==='closed'?'成本未知（保留已知口径 R）':'')],['执行遵循',v.adherence],['该不该做',v.shouldTake],['整体退出原因',v.exitReasons],['管理补充',v.managementNotes],['旧版手填 MFE / MAE',valPresent(v.mfe)||valPresent(v.mae)?fmt(v.mfe)+' / '+fmt(v.mae):''],['旧版手填收益峰值',valPresent(v.equityPeakR)?M.rText(v.equityPeakR):''],['旧记录成本说明（历史原文）',v.costNotes]]);
    const study=byId('research-detail').cloneNode(true);study.removeAttribute('id');study.querySelectorAll('pre').forEach(p=>p.closest('details').remove());card.append(study);
    const review=el('div','review-lines');for(const [label,value,cls]of [['做得好的',v.didWell,''],['实际规则问题',[v.mistake==='None'?'人工确认无主要问题':v.mistake,v.cause].filter(Boolean).join(' · '),''],['心理研究',v.psychology?.join(' + '),''],['评级依据',v.qualityBasis,''],['待核实',v.qualityPending,''],['待补充',v.questions,''],['下次只改一件事',v.nextAction,'next']]){if(!value&&cls!=='next')continue;const line=el('div','review-line '+cls);line.append(el('b','',label),el('p','',value||'未记录'));review.append(line);}card.append(review);
    const alerts=s.warnings.filter(w=>issueLevel(w)==='warning');if(alerts.length){const list=el('ul','card-alert');alerts.forEach(w=>list.append(el('li','',w)));card.append(list);}
    const foot=el('footer','card-foot');foot.append(el('span','','北京时间 UTC+8 · 未知不等于 0 · 研究不构成强制退出规则'),el('span','','整理于 '+generatedAt));card.append(foot);
  }
  function renderCompactCard(r,card,s){
    const v=r.values,a=s.research.actual||{},c=s.research.account||{},actual=c.netR??c.afterFeesR??s.cost.net??s.cost.beforeFunding;
    appendFacts(card,'入场计划与判断',[['策略 / 框架',[v.tradeCategory,M.entryChoiceText('reviewModels',M.entrySelections(r,'reviewModels'))].filter(Boolean).join(' · ')],['进场方式组合',M.entryChoiceText('entryMethods',M.entrySelections(r,'entryMethods'))],['入场条件',M.entryChoiceText('entryConditions',M.entrySelections(r,'entryConditions'))],['具体规则与顺序',v.entryRuleNotes],['多周期判断',['1W','1D','4H','1H'].filter(tf=>v['bias'+tf]).map(tf=>tf+' '+v['bias'+tf]).join(' / ')],['原始计划',v.originalPlan],['入场理由',v.thesis]]);
    if(r.events.length)appendFacts(card,'真实管理时间轴',r.events.map(e=>[e.executionTime?e.executionTime.slice(5,16).replace('T',' '):'风险警告',[e.kind==='add'?'加仓':e.kind==='warning'?'观察':e.kind==='adjust'?'调整止损':'减仓 / 退出',e.quantity?fmt(e.quantity)+' @ '+fmt(e.price):'',e.reason,e.note,e.intentionalRemainder==='yes'?'有意保留余仓':e.intentionalRemainder==='no'?'操作残余':''].filter(Boolean).join(' · ')]));
    const results=el('div','card-result-grid');for(const [label,value]of [[(c.netR??s.cost.net)!==null&&(c.netR??s.cost.net)!==undefined?'已核实净 R':'扣成交费未含资金费 R',actual===null?'未知':fmt(actual)+'R'],['持仓 MFE / MAE',metric(a.mfe)+' / '+metric(a.mae)],['收益峰值 / 回吐',metric(c.peak)+' / '+metric(c.giveback)],['人工评级',displayValue('quality',v.quality)]]){const item=el('div','result-item');item.append(el('span','',label),el('b','',value));results.append(item);}card.append(results);
    appendFacts(card,'复盘结论',[['管理补充',v.managementNotes],['心理研究',v.psychology],['规则问题',[v.mistake,v.cause].filter(Boolean).join(' · ')],['评级依据',v.qualityBasis],['做得好的',v.didWell],['下次改进',v.nextAction],['待核实',v.qualityPending],['待补充',v.questions]]);
    const foot=el('footer','card-foot');foot.append(el('span','','北京时间 UTC+8 · 峰值 / 回吐扣成交费未含资金费 · 未知保留未知'),el('span','','整理于 '+generatedAt));card.append(foot);
  }
  function setMode(next){
    if(next==='card'){record=read();generatedAt=stamp();renderCard(record);save();}
    mode=next;byId('review-view-switch').hidden=next==='card';byId('card-view-switch').hidden=next!=='card';byId('print-card').hidden=next!=='card';document.body.classList.toggle('capture',next==='card');form.hidden=next==='card';byId('screenshot-view').hidden=next!=='card';byId('data-tools').hidden=next==='card';
    byId('edit-mode').setAttribute('aria-pressed',String(next==='edit'));byId('card-mode').setAttribute('aria-pressed',String(next==='card'&&!fullCard));byId('research-card-mode').setAttribute('aria-pressed',String(next==='card'&&fullCard));window.scrollTo({top:0,behavior:'instant'});
  }
  function download(name,data){const blob=new Blob([JSON.stringify(data,null,2)+'\n'],{type:'application/json'}),url=URL.createObjectURL(blob),a=el('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
  function refreshHistory(){
    const select=byId('draft-history');select.replaceChildren(new Option('选择历史草稿',''));
    try{const raw=localStorage.getItem(HISTORY)||'[]',original=JSON.parse(raw),history=compactHistory(original);
      if(history.length!==original.length){if(!localStorage.getItem(HISTORY+'-before-limit'))localStorage.setItem(HISTORY+'-before-limit',raw);localStorage.setItem(HISTORY,JSON.stringify(history));}
      history.map((item,i)=>({item,i})).reverse().forEach(({item,i})=>select.append(new Option(M.str(item.record?.values?.symbol)+' · '+(M.localTime(item.archivedAt).replace('T',' ')||'时间未知'),String(i))));}catch(e){notice('历史草稿读取失败；不会覆盖原存储，请导出备份。');}
  }
  function addCatalog(records,prefix){
    if(!Array.isArray(records))throw Error('导入库 records 必须是数组。');
    const normalized=M.sortRecords(records.map(raw=>M.normalize(raw)));
    let firstIndex=null;
    normalized.forEach(r=>{let idx=catalogIndex.get(r.tradeId);if(idx===undefined){idx=catalog.length;catalogIndex.set(r.tradeId,idx);catalog.push(r);}else catalog[idx]=E.mergeRecord(catalog[idx],r);if(firstIndex===null)firstIndex=idx;});renderCatalog();
    return firstIndex;
  }
  async function loadCatalog(){
    byId('history-select').replaceChildren(new Option('选择后导入，不覆盖原始来源',''));
    const response=await fetch('data/review-imports-v2.json?v='+Math.floor(Date.now()/60000),{cache:'no-cache'});if(!response.ok)throw Error('交易列表暂不可用');const lib=await response.json();
    addCatalog(lib.records,'最新交易');
    try{const saved=JSON.parse(localStorage.getItem(REVIEWS)||'{}');for(const [tid,patch]of Object.entries(saved)){const idx=catalogIndex.get(tid);if(idx!==undefined)catalog[idx]=E.mergeRecord(patch,catalog[idx]);}}catch(error){notice('历史复盘索引未载入，当前草稿仍保留。');}
    renderCatalog();byId('import-status').textContent=catalog.length+' 笔交易 · 最新在前 · 成交档案截至 '+M.bjTime(lib.archiveLastFillUtc).replace('T',' ')+' · 行情截点 '+M.bjTime(lib.asofUtc).replace('T',' ');
    const idx=catalogIndex.get(record.tradeId);if(idx!==undefined){restore(E.mergeRecord(read(),catalog[idx]));byId('history-select').value=String(idx);}
  }
  form.addEventListener('input',event=>{
    const field=event.target;
    if(field.name==='psychology'&&field.checked){const group=flatControls().filter(c=>c.name==='psychology');if(field.value==='无明显心理干扰')group.forEach(c=>c.checked=c.value===field.value);else group.filter(c=>c.value==='无明显心理干扰').forEach(c=>c.checked=false);}
    if(['required','structure'].includes(field.name)&&field.checked){const same=flatControls().filter(c=>c.name===field.name);if(field.value==='None')same.forEach(c=>c.checked=c.value==='None');else same.filter(c=>c.value==='None').forEach(c=>c.checked=false);}
    const next=read();next.provenance.userEditedKeys=next.provenance.userEditedKeys||[];
    if(field.name&&E.SUBJECTIVE.includes(field.name)&&!next.provenance.userEditedKeys.includes(field.name))next.provenance.userEditedKeys.push(field.name);
    if(['initialSL','initialTP'].includes(field.name)){
      const evidence=field.name==='initialSL'?'slEvidence':'tpEvidence';next.values[evidence]='user';setControl(flatControls().find(c=>c.name===evidence),'user');
      if(field.name==='initialTP')next.targets.forEach((target,index)=>{if(next.targets.length===1||M.n(target.price)===M.n(record.values.initialTP)){target.price=field.value;target.evidence='user';target.userEditedKeys=[...new Set([...(target.userEditedKeys||[]),'price','evidence'])];const row=byId('targets').children[index];row.querySelectorAll('[data-row-field="price"]').forEach(c=>setControl(c,field.value));row.querySelectorAll('[data-row-field="evidence"]').forEach(c=>setControl(c,'user'));}});
    }
    if(field.dataset.rowField){const row=field.closest('[data-row-id]'),collection=['events','targets','riskLegs'].find(name=>byId(name).contains(row)),e=next[collection]?.find(e=>e.id===row?.dataset.rowId);if(e){e.userEditedKeys=e.userEditedKeys||[];if(!e.userEditedKeys.includes(field.dataset.rowField))e.userEditedKeys.push(field.dataset.rowField);if(['sl','price'].includes(field.dataset.rowField)&&collection!=='events'){e.evidence='user';row.querySelectorAll('[data-row-field="evidence"]').forEach(c=>setControl(c,'user'));}}}
    record={...record,values:next.values,provenance:next.provenance,events:next.events,targets:next.targets,riskLegs:next.riskLegs};update();clearTimeout(timer);timer=setTimeout(save,200);queueRecalc();
  });
  for(const [id,name]of [['add-target','targets'],['add-leg','riskLegs'],['add-event','events']])byId(id).onclick=()=>{const next=read();next[name].push({id:M.id(),...(name==='events'?{kind:'warning'}:{})});restore(next);save();if(name==='events')byId('section-4').open=true;};
  form.onsubmit=event=>event.preventDefault();
  ['generate-bottom','card-mode'].forEach(id=>byId(id).onclick=()=>{fullCard=false;setMode('card');});byId('research-card-mode').onclick=()=>{fullCard=true;setMode('card');};['edit-mode','return-edit'].forEach(id=>byId(id).onclick=()=>setMode('edit'));
  byId('simple-review').onclick=()=>setResearchMode(false);byId('full-research').onclick=()=>setResearchMode(true);byId('print-card').onclick=()=>window.print();
  byId('new-trade').onclick=()=>stage(M.normalize({version:2,values:{}}),'开始新的一笔');
  byId('confirm-reset').onclick=()=>pendingAction?.();byId('cancel-reset').onclick=()=>{pendingAction=null;byId('reset-confirm').hidden=true;};
  byId('export-json').onclick=()=>{save();download(read().tradeId.replace(/[^A-Za-z0-9_-]/g,'_')+'.json',read());};
  byId('export-history').onclick=()=>{try{const raw=localStorage.getItem(HISTORY)||'[]';download('trade-review-history.json',{schema:'trade-review-archive',version:2,records:[...compactHistory([...JSON.parse(localStorage.getItem(HISTORY+'-before-limit')||'[]'),...JSON.parse(raw)],Number.MAX_SAFE_INTEGER),...Object.values(JSON.parse(localStorage.getItem(REVIEWS)||'{}')).map(patch=>({record:catalogIndex.has(patch.tradeId)?E.mergeRecord(patch,catalog[catalogIndex.get(patch.tradeId)]):patch}))],current:read(),legacyV1:localStorage.getItem(OLD_KEY)});}catch(e){notice('历史读取失败，原存储未改动。');}};
  byId('restore-history').onclick=()=>{try{const selected=byId('draft-history').value;if(selected==='')return;const history=JSON.parse(localStorage.getItem(HISTORY)||'[]');stage(M.normalize(history[Number(selected)].record),'已恢复历史草稿',{confirm:false,merge:false});}catch(e){notice(e.message);}};
  byId('import-history').onclick=()=>{const index=byId('history-select').value;if(index!==''){const incoming=catalog[Number(index)];let prior=null;try{prior=JSON.parse(localStorage.getItem(REVIEWS)||'{}')[incoming.tradeId];}catch(error){}stage(E.mergeRecord(prior,incoming),'已载入 '+(incoming.values.symbol||'交易'),{confirm:false});}};
  byId('history-select').onchange=()=>{if(byId('history-select').value!=='')byId('import-history').onclick();};
  byId('import-json').onchange=async event=>{
    const file=event.target.files?.[0];if(!file)return;
    try{
      if(file.size>15*1024*1024)throw Error('文件超过 15MB，请先拆分或使用生成脚本提取导入库。');
      const data=JSON.parse(await file.text());
      if(data.schema==='trade-review-candles'){const result=M.applyCandles(read(),data);result.record.extensions.candles=data;stage(result.record,'已导入行情，匹配 '+result.count+' 根参考 K 线',{confirm:false});}
      else if(data.schema==='trade-review-research'){if(data.version!==2)throw Error('回算版本不支持。');stage(M.mergeResearch(read(),data.research,data.tradeId),'已导入此交易的回算结果',{confirm:false});}
      else {
        const records=M.importRecords(data).map(r=>catalogIndex.has(r.tradeId)?E.mergeRecord(r,catalog[catalogIndex.get(r.tradeId)]):r);
        if(records.length===1)stage(records[0],'已导入 '+(records[0].values.symbol||'交易'),{confirm:false});
        else{const first=addCatalog(records,'本次 JSON · 最新在前');byId('history-select').value=String(first);byId('import-history').onclick();notice('已读取 '+records.length+' 笔交易，已自动载入最新一笔。');}
      }
    }catch(e){notice('导入失败：'+e.message+' 原草稿未改变。','error');}finally{event.target.value='';}
  };
  byId('copy-record').onclick=async()=>{
    const output=M.recordText(read(),mode==='card'?generatedAt:stamp());
    try{await navigator.clipboard.writeText(output);notice('文字记录已复制，含全部事件、来源与回算明细。');}
    catch(e){const area=el('textarea');area.value=output;area.rows=12;area.readOnly=true;area.setAttribute('aria-label','可手动复制的文字记录');notice('请全选下方文字后复制。');byId('notice').append(area);area.focus();area.select();}
  };
  ['filter-date','filter-symbol','filter-direction','filter-review'].forEach(id=>byId(id).oninput=renderCatalog);
  byId('refresh-trades').onclick=()=>loadCatalog().catch(e=>notice(e.message,'error'));
  byId('recalculate').onclick=()=>{activeMarket=null;queueRecalc();};
  byId('save-review').onclick=()=>{record=read();record.values.reviewState=reviewStatus(record)==='needs_info'?'needs_info':'reviewed';save();const idx=catalogIndex.get(record.tradeId);if(idx!==undefined)catalog[idx]=record;renderCatalog();notice(record.values.reviewState==='reviewed'?'复盘已保存，交易标记为已复盘。':'已保存为待补充；不用重复填写交易所已有数据。');};
  try{const raw=localStorage.getItem(KEY),old=localStorage.getItem(OLD_KEY);if(raw){record=M.normalize(JSON.parse(raw));restored=true;}else if(old){record=M.normalize(JSON.parse(old));restored=true;notice('已迁移旧版草稿；旧版存储原样保留，不覆盖。');}}
  catch(e){try{protectedDraftRaw=localStorage.getItem(KEY);}catch(storageError){}notice('草稿未自动恢复：'+e.message+'；原存储保持不变，保存新草稿前会先原样备份。');}
  restore(record);refreshHistory();if(restored)byId('draft-status').textContent='已恢复草稿 · 旧版本原样保留';
  root.addEventListener('beforeunload',()=>{if(meaningful(read()))save();});
  loadCatalog().catch(e=>notice('历史库暂不可用：'+e.message));
  setInterval(()=>{if(!document.hidden)loadCatalog().catch(()=>{});},600000);
})(typeof globalThis!=='undefined'?globalThis:window);
