(function (root) {
  'use strict';
  const M = typeof module === 'object' && module.exports ? require('./review-template-model.js') : root.ReviewModel;
  if (typeof module === 'object' && module.exports) module.exports = M;
  else root.ReviewTemplate = M;
  if (typeof document === 'undefined') return;
  const form = document.getElementById('review-form');
  if (!form) return;
  const KEY='tr-review-template-draft-v2', OLD_KEY='tr-review-template-draft-v1', HISTORY='tr-review-template-history-v2';
  const byId=id=>document.getElementById(id);
  const el=(tag,cls,value)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(value!==undefined)n.textContent=value;return n;};
  const stamp=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit'}).format(new Date());
  const asValue=v=>v===null||v===undefined?'':String(v);
  const options=o=>(o||[]).map(x=>Array.isArray(x)?x:[x,x]);
  const fieldLabels={symbol:'品种',customSymbol:'具体合约代码',instrument:'行情合约',exchange:'交易所',instrumentType:'品种类型',status:'交易状态',direction:'方向',entryTime:'实际开仓时间',exitTime:'最终清仓时间',entry:'实际 Entry',plannedEntry:'计划 Entry',initialSL:'原始 SL',initialTP:'原始 TP',slEvidence:'SL 证据',entryComposition:'入场构成',quantity:'首单初始数量',quantityUnit:'数量单位',riskAmount:'手填风险金额',minRR:'最低 RR',planTiming:'计划记录时点',planNotes:'计划补充',htfBias:'方向倾向',poi:'POI 类型',orderType:'实际下单方式',thesis:'交易逻辑',actualR:'已记录实际 R',rBasis:'已记录 R 成本口径',fees:'成交费现金流 USDT',funding:'资金费现金流 USDT',adherence:'执行遵循',shouldTake:'该不该做',quality:'人工评级',mistake:'实际规则问题',cause:'问题经过',didWell:'做得好的',nextAction:'下次只改一件事',managementNotes:'管理补充',strategyExitTime:'策略退出时间',mfe:'旧版手填 MFE',mae:'旧版手填 MAE',equityPeakR:'旧版手填收益峰值'};
  Object.assign(M.labelMap,fieldLabels);
  let record=M.normalize({version:2,values:{}}), timer, mode='edit', generatedAt='', pendingAction=null;
  const catalog=[];
  let restored=false, protectedDraftRaw=null;
  function notice(message,kind='info'){const n=byId('notice');n.textContent=message;n.hidden=!message;n.dataset.kind=kind;}
  function definitionField(def, row=false){
    const label=el(def.type==='multi'?'fieldset':'label',def.type==='multi'?'choice-field':'');
    label.append(el(def.type==='multi'?'legend':'span','',def.label));
    if(def.type==='multi'){
      const choices=el('div','choices');
      for(const [value,title]of options(def.options)){const l=el('label'),c=el('input');c.type='checkbox';c.name=def.name;c.value=value;l.append(c,el('span','',title));choices.append(l);}label.append(choices);return label;
    }
    const control=el(def.type==='select'?'select':def.type==='textarea'?'textarea':'input');
    if(row)control.dataset.rowField=def.name;else control.name=def.name;
    if(def.type==='select'){control.append(new Option('未知 / 未记录',''));for(const [value,title]of options(def.options))control.append(new Option(title,value));}
    else if(def.type==='textarea'){control.rows=2;control.maxLength=1600;}
    else {control.type=def.type; if(def.type==='number')control.step='any'; if(def.type==='datetime-local')control.step='1';else if(def.type==='text')control.maxLength=400;}
    if(def.readonly)control.readOnly=true;
    control.dataset.label=def.label;label.append(control);return label;
  }
  function mount(id,defs){const target=byId(id);for(const def of defs)target.append(definitionField(def));}
  mount('basic-fields',M.FIELDS.basic);mount('risk-fields',M.FIELDS.risk);
  mount('logic-basic-fields',M.FIELDS.logic.filter(f=>['entryModel','entryLocation','poiTouches'].includes(f.name)));
  mount('timeframe-fields',M.FIELDS.logic.filter(f=>['biasTF','poiTF','executionTF'].includes(f.name)));byId('timeframe-fields').className='fields three mt';
  mount('logic-advanced-fields',M.FIELDS.logic.filter(f=>!['entryModel','entryLocation','poiTouches','biasTF','poiTF','executionTF'].includes(f.name)));
  mount('management-fields',M.FIELDS.management);mount('result-basic-fields',M.FIELDS.result.filter(f=>f.name!=='costNotes'));mount('result-advanced-fields',M.FIELDS.result.filter(f=>f.name==='costNotes'));mount('review-fields',M.FIELDS.review);
  function compactForm(){
    const field=name=>{const c=form.querySelector('[name="'+name+'"]');return c.type==='checkbox'||c.type==='radio'?c.closest('fieldset'):c.closest('label');};
    const fold=(title,nodes)=>{const d=el('details','extras');d.append(el('summary','',title));const body=el('div','fields three mt');nodes.forEach(n=>body.append(n));d.append(body);return d;};
    const basic=byId('section-1'),main=basic.querySelector('.fields.four');
    main.prepend(field('tradeCategory'));
    const more=fold('更多交易信息',[field('instrumentType'),field('tradeId'),field('positionRemainder')]);basic.append(more);byId('basic-fields').remove();
    const logic=byId('section-3'),advanced=logic.querySelector('details.extras'),advancedBody=advanced.querySelector('.mt');
    advanced.querySelector('summary').textContent='入场位置、周期与市场细节（选填）';
    const location=field('entryLocation'),tf=byId('timeframe-fields'),poi=field('poi').parentElement;
    advancedBody.prepend(location,tf,poi);location.classList.add('span-all');tf.classList.add('span-all');poi.classList.add('span-all');
    byId('logic-basic-fields').append(field('orderType'));
    const result=byId('section-5'),prices=field('exit').parentElement,resultExtra=byId('result-basic-fields').parentElement;
    const resultFold=fold('核对成交结果与成本',[prices,resultExtra]);resultFold.querySelector('.fields').classList.replace('three','one');result.append(resultFold);
    byId('section-2').querySelector('details.extras').querySelector('.mt').prepend(field('plannedEntry'));byId('section-2').querySelector('.fields.four').classList.replace('four','three');
    const conclusions=byId('section-6');conclusions.querySelector('details.extras').querySelector('.mt').append(field('shouldTake'));
    form.querySelectorAll('[type="datetime-local"]').forEach(c=>c.step='1');
  }
  compactForm();
  function flatControls(){return [...form.elements].filter(c=>c.name&&!c.dataset.rowField);}
  function read(){
    const controls=flatControls(),v={...record.values};
    for(const name of new Set(controls.map(c=>c.name))){
      const group=controls.filter(c=>c.name===name);
      if(group[0].type==='checkbox'){
        const known=new Set(group.map(c=>c.value)),previous=Array.isArray(v[name])?v[name]:v[name]?[v[name]]:[];
        v[name]=[...group.filter(c=>c.checked).map(c=>c.value),...previous.filter(x=>!known.has(x))];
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
    record=M.normalize(next);record.values.tradeId=record.tradeId;
    for(const name of ['targets','riskLegs','events'])record[name]=record[name].map(r=>({...r,id:r.id||M.id()}));
    flatControls().forEach(c=>setControl(c,record.values[c.name]));renderRows();update();
  }
  function renderRows(){
    for(const [name,defs]of [['targets',M.TARGET],['riskLegs',M.LEG],['events',M.EVENT]]){
      const box=byId(name);box.replaceChildren();
      record[name].forEach((data,index)=>{
        const row=el('div','repeat-row');row.dataset.rowId=data.id;
        const header=el('div','repeat-head');header.append(el('strong','',(name==='targets'?'原始目标 ':name==='riskLegs'?'建仓风险 ':'管理事件 ')+(index+1)));
        const remove=el('button','','移除');remove.type='button';remove.onclick=()=>{const next=read();next[name]=next[name].filter(r=>r.id!==data.id);next.extensions.removedRows=next.extensions.removedRows||[];next.extensions.removedRows.push({collection:name,removedAt:stamp(),value:read()[name].find(r=>r.id===data.id)});restore(next);save();};header.append(remove);row.append(header);
        const basics=el('div','fields three'), advanced=el('details','extras'), extraBody=el('div','fields three mt');advanced.append(el('summary','','信号与仓位明细（选填）'),extraBody);
        const mainNames=['kind','reason','signalTime','executionTime','price','quantity'];
        for(const def of defs){const field=definitionField(def,true);(name==='events'&&!mainNames.includes(def.name)?extraBody:basics).append(field);}
        row.append(basics);if(name==='events'){
          const output=el('p','event-output hint');output.dataset.eventOutput=data.id;row.append(output,advanced);
          const research=el('section','strength-panel conditional');research.dataset.strengthPanel=data.id;
          research.append(el('h3','','反向力度研究'),el('p','hint','含影线区间、实体与推动波段分别计算；没有强制退出阈值。'));
          const picks=el('div','fields two mt');
          for(const prefix of ['forward','reverse']){
            const l=el('label','',(prefix==='forward'?'同向':'反向')+'参考历史 K 线');const select=el('select');select.append(new Option('从完整 1H 行情选择（选填）',''));
            const bundle=record.extensions.candles;
            if(bundle?.instrument===record.values.instrument)(bundle.candles||[]).forEach(c=>select.append(new Option(M.bjTime(c.time).replace('T',' '),M.bjTime(c.time))));
            select.value=data[prefix+'Time']||'';
            select.onchange=()=>{
              if(!select.value)return;
              const next=read(),e=next.events[index];e.candleHistory=e.candleHistory||[];e.candleHistory.push({prefix,time:e[prefix+'Time']||null,ohlc:Object.fromEntries(['Open','High','Low','Close'].map(k=>[k,e[prefix+k]||null]))});
              e[prefix+'Time']=select.value;e.candleTF=bundle.timeframe;['Open','High','Low','Close'].forEach(k=>e[prefix+k]='');
              try{const applied=M.applyCandles(next,bundle);restore(applied.record);save();}catch(error){notice(error.message);}
            };
            l.append(select);picks.append(l);
          }
          research.append(picks);
          const strengthFields=el('details','extras');strengthFields.append(el('summary','','OHLC、计算口径与估算原文'));const grid=el('div','fields three mt');
          M.STRENGTH.forEach(def=>grid.append(definitionField(def,true)));strengthFields.append(grid);research.append(strengthFields);
          const strengthOutput=el('p','strength-output hint');strengthOutput.dataset.strengthOutput=data.id;research.append(strengthOutput);row.append(research);
        }
        row.querySelectorAll('[data-row-field]').forEach(c=>setControl(c,data[c.dataset.rowField]));box.append(row);
      });
    }
  }
  function save(){
    clearTimeout(timer);record=read();record.updatedAt=new Date().toISOString();
    try{
      if(protectedDraftRaw!==null){localStorage.setItem(KEY+'-unreadable-backup-'+Date.now(),protectedDraftRaw);protectedDraftRaw=null;}
      localStorage.setItem(KEY,JSON.stringify(record));byId('draft-status').textContent='V2 草稿已保存 · 当前浏览器';return true;
    }
    catch(e){byId('draft-status').textContent='草稿保存失败，请导出 JSON';notice('浏览器存储不可用或已满。请先导出 JSON；当前内容仍留在页面。');return false;}
  }
  function archiveCurrent(){
    if(!meaningful(read()))return true;
    try{const history=JSON.parse(localStorage.getItem(HISTORY)||'[]');if(!Array.isArray(history))throw Error('history');history.push({archivedAt:new Date().toISOString(),record:read()});localStorage.setItem(HISTORY,JSON.stringify(history));return true;}
    catch(e){notice('当前草稿无法归档，已保留页面内容。请先导出 JSON 或历史，再重试。');return false;}
  }
  function meaningful(r){return Object.entries(r.values).some(([k,v])=>k!=='tradeId'&&v!==''&&v!==null&&v!==undefined&&(!Array.isArray(v)||v.length))||r.events.length||r.targets.length||r.riskLegs.length||Object.keys(r.research).length;}
  function stage(next,message,{confirm=true}={}){
    const replace=()=>{if(!archiveCurrent())return;clearTimeout(timer);restore(next);save();setMode('edit');refreshHistory();byId('reset-confirm').hidden=true;pendingAction=null;notice(message+'。品种：'+(record.values.symbol||'未记录')+'；开仓：'+(record.values.entryTime?.replace('T',' ')||'未记录')+'。原草稿自动保存在历史中。');};
    if(!confirm||!meaningful(read())){replace();return;}
    pendingAction=replace;byId('reset-message').textContent=message+'。当前草稿先归档，不覆盖旧记录。';byId('reset-confirm').hidden=false;byId('cancel-reset').focus();byId('reset-confirm').scrollIntoView({block:'center'});
  }
  function displayValue(name,value){
    if(Array.isArray(value))return value.map(v=>displayValue(name,v)).join(' + ');
    if(value===null||value===undefined||value==='')return '未记录';
    const control=flatControls().find(c=>c.name===name&&c.tagName==='SELECT');return control?[...control.options].find(o=>o.value===String(value))?.textContent||String(value):String(value);
  }
  function appendFacts(parent,title,items){
    const filtered=items.filter(([,v])=>v!==undefined&&v!==null&&v!==''&&(!Array.isArray(v)||v.length));if(!filtered.length)return;
    const section=el('section','card-block');section.append(el('h3','',title));const dl=el('dl');
    filtered.forEach(([label,value])=>{const row=el('div','fact-line');row.append(el('dt','',label),el('dd','',M.str(value)));dl.append(row);});section.append(dl);parent.append(section);
  }
  function renderResearch(r){
    const s=M.summary(r),research=s.research,actual=research.actual||{},simulation=research.simulation||{},account=research.account||{};
    const brief=byId('research-summary');brief.replaceChildren();
    const automaticR=s.cost.net??s.cost.beforeFunding;
    const actualR=M.n(r.values.actualR)??automaticR;
    const tiles=[['实际 R'+(r.values.rBasis==='After Fees Before Funding'?'（扣费未含资金费）':''),actualR===null?'未知':M.fmt(actualR)+'R'],['持仓窗口 MFE / MAE',M.metricText(actual.mfe)+' / '+M.metricText(actual.mae)],['实际仓位收益峰值',M.metricText(account.peak)],['同口径浮盈回吐',M.metricText(account.giveback)]];
    if(!Object.keys(research).length&&actualR===null){brief.append(el('p','hint','导入成交或回算后，统计会显示在这里；未知项可以留空。'));}
    else
    for(const [title,value]of tiles){const tile=el('div');tile.append(el('span','',title),el('strong','',value));brief.append(tile);}
    const detail=byId('research-detail');detail.replaceChildren();
    for(const [title,window]of [['实际持仓窗口',actual],['原始 SL / TP 模拟窗口',simulation]]){
      const block=el('section','research-window');block.append(el('h3','',title));
      block.append(el('p','hint','MFE / MAE：'+M.metricText(window.mfe)+' / '+M.metricText(window.mae)));
      const dl=el('div','research-touch-row');M.LEVELS.forEach(level=>{const v=window.touches?.[level];dl.append(el('span',v===true?'touched':'',level+'R '+(v===true?'已触达':v===false?'未触达':'未知')));});block.append(dl);
      appendFacts(block,'来源与完整性',[['行情来源',window.source||'未知'],['行情周期',window.timeframe||'未知'],['完整性',window.completeness||'未知'],['起点 / 终点',(window.startTime||'未知')+' / '+(window.endTime||'未知')],['模拟结局',window.outcome||'']]);detail.append(block);
    }
    appendFacts(detail,'成本与实际 R',[['已记录 R 成本口径',displayValue('rBasis',r.values.rBasis)],['核验结果',s.cost.basis],['自动扣成交费未含资金费 R',s.cost.beforeFunding===null?'未知':M.fmt(s.cost.beforeFunding)+'R'],['自动核实全部成本净 R',s.cost.net===null?'未知':M.fmt(s.cost.net)+'R'],['仓位峰值 / 回吐成本口径',account.costBasis||'未知']]);
    const raw=el('details','extras');raw.append(el('summary','','查看导入的完整回算结构与来源'));const pre=el('pre','json-preview',JSON.stringify(research,null,2));raw.append(pre);detail.append(raw);
  }
  function update(){
    const r=read(),v=r.values,s=M.summary(r),risk=s.risk;
    byId('custom-symbol-field').hidden=v.symbol!=='other';byId('risk-legs-panel').hidden=v.entryComposition!=='multiple';
    const target=risk.targets[0];byId('planned-r').textContent=target?.planned===null||!target?'待确认':M.fmt(target.planned)+'R';byId('target-r').textContent=target?.actual===null||!target?'待确认':M.fmt(target.actual)+'R';byId('computed-risk').textContent=risk.initialRisk===null?'待确认':M.fmt(risk.initialRisk)+' USDT';
    byId('target-r-note').textContent='计划 RR 只用计划 Entry；实际目标 RR 只用实际 Entry。计算需确认原始 SL / TP；多档目标分别保存。';
    byId('stop-metrics').textContent='止损距离 '+M.fmt(risk.distance)+'；占实际 Entry '+M.fmt(risk.percent)+'%；ATR 倍数 '+M.fmt(risk.atrMultiple)+'。'+(risk.legs.length?'逐腿风险：'+risk.legs.map(M.fmt).join(' / ')+' USDT（不反推初始 1R）':'');
    byId('price-warning').hidden=!s.warnings.length;byId('price-warning').textContent=s.warnings.join(' ');
    byId('events-summary').textContent=s.events.length?'按实际执行时间与数量推算；最后剩余 '+M.fmt(s.events.at(-1).remaining)+'。未知执行不推算仓位。':'没有事件也可以生成卡片；不要把风险警告时间代替实际执行时间。';
    for(const [i,e]of r.events.entries()){
      const row=byId('events').children[i],st=s.events[i];if(!row)continue;
      row.querySelector('[data-event-output]').textContent=st.valid?'占初始 '+M.fmt(st.initialPercent)+'% · 占当时剩余 '+M.fmt(st.remainingPercent)+'% · 推算剩余 '+M.fmt(st.remaining):e.kind==='warning'?'仅风险警告：不计作成交或退出。':'比例等待可靠执行时间、数量与仓位记录。';
      row.querySelector('[data-strength-panel]').hidden=e.reason!=='反向力度防御';
      const strength=M.strength(e);row.querySelector('[data-strength-output]').textContent='同向 '+M.fmt(strength.forwardPercent)+'% · 反向 '+M.fmt(strength.reversePercent)+'% · 反向 / 同向 '+M.fmt(strength.ratio)+'；'+(strength.state==='interval-estimate'?'百分比原始估算，分母 '+(e.estimateDenominator||'未知'):strength.state==='calculated'?'由 OHLC / 波段端点与明确分母计算':'等待参考 K 线或原始估算')+'。反向实体占比 '+M.fmt(strength.reverse.bodyPercent)+'%；收盘位置 '+M.fmt(strength.reverse.closePosition)+'%（Low=0%，High=100%）。';
    }
    renderResearch(r);
  }
  function renderCard(r){
    const v=r.values,s=M.summary(r),card=byId('review-card');card.replaceChildren();
    const head=el('header','card-head'),title=el('div');title.append(el('div','card-overline','TRADING REVIEW V2 / 单笔复盘'),el('h2','',(v.symbol==='other'?M.str(v.customSymbol):M.str(v.symbol))+' · '+M.str(v.direction)));
    const side=el('div','card-side');side.append(el('strong','',M.str(v.exchange)),el('span','card-status',displayValue('status',v.status)));
    if(v.entryTime)side.append(el('div','','开仓 '+v.entryTime.replace('T',' ')));
    if(v.exitTime)side.append(el('div','','清仓 '+v.exitTime.replace('T',' ')));
    side.append(el('div','',r.tradeId));head.append(title,side);card.append(head);
    const prices=el('div','card-price-grid');for(const [label,value]of [['实际 Entry',M.noFill(v)?null:v.entry],['原始 SL',v.initialSL],['原始 TP',v.initialTP],['实际退出',M.noFill(v)?null:v.exit]]){const div=el('div','price-item');div.append(el('span','',label),el('b',value===null||value===''?'unrecorded':'',M.priceText(value)));prices.append(div);}card.append(prices);
    const meta=el('div','card-meta');meta.append(el('span','','SL：'+displayValue('slEvidence',v.slEvidence)),el('span','','首单数量：'+M.str(M.noFill(v)?null:v.quantity)),el('span','','原始风险：'+(s.risk.initialRisk===null?'未确认':M.fmt(s.risk.initialRisk)+' USDT')));card.append(meta);
    const grid=el('div','card-plan-grid');appendFacts(grid,'PLAN / 市场与入场',[['交易类别',v.tradeCategory],['模型',v.entryModel],['入场位置',v.entryLocation],['方向 / POI / 执行周期',[v.biasTF?.join('+'),v.poiTF?.join('+'),v.executionTF?.join('+')].filter(Boolean).join(' / ')],['POI 回踩',v.poiTouches],['实际下单',M.noFill(v)?'未成交':v.orderType],['交易逻辑',v.thesis]]);
    const optionalNames=['plannedEntry','tpEvidence','slType','movedSL','stopFillPrice','atr','atrTF','atrPeriod','riskEvidenceNote','poiFormedTime','poiLow','poiHigh','poiRetestTime','sameDisplacement','oppositeDisplacement','displacementTF','breakLevel','closeConfirmation','logicNotes','positionRemainder'];appendFacts(grid,'CONTEXT / 已填写补充',optionalNames.filter(k=>v[k]!==''&&v[k]!==null&&v[k]!==undefined).map(k=>[M.labelMap[k]||k,displayValue(k,v[k])]));card.append(grid);
    if(r.targets.length)appendFacts(card,'原始目标',r.targets.map((t,i)=>['TP'+(i+1),M.str(t.price)+(t.percent?' · '+t.percent+'%':'')+' · '+displayValue('tpEvidence',t.evidence)]));
    if(r.riskLegs.length)appendFacts(card,'逐腿建仓',r.riskLegs.map((l,i)=>['建仓 '+(i+1),M.str(l.time)+' · Entry '+M.str(l.entry)+' · SL '+M.str(l.sl)+' · 数量 '+M.str(l.quantity)]));
    if(r.events.length&&!M.noFill(v)){
      const section=el('section','card-events');section.append(el('h3','','MANAGEMENT / 管理事件'));
      r.events.forEach((e,i)=>{
        const st=s.events[i],p=el('p','card-optional'),kind=options(M.EVENT[0].options).find(([val])=>val===e.kind)?.[1]||'未分类事件';
        let line=(i+1)+'. '+kind+(e.reason?' · '+e.reason:'')+'；风险信号 '+M.str(e.signalTime)+' → 实际执行 '+M.str(e.executionTime);
        if(e.price||e.quantity)line+='；价格 '+M.str(e.price)+' / 数量 '+M.str(e.quantity);
        if(st.valid)line+='；占初始 '+st.initialPercent.toFixed(2)+'%，占当时剩余 '+st.remainingPercent.toFixed(2)+'%，余 '+M.fmt(st.remaining);
        if(e.preplannedPercent)line+='；比例 '+(e.preplannedPercent==='no'?'主观 / 临场决定':'事前制定');
        if(e.intentionalRemainder)line+='；'+(e.intentionalRemainder==='yes'?'有意保留':e.intentionalRemainder==='no'?'操作残余':'已无剩余');
        if(e.signalTF||e.confirmation)line+='；'+M.str(e.signalTF)+' '+M.str(e.confirmation);
        if(e.signalRole||e.signalType)line+='；'+[e.signalRole,e.signalType].filter(Boolean).join(' / ');
        if(e.newSL)line+='；调整后 SL '+M.priceText(e.newSL);
        if(e.recordedRemaining!==''&&e.recordedRemaining!==undefined&&e.recordedRemaining!==null)line+='；记录余仓 '+M.fmt(e.recordedRemaining);
        if(e.reason==='反向力度防御'){
          const q=M.strength(e),measure=options(M.STRENGTH.find(f=>f.name==='measure').options).find(([k])=>k===e.measure)?.[1]||'口径未知';line+='；'+measure+' 同向 '+M.fmt(q.forwardPercent)+'% / 反向 '+M.fmt(q.reversePercent)+'%，比 '+M.fmt(q.ratio)+'；分母 '+M.str(e.estimateDenominator||e.denominator);
          for(const prefix of ['forward','reverse'])if(e[prefix+'Open'])line+='；'+(prefix==='forward'?'同向':'反向')+'K '+M.str(e[prefix+'Time'])+' OHLC '+['Open','High','Low','Close'].map(k=>M.priceText(e[prefix+k])).join('/')+'，实体占比 '+M.fmt(q[prefix].bodyPercent)+'%，收盘位置 '+M.fmt(q[prefix].closePosition)+'%';
          if(e.structureBreak)line+='；同时结构突破 '+e.structureBreak;
        }
        if(e.note)line+='；'+e.note;p.textContent=line;section.append(p);
      });card.append(section);
    }
    const actual=s.research.actual||{},account=s.research.account||{},result=el('div','card-result-grid');
    const automaticR=s.cost.net??s.cost.beforeFunding;
    const results=[[M.n(v.actualR)!==null?'已记录实际 R':'自动实际 R',M.noFill(v)?'不适用':M.n(v.actualR)!==null?M.fmt(v.actualR)+'R':automaticR===null?'未确认':M.fmt(automaticR)+'R'],['成本口径',s.cost.basis==='成本未核实'?s.cost.basis:displayValue('rBasis',s.cost.basis)],['实际 MFE / MAE',M.metricText(actual.mfe)+' / '+M.metricText(actual.mae)],['人工评级',displayValue('quality',v.quality)]];
    for(const [label,value]of results){const item=el('div','result-item');item.append(el('span','',label),el('b','',value));result.append(item);}card.append(result);
    if(account.peak?.state&&account.peak.state!=='unknown')appendFacts(card,'仓位收益研究',[['峰值 / 同口径回吐',M.metricText(account.peak)+' / '+M.metricText(account.giveback)+' · '+M.str(account.costBasis)]]);
    appendFacts(card,'已记录补充',[['结果状态',v.resultStatus||(!s.cost.allCostsKnown&&v.status==='closed'?'成本未知（保留已知口径 R）':'')],['执行遵循',v.adherence],['该不该做',v.shouldTake],['整体退出原因',v.exitReasons],['管理补充',v.managementNotes],['旧版手填 MFE / MAE',v.mfe||v.mae?M.str(v.mfe)+' / '+M.str(v.mae):''],['旧版手填收益峰值',v.equityPeakR],['成本核实说明',v.costNotes]]);
    const review=el('div','review-lines');for(const [label,value,cls]of [['做得好的',v.didWell,''],['实际规则问题',[v.mistake==='None'?'人工确认无主要问题':v.mistake,v.cause].filter(Boolean).join(' · '),''],['心理研究',v.psychology?.join(' + '),''],['评级依据',v.qualityBasis,''],['待核实',v.qualityPending,''],['待补充',v.questions,''],['下次只改一件事',v.nextAction,'next']]){if(!value&&cls!=='next')continue;const line=el('div','review-line '+cls);line.append(el('b','',label),el('p','',value||'未记录'));review.append(line);}card.append(review);
    if(s.warnings.length)card.append(el('p','card-alert','待核查：'+s.warnings.join(' ')));
    const foot=el('footer','card-foot');foot.append(el('span','','北京时间 UTC+8 · 未知不等于 0 · 研究不构成强制退出规则'),el('span','','整理于 '+generatedAt));card.append(foot);
  }
  function setMode(next){
    if(next==='card'){record=read();generatedAt=stamp();renderCard(record);save();}
    mode=next;document.body.classList.toggle('capture',next==='card');form.hidden=next==='card';byId('screenshot-view').hidden=next!=='card';byId('data-tools').hidden=next==='card';
    byId('edit-mode').setAttribute('aria-pressed',String(next==='edit'));byId('card-mode').setAttribute('aria-pressed',String(next==='card'));window.scrollTo({top:0,behavior:'instant'});
  }
  function download(name,data){const blob=new Blob([JSON.stringify(data,null,2)+'\n'],{type:'application/json'}),url=URL.createObjectURL(blob),a=el('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
  function refreshHistory(){
    const select=byId('draft-history');select.replaceChildren(new Option('选择历史草稿',''));
    try{const history=JSON.parse(localStorage.getItem(HISTORY)||'[]');history.map((item,i)=>({item,i})).reverse().forEach(({item,i})=>select.append(new Option(M.str(item.record?.values?.symbol)+' · '+M.str(item.archivedAt),String(i))));}catch(e){notice('历史草稿读取失败；不会覆盖原存储，请导出备份。');}
  }
  function addCatalog(records,prefix){
    if(!Array.isArray(records))throw Error('导入库 records 必须是数组。');
    const normalized=M.sortRecords(records.map(raw=>M.normalize(raw))),group=el('optgroup');group.label=prefix;
    let firstIndex=null;
    normalized.forEach(r=>{const idx=catalog.length;if(firstIndex===null)firstIndex=idx;catalog.push(r);group.append(new Option((r.values.entryTime||'未记录时间').replace('T',' ')+' · '+(r.values.symbol||r.values.instrument||'未知品种')+' '+(r.values.direction||''),String(idx)));});byId('history-select').append(group);
    return firstIndex;
  }
  async function loadCatalog(){
    byId('history-select').replaceChildren(new Option('选择后导入，不覆盖原始来源',''));
    const results=await Promise.allSettled([fetch('data/review-imports-v2.json').then(r=>{if(!r.ok)throw Error('library');return r.json();}),...['cl','zec'].map(s=>fetch('tests/fixtures/review-v2-'+s+'.json').then(r=>{if(!r.ok)throw Error(s);return r.json();}))]);
    if(results[0].status==='fulfilled'){const lib=results[0].value;addCatalog(lib.records,'历史交易 · 最新在前');byId('import-status').textContent=lib.records.length+' 笔历史交易 · 按开仓时间倒序 · 数据截至 2026-12-09';}else byId('import-status').textContent='历史库读取失败；仍可填写或导入 JSON。';
    const fixtures=results.slice(1).filter(r=>r.status==='fulfilled').map(r=>r.value);if(fixtures.length)addCatalog(fixtures,'本轮真实交易验收案例（含用户新增说明）');
  }
  form.addEventListener('input',event=>{
    const field=event.target;
    if(['required','structure'].includes(field.name)&&field.checked){const same=flatControls().filter(c=>c.name===field.name);if(field.value==='None')same.forEach(c=>c.checked=c.value==='None');else same.filter(c=>c.value==='None').forEach(c=>c.checked=false);}
    update();clearTimeout(timer);timer=setTimeout(save,200);
  });
  for(const [id,name]of [['add-target','targets'],['add-leg','riskLegs'],['add-event','events']])byId(id).onclick=()=>{const next=read();next[name].push({id:M.id()});restore(next);save();};
  form.onsubmit=event=>event.preventDefault();
  ['generate','generate-bottom','card-mode'].forEach(id=>byId(id).onclick=()=>setMode('card'));['edit-mode','return-edit'].forEach(id=>byId(id).onclick=()=>setMode('edit'));
  byId('new-trade').onclick=()=>stage(M.normalize({version:2,values:{}}),'开始新的一笔');
  byId('confirm-reset').onclick=()=>pendingAction?.();byId('cancel-reset').onclick=()=>{pendingAction=null;byId('reset-confirm').hidden=true;};
  byId('export-json').onclick=()=>{save();download(read().tradeId.replace(/[^A-Za-z0-9_-]/g,'_')+'.json',read());};
  byId('export-history').onclick=()=>{try{const raw=localStorage.getItem(HISTORY)||'[]';download('trade-review-history.json',{schema:'trade-review-archive',version:2,records:JSON.parse(raw),current:read(),legacyV1:localStorage.getItem(OLD_KEY)});}catch(e){notice('历史读取失败，原存储未改动。');}};
  byId('restore-history').onclick=()=>{try{const selected=byId('draft-history').value;if(selected==='')return;const history=JSON.parse(localStorage.getItem(HISTORY)||'[]');stage(M.normalize(history[Number(selected)].record),'已恢复历史草稿',{confirm:false});}catch(e){notice(e.message);}};
  byId('import-history').onclick=()=>{const index=byId('history-select').value;if(index!=='')stage(catalog[Number(index)],'已载入 '+(catalog[Number(index)].values.symbol||'交易'),{confirm:false});};
  byId('import-json').onchange=async event=>{
    const file=event.target.files?.[0];if(!file)return;
    try{
      if(file.size>15*1024*1024)throw Error('文件超过 15MB，请先拆分或使用生成脚本提取导入库。');
      const data=JSON.parse(await file.text());
      if(data.schema==='trade-review-candles'){const result=M.applyCandles(read(),data);result.record.extensions.candles=data;stage(result.record,'已导入行情，匹配 '+result.count+' 根参考 K 线',{confirm:false});}
      else if(data.schema==='trade-review-research'){if(data.version!==2)throw Error('回算版本不支持。');stage(M.mergeResearch(read(),data.research,data.tradeId),'已导入此交易的回算结果',{confirm:false});}
      else {
        const records=M.importRecords(data);
        if(records.length===1)stage(records[0],'已导入 '+(records[0].values.symbol||'交易'),{confirm:false});
        else{const first=addCatalog(records,'本次 JSON · 最新在前');byId('history-select').value=String(first);notice('已读取 '+records.length+' 笔交易，已选中最新一笔。点击「载入交易」即可回填。');}
      }
    }catch(e){notice('导入失败：'+e.message+' 原草稿未改变。','error');}finally{event.target.value='';}
  };
  byId('copy-record').onclick=async()=>{
    const output=M.recordText(read(),mode==='card'?generatedAt:stamp());
    try{await navigator.clipboard.writeText(output);notice('文字记录已复制，含全部事件、来源与回算明细。');}
    catch(e){const area=el('textarea');area.value=output;area.rows=12;area.readOnly=true;area.setAttribute('aria-label','可手动复制的文字记录');notice('请全选下方文字后复制。');byId('notice').append(area);area.focus();area.select();}
  };
  try{const raw=localStorage.getItem(KEY),old=localStorage.getItem(OLD_KEY);if(raw){record=M.normalize(JSON.parse(raw));restored=true;}else if(old){record=M.normalize(JSON.parse(old));restored=true;notice('已迁移旧版草稿；旧版存储原样保留，不覆盖。');}}
  catch(e){try{protectedDraftRaw=localStorage.getItem(KEY);}catch(storageError){}notice('草稿未自动恢复：'+e.message+'；原存储保持不变，保存新草稿前会先原样备份。');}
  restore(record);refreshHistory();if(restored)byId('draft-status').textContent='已恢复草稿 · 旧版本原样保留';
  root.addEventListener('beforeunload',()=>{if(meaningful(read()))save();});
  loadCatalog().catch(e=>notice('历史库暂不可用：'+e.message));
})(typeof globalThis!=='undefined'?globalThis:window);
