(function (root) {
  'use strict';
  const LEVELS = ['0.5','1','1.5','2','2.5','3','4','5','6','8','10'];
  const TF = ['1W','1D','4H','1H','30m','15m','5m','1m'];
  const EVIDENCE = [['order','原始委托确认'],['before','事前文字确认'],['user','用户事后明确确认'],['estimate','图示估算']];
  const REASONS = ['原始SL','原始TP','分批止盈','反向力度防御','结构破位防御','反向信号后延迟退出','主动锁定利润','到达结构支撑或阻力','移动止损','心理因素','操作残余清理','其他'];
  const ICT_SETUPS = [['HTF POI','高周期关注区 · 自定义'],['LTF Confirmation','低周期确认 · 自定义'],['ICT 2022','2022 流动性反转'],['OTE','OTE 深度回撤'],['Silver Bullet','Silver Bullet 银子弹'],['Breaker','Breaker 破坏块回踩'],['Unicorn','Unicorn · 破坏块与缺口重叠'],['Turtle Soup','Turtle Soup 假突破反转'],['MMXM','MMXM 做市商买卖框架'],['Other','其他 / 自定义']];
  const ENTRY_METHODS = [
    {value:'Direct POI Entry',label:'到位直接入场',summary:'到计划关注区即执行',detail:'价格到达事先选定的关注区（POI）便执行，没有额外等待反应或结构确认。若分批建仓用了其他方式，请在理由中说明各笔先后。'},
    {value:'Reaction + Pullback',label:'反应后回踩',summary:'先看反应，再等回踩',detail:'先观察关注区出现拒绝或顺向反应，再等待后续回踩入场；写清反应是什么、回踩哪个位置。回踩位置不必固定为 FVG。'},
    {value:'Structure Confirmation',label:'结构确认后入场',summary:'等指定结构条件成立',detail:'等待事先指定的结构突破或转移条件成立，再执行。注明周期、被突破的摆点，以及盘中还是收盘确认；可以在确认后继续等回踩。'},
    {value:'Breakout Entry',label:'突破时跟进',summary:'突破指定价位时执行',detail:'以突破事先指定的价位或区间作为直接触发。突破后等待回踩可另外选择“反应后回踩”，并记录执行顺序。'},
    {value:'主动跟价入场',label:'主动跟价入场',summary:'价格已走开，主动跟进',detail:'价格已经向预期方向移动，主动追随当前价格执行。记录与原计划位置的距离和跟进原因；该标签本身不等于违规或 FOMO。'},
    {value:'Other',label:'其他方式',summary:'在入场理由中说明',detail:'上述方式无法准确表达时，保留自己的执行步骤与判断标准。'}
  ];
  const ENTRY_CONDITIONS = [['HTF Bias','高周期方向一致'],['POI','到达计划关注区'],['Sweep','扫过旧高 / 旧低'],['Reaction','出现拒绝 / 顺向反应'],['Displacement','出现明显方向位移'],['Structure','指定结构得到确认'],['Retest','回踩计划位置'],['Time Window','符合计划交易时段'],['Target Space','有明确目标与风险空间']];
  const SETUP_GUIDES = {
    'HTF POI':{conditions:'记录高周期关注区域及其依据；这是一种自定义背景分类。',boundary:'只标出一个区域，不代表任何具名 ICT 模型完整成立。'},
    'LTF Confirmation':{conditions:'记录低周期上等待的具体确认：周期、摆点、触发和收盘标准。',boundary:'低周期确认是一种流程描述，不自动等于 2022 模型。'},
    'ICT 2022':{conditions:'明确流动性目标 → 扫流动性 → 反向有力位移突破短期结构 → 该位移内的 FVG 回撤机会。',boundary:'只有一次结构突破或任意 FVG，不足以确认整套模型。',source:'https://www.youtube.com/watch?v=Bkt8B3kLATQ',sourceLabel:'ICT 2022 · Episode 6'},
    OTE:{conditions:'先明确方向和测量的推动段，再观察其深度回撤；原课常用 62%–79%，70.5% 为参考。',boundary:'必须说明测量哪一段；单纯落在斐波那契区间不代表成立。可叠加结构确认或其他模型。',source:'https://www.youtube.com/watch?v=Cg0-CFJOJvg',sourceLabel:'ICT · OTE Primer'},
    'Silver Bullet':{conditions:'原课窗口为纽约当地 03:00–04:00、10:00–11:00、14:00–15:00；在所采用窗口内结合流动性目标与相应 FVG 寻找设置与入场，持仓可延续至窗外。',boundary:'需要按纽约夏令时换算，不能全年固定北京时间；不是到点就下单。可与 OTE、2022 条件组合。',source:'https://www.youtube.com/watch?v=tRq1hyGGtl4',sourceLabel:'ICT · Silver Bullet'},
    Breaker:{conditions:'扫旧高 / 低流动性 → 反向突破中间短期摆点 → 回测相关破坏块区域，并明确下一流动性目标。',boundary:'任意失效 OB 或支撑阻力翻转，不足以自动归类。',source:'https://www.youtube.com/watch?v=yFpHbBnsK_c',sourceLabel:'ICT 2022 · Episode 39'},
    Unicorn:{conditions:'常见组合定义：有效 Breaker 与同向 FVG 在价格区域重叠，观察两者交集。',boundary:'不是任意 OB + FVG，也不是同方向但互不重叠。名称与完整清单存在社区用法，这里只记录组合。',source:'https://www.youtube.com/watch?v=HuZurY0ghDI',sourceLabel:'ICT Episode 37 · Breaker/FVG 实例'},
    'Turtle Soup':{conditions:'旧高 / 低假突破或流动性运行后出现拒绝，研究反向机会；另记具体触发与拒绝证据。',boundary:'新高 / 低或一根影线本身不够；不统一要求 2022 的完整确认链。',source:'https://www.youtube.com/watch?v=oALYX0HCSYw',sourceLabel:'ICT · Rejection Block'},
    MMXM:{conditions:'做市商买入 / 卖出的大框架：交代整理、流动性运行、反转、再积累 / 再分配等阶段，并标记本笔所处位置。',boundary:'单个结构转移或 FVG 不代表整个框架。框架内可再使用 2022、OTE 或 Breaker 入场。',source:'https://www.youtube.com/watch?v=iKsIbUblSWM',sourceLabel:'ICT · Market Maker Models'},
    Other:{conditions:'在入场理由中记录自己的模型名称、执行顺序和具体标准。',boundary:'保留未确认状态，不根据最终盈亏倒推模型成立。'}
  };
  const PERSONAL_SETUPS = [
    {value:'HTF POI',label:'高周期到区执行',summary:'在计划 POI 触价入场',status:'文档多笔使用',conditions:'先判断本笔采用的高周期背景与方向，标出带周期的关注区 → 到达该区按计划执行。已明确采用此流程的交易，不额外强制 1H、15m 或 5m 确认。',trigger:'计划区域触价；多笔用预挂限价单，但订单类型仍单独记录。',boundary:'“不等额外确认”必须有本笔事前约定，未知不能当作不需要。OTE、OB、IMB 是可叠加的位置标签；高周期先转强也是背景条件。',examples:'JP225 10/9、BTC 10/8、XAU 10/14；HYPE 10/2 是 4H 结构转强后回调至 1H POI 的变体。'},
    {value:'Strict LTF Pullback',label:'正式结构确认',summary:'等本笔要求的结构条件',status:'历史严格确认流程',conditions:'高周期关注区到达 → 在原计划选定的低周期等待结构确认 → 再考虑回调入场。Sweep、Displacement、关键结构、触发中哪些必需，逐笔以事前要求为准。',trigger:'指定周期和摆点的确认成立后，在计划回调位置执行。',boundary:'Internal MSB 不自动等于关键结构突破；只检查本笔要求的条件。后来的宽松确认不能追溯替代早期严格标准。',examples:'明确 HTF → LTF 确认：CL 10/20、ETH 10/29、HYPE 11/4、CL 11/18。QQQ 10/2 则明确记载未等必要确认属于该笔偏差。'},
    {value:'Reaction Pullback',label:'反应后等待回调',summary:'先看反应 / 位移，再等回调',status:'含不同确认强度的流程',conditions:'先出现本笔要求的价格反应或方向位移 → 等待回调到计划有效 POI → 再执行。不能仅凭反应就立即入场，也不把每种反应都命名为正式 MSB。',trigger:'本笔所需反应已出现，再回到计划位置。强 K + HH 的宽松多单要求强阳之后确立更高高点，再回调 POI；不是只有强 K 就买。',boundary:'HYPE 11/10 的强 K + HH 是已确认多单子例；空单不能未经说明自动镜像。ZEC 11/6 的要求是 Bearish MSB 或强阴线，不能改成两者必须同时。CL 12/7 的回调参考灵活，不固定信号 K 的 50%。',examples:'位移 / 强 K 后回调：BTC 10/19、ZEC 11/6、ZHONGJI 11/11、ETH 11/17；强阳 + HH：HYPE 11/10；信号 K 高点参考：CL 12/7（计划与成交关联仍为候选）。'}
  ];
  const MODEL_OPTIONS = [...PERSONAL_SETUPS.map(x=>[x.value,x.label]),...ICT_SETUPS.filter(([key])=>!PERSONAL_SETUPS.some(x=>x.value===key))];
  const WORKFLOW_DOCS = {
    manual: { title: '分析手册', fullTitle: '交易复盘分析方法与持仓管理研究手册', url: 'https://docs.google.com/document/d/1UoOt9tHTsJ3NboL-jsAalbwu5hzbmlcY8FXE_XtY8R4/edit' },
    archive: { title: '交易复盘档案', fullTitle: '逐笔复盘及原始截图档案', url: 'https://docs.google.com/document/d/16gYSHlO1vvtG8lGN8UGj2v-8K3cLcXS3uli6nIHy-dU/edit' },
    dashboard: { title: '交易面板', fullTitle: '交易面板', url: 'https://ktzwei.github.io/trade-dashboard' },
    auditSheet: { title: '交易总审计表', fullTitle: '交易总审计表', url: 'https://docs.google.com/spreadsheets/d/1N93uZxN2l1C-Y2wO8vdgqx0MLOJ1i0w7DxSHNyjEo1A/edit' },
    legacyBackup: { title: '历史备份', fullTitle: '历史备份，仅用于恢复', url: 'https://docs.google.com/document/d/18YmJqPGeHoPZdiHyHLnranvbD-plOXdhPlwXRJrdfWA/edit' }
  };
  const MODEL_DOC_URL = WORKFLOW_DOCS.manual.url;
  const RULE_VERSION_META = {
    version: 'manual-2026-12-12',
    effectiveDate: '2026-12-12',
    rrPolicyNote: '自 2026-12-12 起已取消统一最低 RR 门槛；RR 作为研究指标，仅当该笔交易事前另有明确强制 RR 要求时才进行违规核查。历史交易保留当时适用规则，不批量重评。',
    sourceOfTruth: WORKFLOW_DOCS.manual.url
  };
  const QUADRANT_QUALITIES = ['Good Win', 'Good Loss', 'Bad Win', 'Bad Loss'];
  const BE_QUALITIES = ['Good BE', 'Bad BE'];
  const VALID_QUALITIES = [...QUADRANT_QUALITIES, ...BE_QUALITIES, 'N/A'];
  const ARCHIVE_STATUS_DISPLAY = {
    unarchived: '未归档',
    text_archived_images_pending: '文字已归档，图片待补',
    complete: '完整归档',
    failed: '归档失败',
    pending_verification: '待核验'
  };
  const PSYCHOLOGY = ['害怕利润回吐','害怕少赚','执着原始TP','害怕止损','急于回本','FOMO','退出犹豫','赌博心理','希望式持仓','确认偏误','锚定偏误','缺乏管理规则','无明显心理干扰'];
  const MANAGEMENT_ISSUES = ['过度防御','低估反向风险','缺乏管理规则','过早移至保本','止损移动过紧','反向信号后延迟处理','无明显管理问题'];
  const f = (name,label,type='text',options=null,extra={}) => ({name,label,type,options,...extra});
  const FIELDS = {
    basic: [f('tradeCategory','交易类别','select',['未分类','ICT/SMC主策略','PA尝试','消息驱动','其他']),f('tradeId','Trade ID','text',null,{readonly:true}),f('positionRemainder','剩余仓位性质','select',[['intentional','有意保留'],['residual','操作残余'],['none','已无剩余仓位']])],
    risk: [f('tpEvidence','原始 TP 依据','select',EVIDENCE),f('tpBasis','TP 结构或流动性依据','text'),f('slType','止损类型','select',['Swing High/Low','Protected Structure','OB','IMB/FVG','信号K线','ATR','固定比例','其他']),f('stopTriggerPrice','止损触发价','number'),f('movedSL','当前 / 移动后 SL','number'),f('stopFillPrice','实际止损成交价格','number'),f('atr','ATR 数值','number'),f('atrTF','ATR 周期','select',TF),f('atrPeriod','ATR 参数长度','number'),f('quantityEvidence','数量依据','select',[['fills','成交档案确认'],['order','原始订单确认'],['user','用户明确确认']]),f('pointValue','每单位数量 × 价格变动的 USDT 乘数','number'),f('contractEvidence','乘数依据','select',[['metadata','合约元数据确认'],['user','用户明确确认']]),f('contractType','合约计价','select',[['linear','线性 USDT 计价'],['inverse','反向 / 非线性（暂不自动算风险）']]),f('riskEvidenceNote','SL / TP / 乘数依据原文','textarea'),f('originalPlan','原始交易计划','textarea')],
    logic: [f('entryModel','进场方式','select',['Direct POI Entry','Reaction + Pullback','Structure Confirmation','Breakout Entry','主动跟价入场','Other']),f('entrySetupModel','实际入场模型','select',[['HTF POI Touch','HTF POI Touch（到位触价）'],['Reaction + Pullback','Reaction + Pullback（反应后回调）'],['Structure Confirmation','Structure Confirmation（结构确认）'],['Single TF Confirmation','单周期确认'],['Other','其他自定义模型']]),f('entryLocation','具体入场位置','multi',['OTE','OB','FVG','IMB','Breaker','信号K线最高点','信号K线最低点','信号K线50%','结构位','其他']),f('biasTF','方向分析周期','multi',TF),f('poiTF','POI 定位周期','multi',TF),f('executionTF','入场执行周期','multi',TF),f('dealingRange','Dealing Range / 交易区间','text'),f('htfSweep','HTF 流动性清扫 (Sweep)','select',[['Yes','已出现'],['Partial','局部 / 不充分'],['No','未出现'],['N/A','不适用']]),f('originalDOL','原始目标流动性 (Draw on Liquidity)','text'),f('intermediateDOL','中间流动性目标（可选）','text'),f('ltfEntryPoi','LTF Entry POI','text'),f('signalCandleQuality','信号 K 线质量 (PA)','select',[['Strong','强信号 K'],['Moderate','中等'],['Weak','弱信号 K'],['None','未出现'],['N/A','不适用']]),f('followThrough','后续跟随 (Follow Through · PA)','select',[['Strong','强跟随'],['Weak','弱跟随'],['None','无跟随'],['N/A','不适用']]),f('poiAttention','当时是否关注回踩次数','select',['关注','未关注']),f('poiTouches','当时记录的回踩次数（旧记录）','select',['首次','第二次','第三次及以上','当时未关注']),f('poiFormedTime','POI 形成时间','datetime-local'),f('poiLow','POI 下沿','number'),f('poiHigh','POI 上沿','number'),f('poiRetestTime','实际回踩时间','datetime-local'),f('sameDisplacement','同向位移强度','select',['强','中','弱','未出现','不适用']),f('oppositeDisplacement','反向位移强度','select',['强','中','弱','未出现','不适用']),f('displacementTF','位移观察周期','select',TF),f('breakLevel','突破结构级别','select',['内部结构','关键短期结构','外部 / 受保护结构','未突破','不适用']),f('closeConfirmation','收盘确认方式','select',['盘中观察','实体收盘确认','连续收盘确认','未确认','不适用']),f('logicNotes','结构 / 确认补充','textarea')],
    management: [f('exitReasons','退出原因','multi',REASONS)],
    result: [f('resultStatus','结果状态','select',['盈利','亏损','保本','成本未知','未结束','不适用']),f('grossPnl','实际毛盈亏 USDT','number'),f('costNotes','成本核实说明','textarea')],
    review: [f('psychology','心理研究标签','multi',PSYCHOLOGY),f('managementIssues','管理问题 / 研究标签','multi',MANAGEMENT_ISSUES),f('qualityBasis','评级依据','textarea'),f('qualityPending','待核实原因','textarea'),f('questions','待补充问题','textarea')]
  };
  for(const tf of ['1W','1D','4H','1H'])FIELDS.logic.push(f('bias'+tf,tf+' 方向判断','select',['看多','看空','震荡']));
  FIELDS.logic.push(f('entryMethods','细分进场方式 · 可多选','multi',ENTRY_METHODS.map(x=>[x.value,x.label])),f('reviewModels','本笔采用的流程 · 可多选','multi',MODEL_OPTIONS),f('entryConditions','当时采用的入场条件 · 可多选','multi',ENTRY_CONDITIONS));
  const TARGET = [f('price','原始 TP 价格','number'),f('percent','占初始仓位 %','number'),f('evidence','TP 证据','select',EVIDENCE),f('note','目标说明')];
  const LEG = [f('time','建仓执行时间','datetime-local'),f('entry','该腿实际 Entry','number'),f('sl','该腿原始 SL','number'),f('quantity','数量','number'),f('pointValue','USDT 乘数','number'),f('evidence','原始 SL 依据','select',EVIDENCE),f('quantityEvidence','数量依据','select',[['fills','成交档案确认'],['user','用户明确确认']]),f('contractEvidence','乘数依据','select',[['metadata','合约元数据确认'],['user','用户明确确认']]),f('note','风险预算 / 依据')];
  const EVENT = [f('kind','事件动作','select',[['warning','仅风险警告'],['exit','减仓 / 退出'],['adjust','只调整止损'],['add','加仓'],['note','观察备注']]),f('reason','减仓 / 管理原因','select',REASONS),f('signalTime','风险信号出现时间','datetime-local'),f('executionTime','实际执行时间','datetime-local'),f('signalTF','信号周期','select',TF),f('confirmation','信号确认方式','select',['盘中','收盘确认','未确认']),f('signalRole','信号作用','select',['风险警告','实际退出信号','待核实']),f('signalType','信号类型','select',['反向强势K线','结构破位','原始SL触发','原始TP触发','移动SL触发','支撑 / 阻力','其他']),f('price','执行成交价','number'),f('quantity','退出 / 加仓数量','number'),f('recordedRemaining','记录的实际剩余数量','number'),f('preplannedPercent','比例是否事前制定','select',[['yes','事前制定'],['no','主观 / 临场决定']]),f('newSL','调整后 SL','number'),f('intentionalRemainder','是否有意保留剩余仓位','select',[['yes','是，有意保留'],['no','否，操作残余'],['na','已无剩余仓位']]),f('note','管理原因 / 依据','textarea')];
  const STRENGTH = [f('forwardTime','同向参考K线开盘时间','datetime-local'),f('reverseTime','反向信号K线开盘时间','datetime-local'),f('candleTF','K线周期','select',TF),f('measure','幅度计算口径','select',[['range','High-Low（含影线区间）'],['body','Open-Close（实体）'],['wave','推动波段（端点）']]),f('denominator','百分比归一化分母','select',[['open','各自开盘价'],['low','各自最低价'],['reference','同一参考价格']]),f('referencePrice','归一化参考价格','number'),...['forward','reverse'].flatMap(p=>['Open','High','Low','Close'].map(k=>f(p+k,(p==='forward'?'同向':'反向')+' '+k,'number'))),f('forwardWaveStart','同向波段起点','number'),f('forwardWaveEnd','同向波段终点','number'),f('reverseWaveStart','反向波段起点','number'),f('reverseWaveEnd','反向波段终点','number'),f('forwardPercent','同向幅度估算 %','number'),f('reversePercent','反向幅度估算 %','number'),f('estimateDenominator','估算百分比分母说明'),f('structureBreak','是否同时突破结构','select',['是','否','未核实']),f('candleSource','OHLC 来源'),f('strengthNote','研究说明 / 原始观察','textarea')];
  const REVERSE_SIGNAL = [
    f('sweptLiquidityLevel','被清扫流动性级别','select',['内部流动性 (IRL)','短期高低点','日内高低点','外部 / 高周期流动性 (ERL)','未清扫','不适用']),
    f('sweepQuality','Sweep 质量','select',['高质量（快速收回）','中等','低质量（实体收破）','未出现','不适用']),
    f('reverseDisplacement','反向 Displacement 强度','select',['强','中','弱','未出现','不适用']),
    f('reverseMomentumStage','反向力度出现阶段','select',['刚入场 / 浮亏区','0–1R 区间','1–2R 区间','2R 以上','近期 DOL 兑现后','最终目标附近']),
    f('pushEfficiency','波段推动效率','select',['高（流畅单边）','中（正常推进）','低（滞涨反复）','不适用']),
    f('candleOverlap','K 线重叠程度','select',['低重叠（强势）','中度重叠','高重叠（震荡衰竭）','不适用']),
    f('reverseFollowThrough','反向 Follow Through','select',['强跟随','弱跟随','无跟随','不适用']),
    f('reverseFvg','是否出现反向 FVG','select',['是','否','不适用']),
    f('brokenStructureLevel','被突破的结构级别','select',['内部微型结构','执行周期短期结构','关键受保护结构','高周期结构','未突破','不适用']),
    f('originalDolChanged','原始 DOL 是否改变','select',['未改变','已改变 / 失效','已兑现','待观察']),
    f('signalStage','信号阶段','select',['反转警告','结构恶化','原逻辑失效']),
    f('userJudgment','当时判断','text'),
    f('actualAction','实际动作','select',['继续持有（无操作）','减仓 / 分批止盈','止损移至保本 (BE)','移动止损保护','全部手动退出','其他']),
    f('actionR','动作时 R','number'),
    f('actionPercent','动作数量比例 %','number'),
    f('managementBasis','管理性质','select',['事前计划','酌情管理'])
  ];
  const labelMap = Object.fromEntries(Object.values(FIELDS).flat().concat(TARGET,LEG,EVENT,STRENGTH,REVERSE_SIGNAL).map(x=>[x.name,x.label]));
  labelMap.entryRuleNotes='本笔规则与先后顺序';
  labelMap.reviewModels='入场流程与参考标签';
  const ENTRY_LABELS = {
    entryModel:Object.fromEntries(ENTRY_METHODS.map(x=>[x.value,x.label])),
    reviewModel:Object.fromEntries(MODEL_OPTIONS),
    entrySetupModel:{'HTF POI Touch':'HTF POI Touch（到位触价）','Reaction + Pullback':'Reaction + Pullback（反应后回调）','Structure Confirmation':'Structure Confirmation（结构确认）','Single TF Confirmation':'单周期确认','Other':'其他自定义模型'},
    poi:{OB:'订单块 OB',FVG:'公允价值缺口 FVG',IMB:'失衡区 IMB',Breaker:'破坏块 Breaker',Discount:'折价区 Discount',Premium:'溢价区 Premium'},
    entryLocation:{OTE:'深度回撤区 OTE',OB:'订单块 OB',FVG:'公允价值缺口 FVG',IMB:'失衡区 IMB',Breaker:'破坏块 Breaker'},
    trigger:{'POI Touch':'到达关注区','FVG Retest':'回踩公允价值缺口 FVG','OB Retest':'回踩订单块 OB','Breaker Retest':'回测破坏块 Breaker','First Retracement':'首次回撤',MSB:'结构突破 MSB',MSS:'结构转移 MSS',BOS:'结构突破 BOS',Rejection:'拒绝 / 反弹反应','Signal Candle Close':'信号 K 收盘','Limit Fill':'限价触价','N/A':'不适用'},
    required:{None:'无需以下确认',Sweep:'扫流动性',Displacement:'明显方向位移','Key Structure':'关键结构确认','Entry Trigger':'明确入场触发','Signal Candle':'好信号 K 线','Follow Through':'后续跟随'},
    structure:{None:'未出现以上结构变化',MSB:'结构突破 MSB',MSS:'结构转移 MSS',BOS:'结构突破 BOS',CHOCH:'特征变化 CHOCH','N/A':'不适用'},
    htfSweep:{Yes:'已出现',Partial:'局部 / 不充分',No:'未出现','N/A':'不适用'},
    signalCandleQuality:{Strong:'强信号 K',Moderate:'中等',Weak:'弱信号 K',None:'未出现','N/A':'不适用'},
    followThrough:{Strong:'强跟随',Weak:'弱跟随',None:'无跟随','N/A':'不适用'},
    invalidation:{'Sweep Low':'被扫低点失守','Sweep High':'被扫高点被突破','Protected Low':'受保护低点失守','Protected High':'受保护高点被突破','OB Invalidated':'订单块失效','Structure Invalidated':'结构失效','HTF Bias Invalidated':'高周期方向判断失效'},
    quality:{'Good Win':'好交易 · 盈利','Good Loss':'好交易 · 亏损','Bad Win':'坏交易 · 盈利','Bad Loss':'坏交易 · 亏损','Good BE':'好交易 · 保本','Bad BE':'坏交易 · 保本','N/A':'不适用'}
  };
  function entrySelections(record,key) {
    const values=record.values||{},legacy={entryMethods:'entryModel',reviewModels:'reviewModel'}[key];
    const value=Object.hasOwn(values,key)?values[key]:legacy?values[legacy]:undefined;
    return Array.isArray(value)?[...value]:typeof value==='string'&&value?[value]:[];
  }
  function entryChoiceText(name,value) {
    if(Array.isArray(value))return value.map(v=>entryChoiceText(name,v)).join(' + ');
    const key={entryMethods:'entryModel',reviewModels:'reviewModel'}[name]||name;
    if(key==='entryConditions')return ENTRY_CONDITIONS.find(([k])=>k===value)?.[1]||str(value);
    return ENTRY_LABELS[key]?.[value]||str(value);
  }
  const clone = x => JSON.parse(JSON.stringify(x));
  const n = x => (typeof x==='number'||typeof x==='string'&&x.trim()!=='') && Number.isFinite(Number(x)) ? Number(x) : null;
  const positive = x => n(x)!==null && n(x)>0;
  const reliable = x => ['order','before','user'].includes(x);
  const noFill = v => ['pending','cancelled','expired'].includes(v.status);
  const str = x => x===null||x===undefined||x==='' ? '未记录' : Array.isArray(x) ? x.map(str).join(' + ')||'未记录' : typeof x==='object'?JSON.stringify(x):String(x);
  const fmt = x => n(x)===null?'未记录':Number(x).toLocaleString('en-US',{maximumFractionDigits:5});
  const priceText = x => n(x)===null?str(x):Number(x).toLocaleString('en-US',{maximumSignificantDigits:10});
  // Compact UI formatting only; source values and the legacy formatters stay unchanged.
  const displayNumber = x => n(x)===null?'未记录':(Math.abs(n(x))<.005?0:n(x)).toLocaleString('en-US',{maximumFractionDigits:2});
  const rText = x => n(x)===null?'未记录':displayNumber(x)+'R';
  // Input is already percentage points (e.g. 88.8889), not a fraction.
  const percentText = x => n(x)===null?'未记录':displayNumber(x)+'%';
  const priceDisplayText = x => n(x)===null?str(x):n(x).toLocaleString('en-US',Math.abs(n(x))>=1?{maximumFractionDigits:2}:{maximumSignificantDigits:6});
  // Display only: keep ISO values in V2 JSON and datetime-local controls.
  const displayTime = value => {
    if(value===null||value===undefined||value==='')return '未知';
    const text=typeof value==='number'?bjTime(value):String(value);
    if(!/^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}/.test(text))return text;
    const local=/[zZ]|[+-]\d\d:?\d\d$/.test(text)?localTime(text):text;
    return (local||text).replace(/(\d{4}-\d{2}-\d{2})T(?=\d{2}:)/,'$1 ');
  };
  const id = () => 'TR-'+(root.crypto?.randomUUID?.() || Date.now().toString(36)+'-'+Math.random().toString(36).slice(2));
  const bjTime = x => {const t=typeof x==='number'?x:Date.parse(x);return Number.isFinite(t)?new Date(t+8*3600000).toISOString().slice(0,19):'';};
  const epoch = x => typeof x==='number'?x:typeof x==='string'&&x?Date.parse(/[zZ]|[+-]\d\d:\d\d$/.test(x)?x:x+'+08:00'):NaN;
  const present = x => x!==undefined&&x!==null&&x!=='';
  const first = (...xs) => xs.find(present);
  function localTime(value,{utc=false}={}) {
    if(!present(value)||typeof value==='boolean')return '';
    if(typeof value==='number'||typeof value==='string'&&/^\d{12,14}$/.test(value)){
      const ms=n(value);return ms!==null&&ms>=1e11&&ms<=8e15?new Date(ms+8*3600000).toISOString().slice(0,19):'';
    }
    if(typeof value!=='string')return '';
    const valueText=value.trim().replace(' ','T');
    const match=valueText.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?([zZ]|[+-]\d{2}:?\d{2})?$/);
    if(!match)return '';
    const [year,month,day,hour,minute,second]=match.slice(1,7).map(x=>Number(x||0));
    const date=new Date(Date.UTC(year,month-1,day,hour,minute,second));
    if(date.getUTCFullYear()!==year||date.getUTCMonth()!==month-1||date.getUTCDate()!==day||hour>23||minute>59||second>59)return '';
    if(!match[7]&&!utc)return valueText.replace(/\.\d+$/,'');
    const ms=Date.parse(valueText+(match[7]?'':'Z'));
    return Number.isFinite(ms)?new Date(ms+8*3600000).toISOString().slice(0,19):'';
  }
  function normalizeInstrument(value) {
    if(typeof value!=='string')return '';
    const s=value.trim();
    if(/-SWAP$/.test(s))return s.replace(/-SWAP$/,'').replace(/-/g,'/');
    if(/^[A-Z0-9]+USDT$/.test(s))return s.slice(0,-4)+'/USDT';
    return s;
  }
  function adaptImportedRecord(input) {
    const d=clone(input), hasValues=d.values&&typeof d.values==='object'&&!Array.isArray(d.values);
    const v=hasValues?{...d.values}:(!d.version||d.version===1||d.schema==='trade-review'?{...d}:{});
    const owns=key=>Object.prototype.hasOwnProperty.call(v,key);
    const raw=hasValues?{...d,...v}:d;
    const mapped={};
    const fill=(key,value)=>{if(!(hasValues&&owns(key))&&!present(v[key])&&present(value)){v[key]=String(value);mapped[key]=value;}};
    fill('instrument',first(raw.instrument,raw.instId));
    const sourceSymbol=first(raw.symbolLabel,raw.pair,raw.instrument,raw.instId);
    if(!present(v.symbol)&&sourceSymbol)fill('symbol',normalizeInstrument(sourceSymbol));
    else if(v.symbol&&v.symbol!=='other')v.symbol=normalizeInstrument(v.symbol);
    fill('exchange',raw.exchange);
    const side=String((hasValues&&owns('direction')?v.direction:first(raw.direction,raw.side))||'').toLowerCase();
    if(['long','short'].includes(side)&&!['Long','Short'].includes(v.direction))v.direction=side==='long'?'Long':'Short';
    const timeCandidates={entryTime:[raw.entry_ms,raw.entry_timestamp_ms,raw.entry_utc,raw.entryTime,raw.actual?.start_ms],exitTime:[raw.final_exit_ms,raw.exit_timestamp_ms,raw.exit_ms,raw.final_exit_utc,raw.exit_utc,raw.exitTime]};
    for(const [key,candidates]of Object.entries(timeCandidates)){
      const normalized=hasValues&&owns(key)?localTime(v[key]):candidates.map(value=>localTime(value,{utc:value===raw.entry_utc||value===raw.final_exit_utc||value===raw.exit_utc})).find(Boolean);
      if(normalized){if(v[key]!==normalized)mapped[key]={original:first(v[key],...candidates),normalized};v[key]=normalized;}
      else if(present(v[key])){mapped[key]={original:v[key],unparsed:true};v[key]='';}
    }
    if(!hasValues&&(!d.schema||d.schema==='trade-review')){
      const rawPrice=typeof raw.entry==='number'||typeof raw.entry==='string'&&/^\d+(\.\d+)?$/.test(raw.entry)?raw.entry:undefined;
      if(present(v.entry)&&n(v.entry)===null)delete v.entry;
      if(present(v.exit)&&n(v.exit)===null)delete v.exit;
      fill('entry',first(raw.entry_price,raw.entry_px,raw.entry_reference,rawPrice));
      fill('exit',first(raw.exit_price,raw.exit_px));
      fill('initialSL',raw.initial_sl);fill('initialTP',raw.initial_tp);
      fill('quantity',first(raw.quantity,raw.size));fill('fees',first(raw.fees,raw.fee));fill('funding',raw.funding);fill('grossPnl',first(raw.gross_realized_pnl,raw.pnl));
      if(!present(v.status)){
        if(raw.closed===true||raw.open===false)v.status='closed';
        else if(raw.closed===false||raw.open===true)v.status='open';
        else if(raw.actual?.position_open===true)v.status='open';
        else if(raw.actual?.position_open===false)v.status='closed';
      }
      if(raw.open===true){v.exitTime='';v.exit='';}
      if(Array.isArray(raw.entries)&&raw.entries.length){
        const order=raw.entries[0].ordId;
        const firstOrder=order?raw.entries.filter(f=>f.ordId===order):[];
        if(firstOrder.length&&firstOrder.every(f=>positive(first(f.allocated_size,f.fillSz))))fill('quantity',firstOrder.reduce((sum,f)=>sum+n(first(f.allocated_size,f.fillSz)),0));
      }
    }
    const provenance={...(d.provenance||{})};
    if(Object.keys(mapped).length)provenance.importMapping={...(provenance.importMapping||{}),...mapped};
    const tradeId=first(d.tradeId,v.tradeId,d.trade_id,raw.trade_id);
    return {...d,...(tradeId?{tradeId}:{}),values:v,provenance};
  }
  function metric(value=null,lower=null,upper=null,source='') {
    const v=n(value),lo=n(lower),hi=n(upper);
    if(v!==null)return {state:'exact',value:v,lower:v,upper:v,source};
    if(lo!==null&&hi!==null&&lo<=hi)return {state:lo===hi?'exact':'interval',value:lo===hi?lo:null,lower:lo,upper:hi,source};
    return {state:'unknown',value:null,lower:null,upper:null,source};
  }
  function metricText(m) {
    if(!m||m.state==='unknown')return '未知';
    if(m.state==='exact'&&n(m.value)!==null)return fmt(m.value)+'R';
    return n(m.lower)!==null&&n(m.upper)!==null ? n(m.lower)===n(m.upper)?fmt(m.lower)+'R':fmt(m.lower)+'–'+fmt(m.upper)+'R（区间）':'未知';
  }
  function metricDisplayText(m,unit='R') {
    if(!m||m.state==='unknown')return '未知';
    if(m.state==='exact'&&n(m.value)!==null)return displayNumber(m.value)+unit;
    const lo=n(m.lower),hi=n(m.upper);
    if(lo===null||hi===null)return '未知';
    if(lo===hi)return displayNumber(lo)+unit;
    const low=displayNumber(lo),high=displayNumber(hi);
    return (low===high?low:low+'–'+high)+unit+'（区间）';
  }
  function normalize(input) {
    if(!input||typeof input!=='object'||Array.isArray(input))throw Error('记录必须是 JSON 对象。');
    if(input.fillPx!==undefined&&input.fillTime!==undefined&&!input.entry_ms&&!input.entryTime)throw Error('单条成交不能直接当作完整交易，请先汇总成交明细。');
    if(Array.isArray(input.records)||Array.isArray(input.trades))throw Error('JSON 含多笔交易，请从导入列表选择一笔。');
    if(input.version!==undefined&&![1,2].includes(input.version))throw Error('此版本暂不支持，请保留原 JSON；当前草稿未改变。');
    if(input.schema&&input.schema!=='trade-review')throw Error('不是交易复盘记录。');
    const d=adaptImportedRecord(input),v=d.values;
    for(const key of ['targets','riskLegs','events'])if(d[key]!==undefined&&!Array.isArray(d[key]))throw Error(key+' 必须为数组，原数据未改变。');
    const tradeId=d.tradeId||v.tradeId||id();
    if(typeof tradeId!=='string'||tradeId.length>160)throw Error('Trade ID 格式不正确。');
    const out={...d,schema:'trade-review',version:2,tradeId,values:{...v,tradeId},targets:Array.isArray(d.targets)?d.targets:[],riskLegs:Array.isArray(d.riskLegs)?d.riskLegs:[],events:Array.isArray(d.events)?d.events:[],research:d.research||{},provenance:d.provenance||{},extensions:d.extensions||{}};
    if(input.version!==2)out.legacy={...(d.legacy||{}),v1:clone(input)};
    for(const k of ['targets','riskLegs','events'])if(out[k].some(x=>!x||typeof x!=='object'||Array.isArray(x))||out[k].length>1000)throw Error('事件 / 目标结构无效或过大。');
    for(const k of ['targets','riskLegs','events']){const ids=out[k].map(x=>x.id).filter(Boolean);if(new Set(ids).size!==ids.length)throw Error('事件 / 目标 ID 重复，请核对原 JSON。');}
    for(const key of ['research','provenance','extensions'])if(!out[key]||typeof out[key]!=='object'||Array.isArray(out[key]))throw Error(key+' 结构无效。');
    for(const key of ['fills','fundingBills','userEditedKeys'])if(out.provenance[key]!==undefined&&!Array.isArray(out.provenance[key]))throw Error('provenance.'+key+' 必须为数组。');
    for(const key of ['fills','fundingBills'])if(out.provenance[key]?.some(row=>!row||typeof row!=='object'||Array.isArray(row)))throw Error(key+' 明细无效。');
    if(out.provenance.fills){const ids=out.provenance.fills.map(f=>String(f.billId||''));if(ids.some(id=>!id)||new Set(ids).size!==ids.length)throw Error('成交 billId 缺失或重复。');}
    for(const row of [...out.events,...out.riskLegs,...out.targets])for(const key of ['fillBillIds','userEditedKeys'])if(row[key]!==undefined&&(!Array.isArray(row[key])||row[key].some(v=>typeof v!=='string')))throw Error(key+' 格式无效。');
    if(out.provenance.userEditedKeys?.some(v=>typeof v!=='string'))throw Error('主观字段编辑标记无效。');
    if(out.research.management!==undefined&&!Array.isArray(out.research.management))throw Error('管理研究结构无效。');
    if(out.research.account?.timeline!==undefined&&!Array.isArray(out.research.account.timeline))throw Error('账户时间轴结构无效。');
    if(out.extensions.candles!==undefined&&!Array.isArray(out.extensions.candles?.candles))throw Error('历史K线列表无效。');
    for(const key of [...Object.values(FIELDS).flat().filter(f=>f.type==='multi').map(f=>f.name),'htfTF','ltfTF','poi','required','structure','management'])if(out.values[key]!==null&&out.values[key]!==undefined){
      if(typeof out.values[key]==='string')out.values[key]=out.values[key]?[out.values[key]]:[];
      else if(!Array.isArray(out.values[key])||out.values[key].some(x=>typeof x!=='string'))throw Error(key+' 应为选项数组。');
    }
    const timeFields=['poiFormedTime','poiRetestTime','strategyExitTime'];
    for(const k of timeFields)if(present(out.values[k])){const original=out.values[k],formatted=localTime(original);if(formatted!==original){out.provenance.importTimes=out.provenance.importTimes||[];out.provenance.importTimes.push({collection:'values',field:k,original});}out.values[k]=formatted;}
    for(const [collection,keys]of [['events',['signalTime','executionTime','forwardTime','reverseTime']],['riskLegs',['time']]])for(const row of out[collection])for(const key of keys)if(present(row[key])){
      const formatted=localTime(row[key]);if(formatted!==row[key]){out.provenance.importTimes=out.provenance.importTimes||[];out.provenance.importTimes.push({collection,id:row.id,field:key,original:row[key]});row[key]=formatted;}
    }
    return out;
  }
  function importRecords(data) {
    if(data?.version!==undefined&&![1,2].includes(data.version))throw Error('JSON 版本暂不支持，原草稿未改变。');
    let rows;
    if(Array.isArray(data))rows=data;
    else if(data?.schema==='trade-review-archive')rows=[...(data.records||[]).map(x=>x.record||x),...(data.current?[data.current]:[])];
    else if(Array.isArray(data?.records))rows=data.records;
    else if(Array.isArray(data?.trades))rows=data.trades;
    else rows=[data];
    if(!rows.length)throw Error('JSON 中没有可导入的交易。');
    return rows.map(raw=>{
      if(raw?.fillPx!==undefined&&raw?.fillTime!==undefined&&!raw.entry_ms&&!raw.entryTime)throw Error('这是单条成交明细，需先汇总为交易；不能据买卖方向猜开仓。');
      const v=raw?.values||raw;
      if(!v||typeof v!=='object'||!(raw.schema==='trade-review'&&raw.values)&&!['symbol','symbolLabel','pair','instrument','instId','entryTime','entry_ms','entry_timestamp_ms','entry_utc'].some(k=>present(v[k])))throw Error('未识别到交易品种或开仓记录，请使用交易记录 JSON。');
      return normalize(raw);
    });
  }
  function sortRecords(records) {
    return records.map((record,index)=>({record,index,time:epoch(normalize(record).values.entryTime)})).sort((a,b)=>{
      const at=Number.isFinite(a.time)?a.time:-Infinity,bt=Number.isFinite(b.time)?b.time:-Infinity;
      return at===bt?a.index-b.index:bt-at;
    }).map(x=>x.record);
  }
  function rr(entry,sl,tp,direction) {
    if(![entry,sl,tp].every(positive)||!['Long','Short'].includes(direction))return null;
    const sign=direction==='Long'?1:-1, risk=sign*(n(entry)-n(sl));
    return risk>0&&sign*(n(tp)-n(entry))>0?sign*(n(tp)-n(entry))/risk:null;
  }
  function risk(record) {
    const v=record.values, sign=v.direction==='Long'?1:v.direction==='Short'?-1:0;
    const validSL=sign&&positive(v.entry)&&positive(v.initialSL)&&sign*(n(v.entry)-n(v.initialSL))>0;
    const distance=validSL?Math.abs(n(v.entry)-n(v.initialSL)):null;
    const exact=reliable(v.slEvidence), single=v.entryComposition==='single';
    const targets=record.targets.length?record.targets:[{price:v.initialTP,evidence:v.tpEvidence}];
    const targetRR=targets.map(t=>({price:n(t.price),percent:n(t.percent),planned:exact&&reliable(t.evidence||v.tpEvidence)?rr(v.plannedEntry,v.initialSL,t.price,v.direction):null,actual:!noFill(v)&&exact&&reliable(t.evidence||v.tpEvidence)&&single?rr(v.entry,v.initialSL,t.price,v.direction):null,evidence:t.evidence||v.tpEvidence||''}));
    const fundingRisk=!noFill(v)&&distance!==null&&exact&&single&&positive(v.quantity)&&positive(v.pointValue)&&['fills','order','user'].includes(v.quantityEvidence)&&['metadata','user'].includes(v.contractEvidence)&&v.contractType==='linear';
    const legs=record.riskLegs.map(l=>positive(l.entry)&&positive(l.sl)&&positive(l.quantity)&&positive(l.pointValue)&&sign*(n(l.entry)-n(l.sl))>0&&reliable(l.evidence)&&['fills','order','user'].includes(l.quantityEvidence)&&['metadata','user'].includes(l.contractEvidence)&&(l.contractType||v.contractType)==='linear'?Math.abs(n(l.entry)-n(l.sl))*n(l.quantity)*n(l.pointValue):null);
    const firstLegFundingRisk=!noFill(v)&&distance!==null&&exact&&positive(v.quantity)&&positive(v.pointValue)&&['fills','order','user'].includes(v.quantityEvidence)&&['metadata','user'].includes(v.contractEvidence)&&v.contractType==='linear';
    const firstLegRisk=fundingRisk?distance*n(v.quantity)*n(v.pointValue):legs[0]>0?legs[0]:firstLegFundingRisk?distance*n(v.quantity)*n(v.pointValue):null;
    return {distance,percent:distance!==null?distance/n(v.entry)*100:null,atrMultiple:distance!==null&&positive(v.atr)?distance/n(v.atr):null,initialRisk:fundingRisk?distance*n(v.quantity)*n(v.pointValue):null,firstLegRisk,targets:targetRR,legs};
  }
  function eventStats(record) {
    let remaining=!noFill(record.values)&&positive(record.values.quantity)?n(record.values.quantity):null;
    const initial=remaining;let last=Number.isFinite(epoch(record.values.entryTime))?epoch(record.values.entryTime):-Infinity;
    return record.events.map((e,index)=>{
      const before=remaining,qty=n(e.quantity), executed=['exit','add'].includes(e.kind), t=epoch(e.executionTime);
      const orderKnown=!executed||(Number.isFinite(t)&&t>=last);if(executed&&Number.isFinite(t))last=t;
      const valid=executed&&qty!==null&&qty>0&&orderKnown&&remaining!==null&&(e.kind==='add'||qty<=remaining+1e-9);
      if(valid){remaining=e.kind==='add'?remaining+qty:Math.max(0,remaining-qty);if(e.kind==='exit'&&Math.abs(remaining)<1e-9)remaining=0;}else if(executed)remaining=null;
      return {index,before,remaining,initialPercent:valid&&initial>0?qty/initial*100:null,remainingPercent:valid&&before>0?qty/before*100:null,valid,orderKnown};
    });
  }
  function ohlc(e,prefix) {
    const [open,high,low,close]=['Open','High','Low','Close'].map(k=>n(e[prefix+k]));
    return [open,high,low,close].every(x=>x!==null&&x>0)&&high>=Math.max(open,close,low)&&low<=Math.min(open,close,high)?{open,high,low,close}:null;
  }
  function strength(e) {
    if(['forward','reverse'].some(p=>e.candleBindings?.[p]&&epoch(e.candleBindings[p].time)!==epoch(e[p+'Time'])))return {forwardAmplitude:null,reverseAmplitude:null,forwardPercent:null,reversePercent:null,ratio:null,state:'unknown',denominatorKnown:false,forward:{bodyPercent:null,closePosition:null},reverse:{bodyPercent:null,closePosition:null}};
    const a=ohlc(e,'forward'),b=ohlc(e,'reverse');
    const amplitude=(c,p)=>e.measure==='wave'&&positive(e[p+'WaveStart'])&&positive(e[p+'WaveEnd'])?Math.abs(n(e[p+'WaveEnd'])-n(e[p+'WaveStart'])):c?(e.measure==='range'?c.high-c.low:e.measure==='body'?Math.abs(c.close-c.open):null):null;
    const percent=(c,p,amp)=>{const den=e.denominator==='reference'?n(e.referencePrice):c?(e.denominator==='open'?c.open:e.denominator==='low'?c.low:null):e.measure==='wave'&&e.denominator==='open'?n(e[p+'WaveStart']):null;return amp!==null&&den>0?amp/den*100:null;};
    const aa=amplitude(a,'forward'),bb=amplitude(b,'reverse'),ap=percent(a,'forward',aa),bp=percent(b,'reverse',bb);
    const manual=ap===null&&bp===null&&positive(e.forwardPercent)&&n(e.reversePercent)!==null&&n(e.reversePercent)>=0;
    const fp=manual?n(e.forwardPercent):ap,rp=manual?n(e.reversePercent):bp;
    const candle=c=>!c||c.high===c.low?{bodyPercent:null,closePosition:null}:{bodyPercent:Math.abs(c.close-c.open)/(c.high-c.low)*100,closePosition:(c.close-c.low)/(c.high-c.low)*100};
    return {forwardAmplitude:aa,reverseAmplitude:bb,forwardPercent:fp,reversePercent:rp,ratio:fp>0&&rp!==null?rp/fp:null,state:manual?'interval-estimate':ap!==null&&bp!==null?'calculated':'unknown',denominatorKnown:manual?!!e.estimateDenominator:!!e.denominator,forward:candle(a),reverse:candle(b)};
  }
  function fundingVerified(record) {
    const p=record.provenance.funding,bills=record.provenance.fundingBills,amount=n(record.values.funding);
    if(!p||p.allCostsKnown!==true||p.status!=='verified'||!p.queryCoverage?.complete||amount===null||n(p.amount)===null||Math.abs(amount-n(p.amount))>1e-10||!Array.isArray(bills)||!Array.isArray(p.billIds))return false;
    if(p.queryCoverage.startMs>p.windowStartMs||p.queryCoverage.endMs<p.windowEndMs)return false;
    const ids=bills.map(b=>String(b.billId));
    if(new Set(ids).size!==ids.length||ids.length!==p.billIds.length||p.billIds.some(id=>!ids.includes(String(id)))||bills.some(b=>String(b.type)!=='8'||b.instId!==record.values.instrument||b.ccy!=='USDT'||n(b.pnl)===null))return false;
    return Math.abs(bills.reduce((sum,b)=>sum+n(b.pnl),0)-amount)<1e-9;
  }
  function cost(record) {
    const v=record.values, rk=risk(record), r=rk.initialRisk??rk.firstLegRisk;
    const gross=n(v.grossPnl),fees=n(v.fees),funding=n(v.funding);
    const beforeFunding=!noFill(v)&&r>0&&gross!==null&&fees!==null?(gross+fees)/r:null;
    const verifiedFunding=fundingVerified(record);
    const net=beforeFunding!==null&&funding!==null&&verifiedFunding?beforeFunding+funding/r:null;
    const basis=v.rBasis==='Net Including Funding'&&(funding===null||fees===null||!verifiedFunding)?'成本未核实':v.rBasis||'未确认';
    return {beforeFunding,net,basis,allCostsKnown:fees!==null&&funding!==null&&verifiedFunding,riskBasis:rk.initialRisk!==null?'single':rk.firstLegRisk!==null?'first_leg':null};
  }
  function classifyNetPnlOutcome(netValue) {
    const val=n(netValue);
    if(val===null)return 'unknown';
    if(Math.abs(val)<=1e-8)return 'BE';
    return val>0?'Win':'Loss';
  }
  function effectiveEvaluation(record) {
    const r=record||{},v=r.values||{},fr=r.extensions?.finalReview;
    if(fr&&typeof fr==='object'&&fr.status==='confirmed'){
      return {tier:'final',source:fr.source||'final',status:'confirmed',quality:fr.quality||'',adherence:fr.adherence||'',didWell:fr.didWell||'',mistake:fr.mistake||'',psychology:Array.isArray(fr.psychology)?[...fr.psychology]:[],managementIssues:Array.isArray(fr.managementIssues)?[...fr.managementIssues]:[],cause:fr.cause||'',nextAction:fr.nextAction||'',qualityBasis:fr.qualityBasis||'',confirmedAt:fr.confirmedAt||''};
    }
    const hasLegacySelf=Boolean(v.quality||v.adherence||v.didWell||v.mistake||v.nextAction||(Array.isArray(v.psychology)&&v.psychology.length));
    if(hasLegacySelf){
      return {tier:'legacy_self',source:'self_legacy',status:fr?.status==='pending_verification'?'pending_verification':'unconfirmed',quality:v.quality||'',adherence:v.adherence||'',didWell:v.didWell||'',mistake:v.mistake||'',psychology:Array.isArray(v.psychology)?[...v.psychology]:[],managementIssues:Array.isArray(v.managementIssues)?[...v.managementIssues]:[],cause:v.cause||'',nextAction:v.nextAction||'',qualityBasis:v.qualityBasis||'',confirmedAt:''};
    }
    return {tier:'none',source:'',status:fr?.status==='pending_verification'?'pending_verification':'unconfirmed',quality:'',adherence:'',didWell:'',mistake:'',psychology:[],managementIssues:[],cause:'',nextAction:'',qualityBasis:'',confirmedAt:''};
  }
  function reviewStage(record) {
    const r=record||{},v=r.values||{},fr=r.extensions?.finalReview,ai=r.extensions?.aiReview;
    if(noFill(v)||fr?.quality==='N/A'||v.quality==='N/A')return 'non_applicable';
    if(v.status==='open'||v.status==='partial')return 'open';
    if(fr&&fr.status==='confirmed'&&VALID_QUALITIES.includes(fr.quality))return 'final_confirmed';
    if(fr?.status==='pending_verification'||v.qualityPending||v.questions||(!noFill(v)&&(!v.initialSL||(!v.initialTP&&!(r.targets||[]).length))))return 'pending_verification';
    if(ai&&typeof ai==='object'&&Object.keys(ai).length)return 'ai_reviewed';
    if(v.reviewState==='reviewed'||v.quality||v.adherence||v.didWell||v.mistake||v.nextAction||v.thesis||v.originalPlan||v.logicNotes)return 'draft_saved';
    return 'unreviewed';
  }
  function isFinalizedReview(record) { return reviewStage(record)==='final_confirmed'; }
  function validateArchiveState(record) {
    const g=record?.extensions?.gdocArchive;
    if(!g||typeof g!=='object')return {ok:true,reason:''};
    const expected=n(g.expectedImages)??(Array.isArray(record?.extensions?.screenshots)?record.extensions.screenshots.length:0);
    const embedded=n(g.embeddedImages)??0;
    if(g.status==='complete'){
      if(g.verified!==true)return {ok:false,reason:'Google Docs 归档尚未完成写入后核验，不能标记为完整归档。'};
      if(expected>embedded)return {ok:false,reason:'应归档原图数量（'+expected+'）大于实际内嵌图片数量（'+embedded+'），不能标记为完整归档。'};
      if(!g.docUrl)return {ok:false,reason:'完整归档必须记录对应 Google Docs URL。'};
    }
    return {ok:true,reason:''};
  }
  function validate(record) {
    const v=record.values,out=[], r=risk(record),stats=eventStats(record);
    const warn=s=>out.push(s);
    if(v.tradeId!==record.tradeId)warn('Trade ID 不一致，不能合并此记录。');
    for(const [name,value]of Object.entries(v))if(typeof value==='string'&&/^(entry|initialSL|initialTP|exit|plannedEntry|quantity|pointValue|atr|poiLow|poiHigh|movedSL|stopFillPrice|stopTriggerPrice)$/.test(name)&&value!==''&&!positive(value))warn((labelMap[name]||name)+' 应大于 0。');
    if(positive(v.entry)&&positive(v.initialSL)&&r.distance===null)warn('初始 SL 方向不正确，请核对。');
    if(positive(v.entry)&&positive(v.initialTP)&&['Long','Short'].includes(v.direction)&&(v.direction==='Long'?n(v.initialTP)<=n(v.entry):n(v.initialTP)>=n(v.entry)))warn('原始 TP 位于不符合交易方向的一侧。');
    const targetRR=r.targets[0]?.actual??r.targets[0]?.planned;
    if(positive(v.minRR)&&targetRR!==null&&targetRR!==undefined&&targetRR<n(v.minRR))warn('该笔事前设定最低 RR 为 '+v.minRR+'R，当前目标 RR 为 '+displayNumber(targetRR)+'R，请核对（2026-12-12 起无统一最低 RR 门槛，仅核查本笔事前要求）。');
    if(entrySelections(record,'reviewModels').includes('HTF POI')&&(!(v.biasTF||[]).length||!(v.executionTF||[]).length))warn('已选大小周期联动，但未完整选择大/小周期，请补充（不会自动按单周期处理）。');
    const req=(v.required||[]).filter(x=>x&&x!=='None');
    if(req.includes('Sweep')&&v.sweep==='No')warn('事前要求 Sweep，但实际记录为未出现（No），请核对。');
    if(req.includes('Displacement')&&v.displacement==='No')warn('事前要求 Displacement，但实际记录为未出现（No），请核对。');
    if(req.includes('Key Structure')&&((Array.isArray(v.structure)&&v.structure.includes('None'))||v.breakLevel==='未突破'))warn('事前要求关键结构确认，但实际记录为未出现/未突破，请核对。');
    if(req.includes('Signal Candle')&&v.signalCandleQuality==='None')warn('事前要求好信号 K 线，但实际记录为未出现，请核对。');
    if(req.includes('Follow Through')&&v.followThrough==='None')warn('事前要求后续跟随，但实际记录为无跟随，请核对。');
    if((positive(v.stopFillPrice)&&positive(v.initialSL)&&Math.abs(n(v.stopFillPrice)-n(v.initialSL))>1e-8||positive(v.stopTriggerPrice)&&positive(v.initialSL)&&Math.abs(n(v.stopTriggerPrice)-n(v.initialSL))>1e-8)&&!positive(v.movedSL))warn('止损触发价或实际止损成交价与原始 SL 不一致，请核对是否为滑点或调整过止损（不会自动推断改过止损，也不重算初始 1R）。');
    if(v.slEvidence==='estimate')warn('初始 SL 为图示估算，不作精确风险或 RR 计算。');
    if(v.slEvidence==='user')warn('SL 来源为用户事后明确确认，保留来源；不等同原始委托。');
    if(v.entryComposition==='multiple')warn('多次建仓逐腿记风险；不以最终均价和总仓位反推初始 1R。');
    if(noFill(v)&&(positive(v.entry)||positive(v.quantity)||n(v.actualR)!==null||record.events.some(e=>['exit','add'].includes(e.kind))))warn('未成交 / 取消 / 失效状态与实际成交记录冲突，实际统计暂不使用。');
    if(v.entryTime&&v.exitTime&&epoch(v.exitTime)<epoch(v.entryTime))warn('最终清仓时间早于实际开仓时间。');
    const chosenSymbol=v.symbol==='other'?v.customSymbol:v.symbol;
    if(chosenSymbol&&v.instrument&&normalizeInstrument(v.instrument)!==normalizeInstrument(chosenSymbol))warn('展示品种与导入成交合约不同，请保留原 Trade ID 对应交易，或新建一笔。');
    if(v.poiLow&&v.poiHigh&&n(v.poiLow)>n(v.poiHigh))warn('POI 下沿高于上沿。');
    const percentages=record.targets.map(t=>n(t.percent)).filter(x=>x!==null);
    if(percentages.some(x=>x<0||x>100)||percentages.reduce((a,b)=>a+b,0)>100.000001)warn('多档 TP 占初始仓位的比例之和不能超过 100%。');
    record.events.forEach((e,i)=>{
      const prefix='事件 '+(i+1)+'：';
      if(e.signalTime&&e.executionTime&&epoch(e.signalTime)>epoch(e.executionTime))warn(prefix+'风险信号晚于实际执行，请核对。');
      if(['exit','add'].includes(e.kind)&&!stats[i].valid)warn(prefix+'执行时间 / 数量 / 仓位顺序不完整或超出剩余仓位，比例暂不计算。');
      if(e.kind==='warning'&&(e.executionTime||e.price||e.quantity))warn(prefix+'仅风险警告包含执行字段，不能当作已退出。');
      if(n(e.recordedRemaining)!==null&&stats[i].remaining!==null&&Math.abs(n(e.recordedRemaining)-stats[i].remaining)>1e-8)warn(prefix+'记录的剩余仓位与成交推算不一致，保留两者。');
      if(['exit','add'].includes(e.kind)&&e.executionTime&&v.entryTime&&epoch(e.executionTime)<epoch(v.entryTime))warn(prefix+'执行早于开仓。');
      if(e.reason==='反向力度防御'){
        if(['forward','reverse'].some(p=>e.candleBindings?.[p]&&epoch(e.candleBindings[p].time)!==epoch(e[p+'Time'])))warn(prefix+'OHLC 对应的 K 线时间已改变，请重新选择历史 K 线，暂不计算力度。');
        for(const p of ['forward','reverse'])if(['Open','High','Low','Close'].some(k=>e[p+k]!==''&&e[p+k]!==undefined&&e[p+k]!==null)&&!ohlc(e,p))warn(prefix+'OHLC 不完整或高低范围无效。');
        if(strength(e).state==='interval-estimate'&&!e.estimateDenominator)warn(prefix+'幅度为原始百分比估算，归一化分母未记录，不能当作已核实的比较。');
      }
    });
    if(v.rBasis==='Net Including Funding'&&!cost(record).allCostsKnown)warn('资金费或成交费未知，不能称为已核实全部成本的净 R。');
    const computed=v.rBasis==='Net Including Funding'?cost(record).net:v.rBasis==='After Fees Before Funding'?cost(record).beforeFunding:null;
    if(n(v.actualR)!==null&&computed!==null&&Math.abs(n(v.actualR)-computed)>0.005)warn('已记录实际 R 与成交和当前风险自动计算的 R 不一致；分别保留，请核对口径。');
    const ev=effectiveEvaluation(record);
    if(ev.quality&&ev.quality!=='N/A'&&!(ev.qualityBasis||v.qualityBasis))warn('人工评级缺少依据；不会根据盈亏或心理标签自动判定 Good / Bad。');
    const netOutcome=classifyNetPnlOutcome(cost(record).net??record.research?.account?.netR);
    const activeQuality=ev.quality;
    if(netOutcome!=='unknown'&&activeQuality&&activeQuality!=='N/A'){
      if(netOutcome==='BE'&&!BE_QUALITIES.includes(activeQuality))warn('实际净盈亏恰为零（BE），请核对是否应归类为 Good BE / Bad BE（不计入四象限分母）。');
      else if(netOutcome==='Loss'&&!['Good Loss','Bad Loss'].includes(activeQuality))warn('实际净盈亏为负（净亏损），按口径应归类为 Loss（而非 Win 或 BE），请核对。');
      else if(netOutcome==='Win'&&!['Good Win','Bad Win'].includes(activeQuality))warn('实际净盈亏为正（净盈利），按口径应归类为 Win（而非 Loss 或 BE），请核对。');
    }
    const archiveCheck=validateArchiveState(record);
    if(!archiveCheck.ok)warn(archiveCheck.reason);
    if(v.status!=='closed'&&v.quality&&v.quality!=='N/A')warn('交易尚未结束，人工评级保留为待核实。');
    if(v.status==='closed'&&stats.length&&stats.at(-1).remaining>1e-9)warn('状态为全部平仓，但事件仍有剩余仓位，请补全记录。');
    if((v.psychology||[]).includes('无明显心理干扰')&&(v.psychology||[]).length>1)warn('“无明显心理干扰”与其他心理标签冲突，请核对。');
    if(Array.isArray(record.extensions?.finalReview?.psychology)&&record.extensions.finalReview.psychology.includes('无明显心理干扰')&&record.extensions.finalReview.psychology.length>1)warn('最终评价中“无明显心理干扰”与其他心理标签冲突，请核对。');
    const researchId=record.research.tradeId;
    if(researchId&&researchId!==record.tradeId)warn('回算 Trade ID 不匹配，回算数据不可使用。');
    if(staleResearch(record))warn('当前 Entry / SL / 仓位 / 费用与导入回算依据不同；旧回算保留，暂不作为当前精确统计。');
    return [...new Set(out)];
  }
  function mergeResearch(record,research,tradeId) {
    if(record.tradeId!==tradeId||research.tradeId&&research.tradeId!==tradeId)throw Error('回算结果 Trade ID 不匹配，原草稿未改变。');
    return {...clone(record),research:{...clone(research),tradeId}};
  }
  function applyCandles(record,bundle) {
    if(bundle.schema!=='trade-review-candles'||bundle.version!==1||!Array.isArray(bundle.candles))throw Error('历史行情 JSON 格式无效。');
    const instrument=record.values.instrument||record.values.symbol;
    if(bundle.instrument!==instrument)throw Error('行情合约与当前交易不匹配。');
    const out=clone(record);let count=0;
    out.events.forEach(e=>{
      if(e.reason!=='反向力度防御'||e.candleTF!==bundle.timeframe)return;
      for(const prefix of ['forward','reverse']){
        const t=epoch(e[prefix+'Time']);if(!Number.isFinite(t))continue;
        const c=bundle.candles.find(c=>epoch(c.time)===t&&c.confirmed!==false);
        if(!c)continue;
        if(!ohlc({forwardOpen:c.open,forwardHigh:c.high,forwardLow:c.low,forwardClose:c.close},'forward'))continue;
        const proposed=Object.fromEntries(['Open','High','Low','Close'].map(k=>[prefix+k,String(c[k.toLowerCase()])]));
        const conflict=Object.entries(proposed).some(([k,v])=>e[k]!==undefined&&e[k]!==null&&e[k]!==''&&n(e[k])!==n(v));
        if(conflict){out.provenance.candleConflicts=out.provenance.candleConflicts||[];out.provenance.candleConflicts.push({eventId:e.id,prefix,imported:proposed,source:bundle.source});continue;}
        Object.assign(e,proposed);e.candleSource=typeof bundle.source==='string'?bundle.source:JSON.stringify(bundle.source||'导入历史行情');e.candleBindings=e.candleBindings||{};e.candleBindings[prefix]={time:e[prefix+'Time'],source:e.candleSource};count++;
      }
    });
    out.provenance.candles={instrument:bundle.instrument,timeframe:bundle.timeframe,source:bundle.source,completeness:bundle.completeness};
    return {record:out,count};
  }
  function staleResearch(record) {
    const v=record.values,symbol=v.symbol==='other'?v.customSymbol:v.symbol;
    if(symbol&&v.instrument&&normalizeInstrument(v.instrument)!==normalizeInstrument(symbol))return true;
    const engine=typeof module==='object'&&module.exports?require('./review-template-engine.js'):root.ReviewEngine;
    if(engine&&record.research.dependencies)return Object.values(engine.windowStates(record)).some(x=>x.state!=='current');
    const b=record.research.basis;if(!b)return false;
    return ['entry','initialSL','quantity','pointValue','fees','funding'].some(k=>Object.hasOwn(b,k)&&n(b[k])!==n(v[k]));
  }
  function summary(record) {
    const v=record.values,r=risk(record),c=cost(record),validResearch=!record.research.tradeId||record.research.tradeId===record.tradeId;
    const engine=typeof module==='object'&&module.exports?require('./review-template-engine.js'):root.ReviewEngine;
    const research=validResearch&&!noFill(v)?engine&&record.research.dependencies?engine.currentResearch(record):!staleResearch(record)?record.research:{}:{};
    return {risk:r,cost:c,events:eventStats(record),research,warnings:validate(record)};
  }
  function recordText(record,stamp='') {
    const v=record.values,s=summary(record),lines=['交易复盘 V3（兼容 V2 Schema）｜'+record.tradeId];
    const add=(k,v)=>{if(v!==undefined&&v!==null&&v!==''&&(!Array.isArray(v)||v.length))lines.push('【'+k+'】'+str(v));};
    const actualFields=['entry','exit','entryTime','exitTime','quantity','fees','funding','grossPnl','actualR','mfe','mae','equityPeakR','managementNotes','strategyExitTime','movedSL','stopFillPrice','stopTriggerPrice'];
    for(const [k,value]of Object.entries(v))if(!noFill(v)||!actualFields.includes(k))add(labelMap[k]||k,(k==='time'||/Time$/.test(k))&&value?displayTime(value):value!==null&&value!==undefined&&value!==''&&['entryModel','reviewModel','entryMethods','reviewModels','entryConditions'].includes(k)?entryChoiceText(k,value):value);
    if(noFill(v)){const conflicts=Object.fromEntries(actualFields.filter(k=>v[k]!==undefined&&v[k]!==null&&v[k]!=='').map(k=>[k,v[k]]));if(Object.keys(conflicts).length)add('未成交状态冲突字段（不作为已成交事实）',JSON.stringify(conflicts));}
    record.targets.forEach((t,i)=>add('原始目标 '+(i+1),TARGET.filter(f=>t[f.name]!==''&&t[f.name]!==undefined).map(f=>f.label+'：'+str(t[f.name])).join('；')));
    record.riskLegs.forEach((l,i)=>add('建仓风险 '+(i+1),LEG.filter(f=>l[f.name]!==''&&l[f.name]!==undefined).map(f=>f.label+'：'+(f.name==='time'&&l[f.name]?displayTime(l[f.name]):str(l[f.name]))).join('；')));
    record.events.forEach((e,i)=>{const st=s.events[i];add('管理事件 '+(i+1),[...EVENT,...STRENGTH,...REVERSE_SIGNAL].filter(f=>e[f.name]!==''&&e[f.name]!==undefined).map(f=>f.label+'：'+(/Time$/.test(f.name)&&e[f.name]?displayTime(e[f.name]):str(e[f.name]))).join('；'));if(st.valid)add('事件比例 '+(i+1),'占初始 '+fmt(st.initialPercent)+'%；占当时剩余 '+fmt(st.remainingPercent)+'%；推算剩余 '+fmt(st.remaining));if(e.reason==='反向力度防御')add('反向力度研究 '+(i+1),JSON.stringify(strength(e)));});
    add('自动原始资金风险',s.risk.initialRisk===null?'未确认':fmt(s.risk.initialRisk)+' USDT');
    s.risk.targets.forEach((t,i)=>add('目标 RR '+(i+1),'计划入场 '+fmt(t.planned)+'R；实际入场 '+fmt(t.actual)+'R'));
    add('成本口径核验',s.cost.basis);add('自动扣成交费未含资金费 R',s.cost.beforeFunding);add('自动已核实净 R',s.cost.net);
    if(record.extensions?.finalReview)add('最终确认评价',JSON.stringify(record.extensions.finalReview));
    if(record.extensions?.gdocArchive)add('Google Docs 归档状态',JSON.stringify(record.extensions.gdocArchive));
    if(Object.keys(s.research).length)add('双窗口行情回算（原始结构及来源）',JSON.stringify(s.research));
    else if(Object.keys(record.research).length)add('原始回算存档（当前依据不符或未成交，不用于当前统计）',JSON.stringify(record.research));
    if(Object.keys(record.provenance).length)add('数据来源与冲突记录',JSON.stringify(record.provenance));
    if(record.legacy)add('保留旧记录',JSON.stringify(record.legacy));
    if(Object.keys(record.extensions).length)add('扩展记录',JSON.stringify(record.extensions));
    add('待核查',s.warnings);add('本表整理时间',stamp+'；不证明计划在开仓前制定');
    return lines.join('\n');
  }
  const api={WORKFLOW_DOCS,RULE_VERSION_META,QUADRANT_QUALITIES,BE_QUALITIES,VALID_QUALITIES,ARCHIVE_STATUS_DISPLAY,ICT_SETUPS,PERSONAL_SETUPS,MODEL_OPTIONS,MODEL_DOC_URL,ENTRY_METHODS,ENTRY_CONDITIONS,SETUP_GUIDES,ENTRY_LABELS,entrySelections,entryChoiceText,displayTime,LEVELS,TF,EVIDENCE,REASONS,PSYCHOLOGY,MANAGEMENT_ISSUES,FIELDS,TARGET,LEG,EVENT,STRENGTH,REVERSE_SIGNAL,labelMap,n,fmt,priceText,displayNumber,rText,percentText,priceDisplayText,metricDisplayText,str,id,bjTime,epoch,localTime,normalizeInstrument,noFill,metric,metricText,normalize,importRecords,sortRecords,rr,risk,eventStats,strength,fundingVerified,cost,classifyNetPnlOutcome,effectiveEvaluation,reviewStage,isFinalizedReview,validateArchiveState,validate,mergeResearch,applyCandles,staleResearch,summary,recordText};
  if(typeof module==='object'&&module.exports)module.exports=api;else root.ReviewModel=api;
})(typeof globalThis!=='undefined'?globalThis:window);
