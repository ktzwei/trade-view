(function(root){
  'use strict';
  const M=typeof module==='object'&&module.exports?require('./review-template-model.js'):root.ReviewModel;
  const VERSION=2;
  const LEVELS=['0.5','1','1.5','2','2.5','3','4','5','6','8','10'];
  const clone=x=>JSON.parse(JSON.stringify(x));
  const n=M.n, ms=M.epoch, reliable=x=>['order','before','user'].includes(x);
  const val=x=>x!==undefined&&x!==null&&x!=='';
  const stable=x=>JSON.stringify(x,(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v);
  const digest=text=>{let a=2166136261,b=2246822507;for(let i=0;i<text.length;i++){a=Math.imul(a^text.charCodeAt(i),16777619);b=Math.imul(b^text.charCodeAt(i),3266489909);}return (a>>>0).toString(16)+(b>>>0).toString(16);};
  const metric=(a,b,source)=>a===null||a===undefined?{state:'unknown',value:null,lower:null,upper:null,source}:b===null||b===undefined?{state:'interval',value:null,lower:a,upper:null,source}:M.metric(null,a,b,source);
  const TIMEFRAMES={'1m':60000,'5m':300000,'15m':900000,'30m':1800000,'1H':3600000,'4H':14400000,'1D':86400000,'1W':604800000};
  const SUBJECTIVE=['initialSL','initialTP','slEvidence','tpEvidence','tpBasis','stopTriggerPrice','plannedEntry','planTiming','planNotes','originalPlan','tradeCategory','slType','reviewModel','confirmationMode','required','entryModel','entrySetupModel','entryLocation','biasTF','poiTF','executionTF','dealingRange','htfSweep','originalDOL','intermediateDOL','ltfEntryPoi','signalCandleQuality','followThrough','poiAttention','poi','atrTF','poiTouches','poiLow','poiHigh','poiFormedTime','poiRetestTime','htfBias','marketCondition','sameDisplacement','oppositeDisplacement','displacementTF','breakLevel','closeConfirmation','logicNotes','thesis','invalidation','trigger','sweep','displacement','structure','htfTF','ltfTF','psychology','managementIssues','quality','qualityBasis','qualityPending','questions','mistake','cause','didWell','nextAction','adherence','shouldTake','positionRemainder','strategyExitTime','managementNotes','exitReasons','management','reviewState','bias1W','bias1D','bias4H','bias1H'];
  const EVENT_NOTES=['reason','otherReason','signalTime','signalTF','confirmation','signalRole','signalType','otherSignalType','preplannedPercent','newSL','intentionalRemainder','note','forwardTime','reverseTime','candleTF','measure','denominator','referencePrice','structureBreak','strengthNote','candleBindings','candleHistory','signalCandle','forwardCandle','reverseCandle','structureMeaning','previousSL','residualKind','forwardPercent','reversePercent','estimateDenominator','forwardWaveStart','forwardWaveEnd','reverseWaveStart','reverseWaveEnd','sweptLiquidityLevel','sweepQuality','reverseDisplacement','reverseMomentumStage','pushEfficiency','candleOverlap','reverseFollowThrough','reverseFvg','brokenStructureLevel','originalDolChanged','signalStage','userJudgment','actualAction','otherActualAction','actionR','actionPercent','managementBasis'];
  const ENTRY_COMBINATIONS=['entryMethods','reviewModels','entryConditions'];
  SUBJECTIVE.push(...ENTRY_COMBINATIONS,'entryRuleNotes');
  function tradeTime(record,key){
    const entered=ms(record.values[key]);if(!Number.isFinite(entered)||record.provenance.userEditedKeys?.includes(key))return entered;
    const fills=fillsOf(record),candidate=key==='entryTime'?fills.find(f=>f.kind==='entry')?.time:key==='exitTime'?fills.filter(f=>f.kind==='exit').at(-1)?.time:n(record.provenance.fieldSources?.strategyExitTime?.executionTimeMs);
    // Display uses seconds; never discard exchange execution milliseconds.
    if(Number.isFinite(candidate)&&ms(M.bjTime(candidate))===entered)return candidate;
    if(key==='strategyExitTime'&&record.values[key]===record.values.exitTime)return tradeTime(record,'exitTime');
    return entered;
  }
  function eventTime(event){const entered=ms(event.executionTime),source=n(event.executionTimeMs);return Number.isFinite(source)&&ms(M.bjTime(source))===entered?source:entered;}
  function mergeRecord(oldRecord,newRecord){
    const incoming=M.normalize(newRecord);if(!oldRecord)return incoming;
    const prior=M.normalize(oldRecord);if(prior.tradeId!==incoming.tradeId)throw Error('不同 Trade ID 不能合并。');
    const out=clone(incoming),conflicts=[];
    for(const key of SUBJECTIVE)if(prior.provenance.userEditedKeys?.includes(key)||ENTRY_COMBINATIONS.includes(key)&&Object.hasOwn(prior.values,key)||val(prior.values[key])&&(!Array.isArray(prior.values[key])||prior.values[key].length)){
      if(val(incoming.values[key])&&stable(incoming.values[key])!==stable(prior.values[key]))conflicts.push({field:key,existing:prior.values[key],incoming:incoming.values[key]});
      out.values[key]=clone(prior.values[key]);
    }
    out.extensions={...clone(prior.extensions),...out.extensions};
    for(const extKey of ['aiReview','finalReview','gdocArchive','screenshots','ruleMeta'])if(prior.extensions?.[extKey]!==undefined)out.extensions[extKey]=clone(prior.extensions[extKey]);
    out.provenance={...clone(prior.provenance),...out.provenance,userEditedKeys:[...new Set([...(prior.provenance.userEditedKeys||[]),...(out.provenance.userEditedKeys||[])])],reimportConflicts:[...new Map([...(prior.provenance.reimportConflicts||[]),...conflicts].map(c=>[stable(c),c])).values()]};
    if(prior.targets.length||prior.extensions.removedRows?.some(row=>row.collection==='targets'))out.targets=clone(prior.targets);
    if(prior.riskLegs.length)out.riskLegs=out.riskLegs.map(leg=>{const p=prior.riskLegs.find(x=>x.id===leg.id);return p?{...leg,userEditedKeys:p.userEditedKeys||[],...Object.fromEntries(['sl','evidence','note'].filter(k=>p.userEditedKeys?.includes(k)||val(p[k])).map(k=>[k,p[k]]))}:leg;});
    out.events=out.events.map(e=>{
      const p=prior.events.find(p=>p.id===e.id||(e.fillBillIds?.length&&p.fillBillIds?.length&&e.fillBillIds.some(id=>p.fillBillIds.includes(id))));
      if(!p)return e;return {...e,userEditedKeys:p.userEditedKeys||[],...Object.fromEntries(EVENT_NOTES.filter(k=>p.userEditedKeys?.includes(k)||val(p[k])).map(k=>[k,clone(p[k]??null)]))};
    });
    const incomingIds=new Set(out.events.map(x=>x.id));out.events.push(...prior.events.filter(e=>!incomingIds.has(e.id)&&['warning','adjust','note'].includes(e.kind)));
    out.events.sort((a,b)=>{const at=ms(a.executionTime||a.signalTime),bt=ms(b.executionTime||b.signalTime);return Number.isFinite(at)&&Number.isFinite(bt)?at-bt:Number.isFinite(at)?1:Number.isFinite(bt)?-1:0;});
    return M.normalize(out);
  }
  function uniqueRecords(records){
    const index=new Map();for(const raw of records){const r=M.normalize(raw);index.set(r.tradeId,mergeRecord(index.get(r.tradeId),r));}return M.sortRecords([...index.values()]);
  }
  function validRows(rows){
    const seen=new Map();if(!Array.isArray(rows))throw Error('行情 rows 必须是数组。');
    for(const raw of rows){
      const r=Array.isArray(raw)?raw.slice(0,6):[ms(raw.time),n(raw.open),n(raw.high),n(raw.low),n(raw.close),raw.durationMs||60000];
      if(r.length!==6||r.some(x=>typeof x!=='number'||!Number.isFinite(x))||r[0]<0||r[5]<=0||Math.min(...r.slice(1,5))<=0||r[3]>Math.min(r[1],r[4])||r[2]<Math.max(r[1],r[4])||r[3]>r[2])throw Error('行情 OHLC 或时间无效。');
      if(seen.has(r[0])&&stable(seen.get(r[0]))!==stable(r))throw Error('同一时间的行情冲突。');seen.set(r[0],r);
    }return [...seen.values()].sort((a,b)=>a[0]-b[0]);
  }
  function validateMarket(record,market){
    if(market?.schema!=='trade-review-market'||market.version!==1)throw Error('行情包版本无效。');
    if(market.tradeId&&market.tradeId!==record.tradeId)throw Error('行情包 Trade ID 与交易不匹配。');
    if(market.instrument!==record.values.instrument||market.exchange!==record.values.exchange)throw Error('行情交易所 / 合约与交易不匹配。');
    return {...market,priceRows:validRows(market.priceRows),markRows:validRows(market.markRows||[])};
  }
  function gaps(rows,start,end){let cursor=start;const out=[];for(const r of rows){if(r[0]+r[5]<=start||r[0]>=end)continue;if(r[0]>cursor)out.push([cursor,Math.min(end,r[0])]);cursor=Math.max(cursor,r[0]+r[5]);}if(cursor<end)out.push([cursor,end]);return out;}
  function strategyEnd(record,asof){
    const v=record.values,explicit=tradeTime(record,'strategyExitTime');if(Number.isFinite(explicit)&&record.provenance.userEditedKeys?.includes('strategyExitTime'))return explicit;
    const executions=record.events.filter(e=>e.kind==='exit'&&Number.isFinite(ms(e.executionTime)));
    const meaningful=executions.filter(e=>e.reason!=='操作残余清理'&&e.residualKind!=='operation');
    if(executions.some(e=>e.reason==='操作残余清理'||e.residualKind==='operation'))return meaningful.length?Math.min(Number.isFinite(explicit)?explicit:Infinity,Math.max(...meaningful.map(eventTime))):NaN;
    if(Number.isFinite(explicit))return explicit;
    return Number.isFinite(tradeTime(record,'exitTime'))?tradeTime(record,'exitTime'):asof;
  }
  function dependencies(record,window,asof,marketRevision=record.research?.marketFingerprints?.[window]||null){
    const v=record.values,identity={engineVersion:VERSION,tradeId:record.tradeId,exchange:v.exchange||null,instrument:v.instrument||null,direction:v.direction||null,entry:v.entry||null,initialSL:v.initialSL||null,slEvidence:v.slEvidence||null,entryTime:tradeTime(record,'entryTime'),marketRevision};
    const eventFacts=record.events.filter(e=>['exit','add'].includes(e.kind)).map(e=>({id:e.id,kind:e.kind,executionTime:eventTime(e),price:e.price,quantity:e.quantity}));
    if(window==='simulation')return {...identity,initialTP:v.initialTP||null,tpEvidence:v.tpEvidence||null,targets:record.targets,entryComposition:v.entryComposition,riskLegs:record.riskLegs,horizon:Math.min(tradeTime(record,'entryTime')+30*86400000,asof)};
    const end={exitTime:tradeTime(record,'exitTime'),strategyExitTime:tradeTime(record,'strategyExitTime'),status:v.status,positionRemainder:v.positionRemainder,events:eventFacts,residuals:record.events.filter(e=>e.kind==='exit').map(e=>[e.id,e.reason==='操作残余清理',e.intentionalRemainder,e.residualKind||null]),asof:v.status==='closed'?null:asof};
    if(window==='actual')return {...identity,...end};
    return {...identity,...end,quantity:v.quantity,quantityEvidence:v.quantityEvidence,pointValue:v.pointValue,contractEvidence:v.contractEvidence,contractType:v.contractType,entryComposition:v.entryComposition,riskLegs:record.riskLegs,grossPnl:v.grossPnl,fees:v.fees,funding:v.funding,fundingVerified:M.fundingVerified(record),fills:record.provenance.fills||[],fundingBills:record.provenance.fundingBills||[]};
  }
  function windowStates(record,asof=record.research?.asofMs||ms(record.research?.asof)||Date.now(),versions=null){
    const result={};for(const key of ['actual','simulation','account']){
      const expected=stable(dependencies(record,key,asof,versions?versions[key]:record.research?.marketFingerprints?.[key]||null)),saved=record.research?.dependencies?.[key];
      result[key]={state:saved===expected?'current':'pending',fingerprint:expected};
    }return result;
  }
  function riskDistance(record){const v=record.values,sgn=v.direction==='Long'?1:v.direction==='Short'?-1:0;return sgn&&n(v.entry)>0&&n(v.initialSL)>0&&reliable(v.slEvidence)&&sgn*(n(v.entry)-n(v.initialSL))>0?sgn*(n(v.entry)-n(v.initialSL)):null;}
  function excursion(rows,start,end,entry,sl,direction,observed=[],open=false){
    const unknown={mfe:metric(null,null,'same-contract candles'),mae:metric(null,null,'same-contract candles'),touches:Object.fromEntries(LEVELS.map(r=>[r,null])),touchStates:Object.fromEntries(LEVELS.map(r=>[r,'unknown'])),completeness:'unknown',startTime:M.bjTime(start),endTime:M.bjTime(end),timeframe:'mixed',source:'same-contract confirmed candles'};
    if(!Number.isFinite(start)||!Number.isFinite(end)||end<=start||!(entry>0)||!['Long','Short'].includes(direction))return {...unknown,reason:'invalid_window'};
    const selected=rows.filter(c=>c[0]<end&&c[0]+c[5]>start),inside=selected.filter(c=>c[0]>=start&&c[0]+c[5]<=end),missing=gaps(selected,start,end);
    const known=[entry,...observed.filter(x=>n(x)>0).map(Number)];
    const highLo=Math.max(...known,...inside.map(c=>c[2])),lowLo=Math.min(...known,...inside.map(c=>c[3]));
    const highHi=Math.max(...known,...selected.map(c=>c[2])),lowHi=Math.min(...known,...selected.map(c=>c[3]));
    const long=direction==='Long',risk=n(sl)>0&&(long?sl<entry:sl>entry)?Math.abs(entry-sl):null;
    const mf=[Math.max(0,long?highLo-entry:entry-lowLo),missing.length?null:Math.max(0,long?highHi-entry:entry-lowHi)];
    const ma=[Math.max(0,long?entry-lowLo:highLo-entry),missing.length?null:Math.max(0,long?entry-lowHi:highHi-entry)];
    const divide=b=>risk?b.map(x=>x===null?null:x/risk):[null,null],a=divide(mf),b=divide(ma);
    const touches=Object.fromEntries(LEVELS.map(level=>[level,a[0]!==null&&a[0]>=Number(level)?true:a[1]!==null&&a[1]<Number(level)&&!open?false:null]));
    return {...unknown,mfe:metric(...a,'confirmed same-contract candles'),mae:metric(...b,'confirmed same-contract candles'),priceMfeBounds:mf,priceMaeBounds:ma,highBounds:[highLo,missing.length?null:highHi],lowBounds:[lowLo,missing.length?null:lowHi],touches,touchStates:Object.fromEntries(LEVELS.map(l=>[l,touches[l]===true?'hit':touches[l]===false?'miss':open&&!missing.length?'observing':'unknown'])),gaps:missing,completeness:missing.length?'incomplete':'complete',strictRisk:!!risk,bars:selected.length,source:'confirmed same-contract OHLC; boundary bars retain intervals'};
  }
  function targets(record){
    const v=record.values,ts=record.targets.length?record.targets:[{price:v.initialTP,evidence:v.tpEvidence,percent:'100'}];
    if(ts.length===1&&!val(ts[0].percent))return [{...ts[0],percent:100}];return ts;
  }
  function simulate(record,rows,asof,scheme=null){
    const v=record.values,entry=n(v.entry),sl=n(v.initialSL),sgn=v.direction==='Long'?1:-1,d=riskDistance(record),start=tradeTime(record,'entryTime'),end=Math.min(start+30*86400000,asof);
    const ts=targets(record),out={outcome:'unknown',grossR:null,netR:null,reason:null,touches:Object.fromEntries(LEVELS.map(l=>[l,null])),touchStates:Object.fromEntries(LEVELS.map(l=>[l,'unknown'])),startTime:M.bjTime(start),endTime:M.bjTime(end),researchEndTime:M.bjTime(end),source:'confirmed same-contract candles',timeframe:'mixed',completeness:'unknown'};
    if(!d||v.entryComposition==='multiple'||!ts.length||ts.some(t=>!reliable(t.evidence||v.tpEvidence)||!(n(t.price)>0)||sgn*(n(t.price)-entry)<=0))return {...out,reason:'original_plan_not_reliable'};
    if(ts.some(t=>n(t.percent)===null||n(t.percent)<=0)||ts.reduce((a,t)=>a+n(t.percent),0)>100.000001)return {...out,reason:'original_target_allocation_unknown'};
    const ordered=ts.map(t=>({...t,price:n(t.price),fraction:n(t.percent)/100,r:sgn*(n(t.price)-entry)/d})).sort((a,b)=>a.r-b.r);
    const originalMax=Math.max(...ordered.map(t=>t.r)),ineligible=LEVELS.filter(l=>Number(l)>originalMax);
    const touchStates={...out.touchStates};ineligible.forEach(l=>touchStates[l]='not_applicable');
    const make=(data)=>({...out,...data,touchStates:{...touchStates,...data.touchStates,...Object.fromEntries(ineligible.map(l=>[l,'not_applicable']))},eligibleLevels:LEVELS.filter(l=>!ineligible.includes(l)),excludedLevels:ineligible});
    let scheduled=ordered,partialFraction=0;
    if(scheme){
      if(scheme.targetR>originalMax)return make({reason:'partial_target_exceeds_original_tp',outcome:'not_applicable'});
      const qty=n(v.quantity),lot=n(record.extensions.contractMetadata?.lotSz);
      if(!(qty>0&&lot>0))return make({reason:'lot_size_or_quantity_unknown'});
      const part=Math.floor(qty*scheme.fraction/lot+1e-10)*lot;
      if(!(part>0&&qty-part>=lot-1e-9))return make({reason:'partial_not_executable_at_lot_size'});
      partialFraction=part/qty;
      if(ordered.length!==1)return make({reason:'scheme_requires_single_original_target'});
      scheduled=[{price:entry+sgn*scheme.targetR*d,fraction:partialFraction,r:scheme.targetR,partial:true},{...ordered[0],fraction:1-partialFraction}];
    }
    let remaining=1,gross=0,cursor=start,peakLow=0,peakHigh=0;const fills=[],hit=new Set();let targetIndex=0;
    const projectedEquity=favorable=>{let g=gross,q=remaining;for(let i=targetIndex;i<scheduled.length&&scheduled[i].r<=favorable;i++){const f=Math.min(q,scheduled[i].fraction);g+=f*scheduled[i].r;q-=f;}return g+q*Math.min(favorable,originalMax);};
    const finish=(outcome,at,terminal)=>{
      const touch=Object.fromEntries(LEVELS.map(l=>[l,ineligible.includes(l)?null:hit.has(l)?true:terminal&&sgn*((sgn>0?terminal[2]:terminal[3])-entry)/d>=Number(l)&&outcome==='sl'?null:false]));
      const prefix=terminal?excursion(rows,start,terminal[0],entry,sl,v.direction,fills.map(f=>f.price)):null;
      const full=excursion(rows,start,at,entry,sl,v.direction,fills.map(f=>f.price));
      const bound=(key)=>{const a=prefix?.[key]?.lower??0,b=full[key]?.upper;return metric(a,b,'simulation terminal candle interval');};
      return make({outcome,grossR:gross,netR:null,endTime:M.bjTime(at),endMs:at,completeness:'complete',touches:touch,touchStates:Object.fromEntries(LEVELS.map(l=>[l,ineligible.includes(l)?'not_applicable':touch[l]===true?'hit':touch[l]===false?'miss':'unknown'])),fills,partialFraction,mfe:bound('mfe'),mae:bound('mae'),equityPeak:metric(Math.max(peakLow,gross),Math.max(peakHigh,gross),'simulation gross'),giveback:metric(Math.max(0,peakLow-gross),Math.max(0,peakHigh-gross),'simulation gross')});
    };
    for(const c of rows){
      const [t,o,h,l,close,step]=c;if(t+step<=start||t>=end)continue;
      if(t>cursor)return make({reason:'missing_market_interval',gaps:[[cursor,t]]});
      const stop=sgn>0?l<=sl:h>=sl,target=scheduled[targetIndex],take=target&&(sgn>0?h>=target.price:l<=target.price),fav=sgn*( (sgn>0?h:l)-entry)/d;
      if(t<start||t+step>end){if(stop||take)return make({reason:'boundary_order_unknown',ambiguousBar:t});cursor=Math.max(cursor,t+step);continue;}
      const stopAtOpen=sgn>0?o<=sl:o>=sl;
      if(stopAtOpen){fills.push({ts:t,price:o,fraction:remaining,kind:'stop_gap'});gross+=remaining*sgn*(o-entry)/d;return finish('sl',t,c);}
      const targetOpen=target&&(sgn>0?o>=target.price:o<=target.price);
      if(stop&&take&&!targetOpen)return make({reason:'same_candle_sl_tp_order_unknown',ambiguousBar:t});
      peakLow=Math.max(peakLow,gross+remaining*sgn*(o-entry)/d);peakHigh=Math.max(peakHigh,projectedEquity(fav));
      while(scheduled[targetIndex]&&(sgn>0?h>=scheduled[targetIndex].price:l<=scheduled[targetIndex].price)){
        const target=scheduled[targetIndex],thisTargetOpen=sgn>0?o>=target.price:o<=target.price;if(stop&&!thisTargetOpen)return make({reason:'same_candle_sl_tp_order_unknown',ambiguousBar:t});
        const fraction=Math.min(remaining,target.fraction);fills.push({ts:t,price:target.price,fraction,kind:target.partial?'partial':'tp'});gross+=fraction*target.r;remaining-=fraction;targetIndex++;
        for(const level of LEVELS)if(Number(level)<=target.r&&!ineligible.includes(level))hit.add(level);
        if(remaining<=1e-9)return finish('tp',t+step,c);
      }
      if(stop){fills.push({ts:t,price:sl,fraction:remaining,kind:'sl'});gross-=remaining;return finish('sl',t+step,c);}
      peakLow=Math.max(peakLow,gross+remaining*Math.min(fav,originalMax));for(const level of LEVELS)if(Number(level)<=Math.min(fav,originalMax)&&!ineligible.includes(level))hit.add(level);
      cursor=Math.max(cursor,t+step);
    }
    if(cursor<end)return make({reason:'missing_market_tail',gaps:[[cursor,end]]});
    const ex=excursion(rows,start,end,entry,sl,v.direction,fills.map(f=>f.price),true);
    return make({...ex,outcome:'observing',reason:'uniform_horizon_or_asof',fills,grossR:null,realizedGrossR:gross,partialFraction});
  }
  function fillsOf(record){
    return (record.provenance.fills||[]).map(f=>({id:f.billId,time:n(f.executionTimeMs)||n(f.fillTime)||n(f.ts),kind:f.role==='entry'?'entry':'exit',quantity:n(f.allocated_size??f.fillSz),price:n(f.fillPx),fee:n(f.fee),pnl:n(f.fillPnl)})).sort((a,b)=>a.time-b.time||String(a.id).localeCompare(String(b.id)));
  }
  function objective(record){
    const fills=fillsOf(record),entries=fills.filter(f=>f.kind==='entry'),exits=fills.filter(f=>f.kind==='exit'),weighted=rows=>rows.length&&rows.every(f=>f.quantity>0&&f.price>0)?rows.reduce((s,f)=>s+f.quantity*f.price,0)/rows.reduce((s,f)=>s+f.quantity,0):null;
    const firstOrder=record.provenance.fills?.find(f=>f.role==='entry')?.ordId;
    const first=firstOrder?record.provenance.fills.filter(f=>f.role==='entry'&&f.ordId===firstOrder):[];
    const firstQty=first.length?first.reduce((s,f)=>s+n(f.allocated_size??f.fillSz),0):n(record.values.quantity);
    const start=entries[0]?.time??ms(record.values.entryTime),end=record.values.status==='closed'?exits.at(-1)?.time??ms(record.values.exitTime):null;
    return {weightedEntry:weighted(entries),weightedExit:weighted(exits),initialQuantity:firstQty,holdingMs:Number.isFinite(start)&&Number.isFinite(end)?end-start:null,grossPnl:exits.length&&exits.every(f=>f.pnl!==null)?exits.reduce((s,f)=>s+f.pnl,0):n(record.values.grossPnl),fees:fills.length&&fills.every(f=>f.fee!==null)?fills.reduce((s,f)=>s+f.fee,0):n(record.values.fees)};
  }
  function account(record,rows,asof){
    const v=record.values,events=fillsOf(record),ct=n(v.pointValue),rk=M.risk(record),risk=rk.initialRisk??rk.firstLegRisk,start=tradeTime(record,'entryTime'),end=strategyEnd(record,asof),out={startTime:M.bjTime(start),endTime:M.bjTime(end),peak:metric(null,null,'mark price'),giveback:metric(null,null,'mark price'),costBasis:'After Fees Before Funding',grossR:null,afterFeesR:null,netR:null,completeness:'unknown'};
    const facts=objective(record);out.grossR=risk>0&&facts.grossPnl!==null?facts.grossPnl/risk:null;out.afterFeesR=risk>0&&facts.grossPnl!==null&&facts.fees!==null?(facts.grossPnl+facts.fees)/risk:null;
    out.fundingVerified=M.fundingVerified(record);
    out.netR=out.afterFeesR!==null&&n(v.funding)!==null&&out.fundingVerified?out.afterFeesR+n(v.funding)/risk:null;
    if(!(ct>0)||!events.length||!Number.isFinite(end)||events.some(f=>!(f.quantity>0&&f.price>0)||!Number.isFinite(f.time)))return out;
    let qty=0,cost=0,realized=0,fees=0,lo=0,hi=0,unknown=false,feeUnknown=false;const timeline=[];
    for(let i=0;i<events.length;i++){
      const e=events[i];if(e.time>end)break;
      const before=realized+fees+(qty>0?(v.direction==='Long'?1:-1)*(e.price-cost/qty)*qty*ct:0);
      if(e.kind==='entry'){cost+=e.quantity*e.price;qty+=e.quantity;}else{if(e.quantity>qty+1e-8)return {...out,reason:'exit_exceeds_position'};cost-=qty?cost/qty*e.quantity:0;qty-=e.quantity;if(e.pnl===null)return {...out,reason:'execution_pnl_unknown'};realized+=e.pnl;}
      if(e.fee===null)feeUnknown=true;else fees+=e.fee;
      const after=realized+fees+(qty>0?(v.direction==='Long'?1:-1)*(e.price-cost/qty)*qty*ct:0);timeline.push({id:e.id,time:e.time,before,after,remaining:qty,basis:'execution_price_after_fees_before_funding'});
      const next=Math.min(events[i+1]?.time??end,end);if(qty<=1e-9){lo=Math.max(lo,realized+fees);hi=Math.max(hi,realized+fees);continue;}if(next<=e.time)continue;
      const selected=rows.filter(c=>c[0]<next&&c[0]+c[5]>e.time),inside=selected.filter(c=>c[0]>=e.time&&c[0]+c[5]<=next),sgn=v.direction==='Long'?1:-1,avg=cost/qty;
      if(gaps(selected,e.time,next).length)unknown=true;
      const observed=[];for(const c of selected){if(c[0]>=e.time)observed.push(c[1]);if(c[0]+c[5]<=next)observed.push(c[4]);}inside.forEach(c=>observed.push(sgn>0?c[2]:c[3]));
      if(observed.length)lo=Math.max(lo,realized+fees+sgn*((sgn>0?Math.max(...observed):Math.min(...observed))-avg)*qty*ct);
      if(selected.length)hi=Math.max(hi,realized+fees+sgn*((sgn>0?Math.max(...selected.map(c=>c[2])):Math.min(...selected.map(c=>c[3])))-avg)*qty*ct);
    }
    let endLo=realized+fees,endHi=endLo;
    if(qty>1e-9){const c=rows.find(c=>c[0]<=end&&c[0]+c[5]>end);if(!c){endLo=endHi=null;}else{const prices=c[0]===end?[c[1],c[1]]:[c[3],c[2]],sgn=v.direction==='Long'?1:-1,vals=prices.map(p=>realized+fees+sgn*(p-cost/qty)*qty*ct);endLo=Math.min(...vals);endHi=Math.max(...vals);}}
    if(endLo!==null){lo=Math.max(lo,endLo);hi=Math.max(hi,endHi);}
    const divide=x=>risk>0&&x!==null?x/risk:null;
    const ratios=endLo!==null&&lo>0&&hi>0&&!unknown?[endLo/lo*100,endLo/hi*100,endHi/lo*100,endHi/hi*100]:[];
    return {...out,peak:feeUnknown?metric(null,null,'fees incomplete'):metric(divide(lo),unknown?null:divide(hi),'actual size / mark price / after execution fees before funding'),giveback:feeUnknown||endLo===null?metric(null,null,'window endpoint unknown'):metric(divide(Math.max(0,lo-endHi)),unknown?null:divide(Math.max(0,hi-endLo)),'same-window mark equity after fees before funding'),peakCashBounds:[lo,unknown?null:hi],endCashBounds:[endLo,endHi],remaining:qty,timeline,retentionPercentBounds:ratios.length?[Math.min(...ratios),Math.max(...ratios)]:[null,null],completeness:unknown||feeUnknown?'incomplete':'complete'};
  }
  function aggregate(rows,timeframe){
    const step=TIMEFRAMES[timeframe];if(!step)return [];
    const groups=new Map(),offset=timeframe==='1W'?4*86400000:0;
    for(const c of rows){const t=Math.floor((c[0]-offset)/step)*step+offset;if(!groups.has(t))groups.set(t,[]);groups.get(t).push(c);}
    return [...groups].sort((a,b)=>a[0]-b[0]).map(([t,cs])=>({time:t,open:cs[0][1],high:Math.max(...cs.map(c=>c[2])),low:Math.min(...cs.map(c=>c[3])),close:cs.at(-1)[4],durationMs:step,confirmed:gaps(cs,t,t+step).length===0}));
  }
  function atr(rows,at,timeframe='1H',period=14){
    const candles=aggregate(rows,timeframe).filter(c=>c.confirmed&&c.time+c.durationMs<=at);if(candles.length<period+1)return null;
    const cs=candles.slice(-period-1);return cs.slice(1).reduce((sum,c,i)=>sum+Math.max(c.high-c.low,Math.abs(c.high-cs[i].close),Math.abs(c.low-cs[i].close)),0)/period;
  }
  function candleStats(c,reference,atrValue){const range=c.high-c.low,body=c.close-c.open;return {range,body:Math.abs(body),directionalMove:body,rangePercent:reference>0?range/reference*100:null,bodyMovePercent:reference>0?body/reference*100:null,bodyPercent:range>0?Math.abs(body)/range*100:null,closePosition:range>0?(c.close-c.low)/range*100:null,atrMultiple:atrValue>0?Math.abs(body)/atrValue:null,bodyAtrMultiple:atrValue>0?Math.abs(body)/atrValue:null,rangeAtrMultiple:atrValue>0?range/atrValue:null};}
  function management(record,market){
    const rows=market.priceRows,v=record.values,d=riskDistance(record),sign=v.direction==='Long'?1:-1,end=strategyEnd(record,market.asofMs),tradeStart=tradeTime(record,'entryTime');
    return record.events.map((e,index)=>{
      const execution=eventTime(e),signal=ms(e.signalTime),out={id:e.id,executionR:d&&n(e.price)>0?sign*(n(e.price)-n(v.entry))/d:null,signalR:null,delayMs:null,rChange:null,reference:null,remainingExcursion:null,researchWarnings:[]};
      if(e.kind==='warning')out.executionR=null;
      if(Number.isFinite(signal)&&Number.isFinite(execution)&&signal<=execution){const c=rows.find(c=>c[0]+c[5]===signal);if(c&&d)out.signalR=sign*(c[4]-n(v.entry))/d;out.delayMs=execution-signal;out.rChange=out.signalR!==null&&out.executionR!==null?out.executionR-out.signalR:null;}
      if(Number.isFinite(signal)&&Number.isFinite(execution)&&signal>execution)out.researchWarnings.push('风险信号晚于执行，不计算管理效果。');
      const tf=e.candleTF||e.signalTF||'1H',candles=aggregate(rows,tf),f=candles.find(c=>c.time===ms(e.forwardTime)),r=candles.find(c=>c.time===ms(e.reverseTime));
      if(f&&r){
        if(!f.confirmed||!r.confirmed)out.researchWarnings.push('参考K线未完整收盘。');
        if(f.time>=r.time)out.researchWarnings.push('同向参考必须早于反向信号。');
        const cutoff=Number.isFinite(execution)?execution:end;
        if(Number.isFinite(cutoff)&&r.time+r.durationMs>cutoff)out.researchWarnings.push('反向K线收盘晚于实际执行 / 策略退出，禁止使用未来行情。');
        if(sign*(f.close-f.open)<=0||sign*(r.close-r.open)>=0)out.researchWarnings.push('参考K线方向与同向 / 反向定义不一致。');
        if(!out.researchWarnings.length){const denominator=f.open,a=candleStats(f,denominator,atr(rows,f.time,tf)),b=candleStats(r,denominator,atr(rows,r.time,tf)),body=Math.abs(f.close-f.open);out.reference={forward:f,reverse:r,normalizationPrice:denominator,normalization:'both amplitudes divided by forward open',same:a,opposite:b,relativeRange:a.range>0?b.range/a.range:null,directionalOffset:body>0?Math.abs(r.close-r.open)/body:null,referenceCloseRetracement:body>0?sign*(f.close-r.close)/body:null,referenceBodyRetracedFraction:body>0?Math.min(1,Math.max(0,sign*(f.close-r.close)/body)):null};}
      }
      const st=M.eventStats(record)[index];if(st?.remaining>0&&Number.isFinite(execution)&&execution>=tradeStart)out.remainingExcursion=excursion(rows,execution,end,n(v.entry),d?n(v.initialSL):null,v.direction,[],v.status!=='closed');
      return out;
    });
  }
  function poiTouches(record,rows){
    const v=record.values,lo=n(v.poiLow),hi=n(v.poiHigh),formed=ms(v.poiFormedTime),end=tradeTime(record,'entryTime');
    if(!(lo>0&&hi>=lo)||!Number.isFinite(formed)||!Number.isFinite(end)||formed>=end)return {state:'unknown',count:null,reason:'POI 区域或形成时间未知'};
    const cs=rows.filter(c=>c[0]>=formed&&c[0]<end);let count=0,upper=0,inside=false;
    for(const c of cs){const hit=c[2]>=lo&&c[3]<=hi;if(hit&&!inside){upper++;if(c[0]+c[5]<=end)count++;}inside=hit;}
    if(gaps(cs,formed,end).length)return {state:'unknown',count:null,lower:count,upper:null,reason:'POI 历史行情有缺口'};
    return {state:count===upper?'exact':'interval',count:count===upper?count:null,lower:count,upper,definition:'forming candle excluded; contiguous contact is one retest'};
  }
  function setPoiFromCandle(record,candle,rows,kind){
    if(!candle.confirmed||candle.time+candle.durationMs>ms(record.values.entryTime))throw Error('只能选择开仓前已确认收盘的 POI 参考。');
    let lo=candle.low,hi=candle.high,formed=candle.time+candle.durationMs;
    if(['IMB','FVG'].includes(kind)){
      const cs=aggregate(rows,Object.keys(TIMEFRAMES).find(k=>TIMEFRAMES[k]===candle.durationMs)||'1H'),i=cs.findIndex(c=>c.time===candle.time),a=cs[i-1],b=cs[i+1];
      if(!a?.confirmed||!b?.confirmed||b.time+b.durationMs>ms(record.values.entryTime))throw Error('三根已确认K线证据不足，不自动生成 IMB/FVG。');
      if(a.high<b.low){lo=a.high;hi=b.low;}else if(b.high<a.low){lo=b.high;hi=a.low;}else throw Error('所选三根K线没有可靠失衡区。');formed=b.time+b.durationMs;
    }
    const out=clone(record);Object.assign(out.values,{poiLow:String(lo),poiHigh:String(hi),poiFormedTime:M.bjTime(formed)});out.provenance.poiSelection={candle,kind,method:['IMB','FVG'].includes(kind)?'confirmed_three_candle_gap':'user_confirmed_candle_range'};return out;
  }
  function recalculate(record,rawMarket,{force=false}={}){
    const market=validateMarket(record,rawMarket),out=clone(record),v=out.values,asof=n(market.asofMs)||Date.now(),prior=record.research||{};
    const start=tradeTime(record,'entryTime'),end=strategyEnd(record,asof),entry=n(v.entry),sl=riskDistance(record)?n(v.initialSL):null;
    const hashRows=(rows,finish)=>digest(JSON.stringify(rows.filter(c=>c[0]<finish&&c[0]+c[5]>start)));
    const versions={actual:hashRows(market.priceRows,end),simulation:hashRows(market.priceRows,Math.min(start+30*86400000,asof)),account:hashRows(market.markRows,end)},states=windowStates(record,asof,versions);
    const research={...clone(prior),engineVersion:VERSION,tradeId:record.tradeId,asof:new Date(asof).toISOString(),asofMs:asof,marketFingerprints:versions,dependencies:{...(prior.dependencies||{})},updatedWindows:[]};
    for(const key of ['actual','simulation','account'])if(force||states[key].state!=='current'){
      if(key==='actual')research.actual=excursion(market.priceRows,start,end,entry,sl,v.direction,record.events.filter(e=>e.kind==='exit'&&eventTime(e)<=end).map(e=>n(e.price)),v.status!=='closed');
      if(key==='simulation')research.simulation=simulate(out,market.priceRows,asof);
      if(key==='account')research.account=account(out,market.markRows,asof);
      research.dependencies[key]=states[key].fingerprint;research.updatedWindows.push(key);
    }
    research.management=management(out,market).map(effect=>{const event=out.events.find(e=>e.id===effect.id),timeline=research.account?.timeline?.filter(t=>event.fillBillIds?.includes(t.id))||[],rk=M.risk(out),risk=rk.initialRisk??rk.firstLegRisk,stats=M.eventStats(out)[out.events.indexOf(event)];return {...effect,defenseInitialPercent:['反向力度防御','结构破位防御','反向信号后延迟退出'].includes(event.reason)&&stats?.valid?stats.initialPercent:null,accountBeforeR:risk>0&&timeline.length?timeline[0].before/risk:null,accountAfterR:risk>0&&timeline.length?timeline.at(-1).after/risk:null,accountEffectBasis:'execution price; after actual execution fees before funding'};});research.poiTouches=poiTouches(out,market.priceRows);
    research.schemes={noPartial:research.simulation,at15R40:simulate(out,market.priceRows,asof,{targetR:1.5,fraction:.4}),at2RThird:simulate(out,market.priceRows,asof,{targetR:2,fraction:1/3}),at2R40:simulate(out,market.priceRows,asof,{targetR:2,fraction:.4})};
    const objectiveData=objective(out),a=atr(market.priceRows,start,v.atrTF||'1H',14),risk=M.risk(out);
    research.automatic={...objectiveData,atr:a,atrPeriod:14,atrTF:v.atrTF||'1H',slAtrMultiple:risk.distance!==null&&a>0?risk.distance/a:null,stopPercent:risk.percent,initialPriceRisk:risk.distance,initialCashRisk:risk.initialRisk??risk.firstLegRisk,weightedTargetRR:targets(out).every(t=>n(t.percent)>0&&M.rr(v.entry,v.initialSL,t.price,v.direction)!==null)&&Math.abs(targets(out).reduce((s,t)=>s+n(t.percent),0)-100)<1e-6?targets(out).reduce((s,t)=>s+n(t.percent)/100*M.rr(v.entry,v.initialSL,t.price,v.direction),0):null};
    research.managementComparison={actualGrossR:research.account?.grossR??null,fixedPlanGrossR:research.simulation?.grossR??null,grossRDifference:research.account?.grossR!==null&&research.account?.grossR!==undefined&&research.simulation?.grossR!==null&&research.simulation?.grossR!==undefined?research.account.grossR-research.simulation.grossR:null,basis:'gross execution PnL vs original-plan gross scenario; hypothetical fees/funding/slippage unknown'};
    out.research=research;return out;
  }
  function currentResearch(record){
    if(M.noFill(record.values)||record.research?.tradeId&&record.research.tradeId!==record.tradeId)return {};
    const states=windowStates(record),out={tradeId:record.tradeId,pendingWindows:[]};
    for(const key of ['actual','simulation','account'])if(states[key].state==='current')out[key]=record.research[key];else out.pendingWindows.push(key);
    if(out.pendingWindows.length===3)return {};
    if(!out.pendingWindows.length){out.management=record.research.management;out.automatic=record.research.automatic;out.poiTouches=record.research.poiTouches;out.schemes=record.research.schemes;out.managementComparison=record.research.managementComparison;}
    return out;
  }
  function reachSummary(records,window){
    const data=records.map(raw=>{const record=M.normalize(raw);return {record,result:currentResearch(record)[window]};});
    return LEVELS.map(level=>{let hit=0,miss=0,unknown=0,observing=0,notApplicable=0;
      for(const {record,result} of data){const state=result?.touchStates?.[level];
        if(state==='not_applicable'||M.noFill(record.values))notApplicable++;else if(state==='observing')observing++;else if(state==='hit'||result?.touches?.[level]===true)hit++;else if(state==='miss'||result?.touches?.[level]===false)miss++;else unknown++;
      }return {level,hit,miss,unknown,observing,notApplicable,samples:hit+miss,probability:hit+miss?hit/(hit+miss):null};
    });
  }
  const api={VERSION,LEVELS,TIMEFRAMES,SUBJECTIVE,EVENT_NOTES,stable,tradeTime,eventTime,mergeRecord,uniqueRecords,validRows,validateMarket,gaps,strategyEnd,dependencies,windowStates,riskDistance,excursion,simulate,objective,account,aggregate,atr,candleStats,management,poiTouches,setPoiFromCandle,recalculate,currentResearch,reachSummary};
  if(typeof module==='object'&&module.exports)module.exports=api;else root.ReviewEngine=api;
})(typeof globalThis!=='undefined'?globalThis:window);
