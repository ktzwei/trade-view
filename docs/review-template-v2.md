# 交易复盘模板 V2

六模块：基本信息 → 计划与原始风险 → 市场环境与入场逻辑 → 持仓管理 → 交易结果与自动统计 → 复盘结论。沿用纸张配色、点选、截图卡、复制文字和浏览器草稿。高级字段折叠；反向力度研究只在对应事件选择「反向力度防御」时展开。

## 使用

打开 `review-template.html`。在顶部直接选择历史交易，再点「载入交易」，或点「导入 JSON」。列表按开仓时间倒序；单笔 JSON 直接回填，多笔 JSON 先加载列表并选中最新一笔。载入时自动归档原草稿，历史记录仍可从「备份、导出与历史草稿」恢复；删除事件也会保留在 JSON 的 `extensions.removedRows` 中。

来源是既有本地成交档案和 2026-12-09 固定截点研究快照。离线导入库共 54 个 OKX Trade ID，不从旧文档数据按品种或日期猜关联，不连接私有账户、不刷新行情、不自动写回 Docs。每个字段保留来源，原始 fills 保留精确毫秒时间与交易所记录时间。

填好后点「生成截图卡」。空白非核心字段不显示，完整明细保存在 JSON 和复制文字中。截图价格做显示精度处理，JSON 保留原始字符串精度。

`review-template-v1.html` 保留旧页面及原 JS/CSS。V2 使用独立草稿键 `tr-review-template-draft-v2`、历史键 `tr-review-template-history-v2`；仅首次迁移时读取旧键 `tr-review-template-draft-v1`，不删除、不覆盖旧键。旧数据存入 `legacy.v1`。不能识别的未来版本不会直接覆盖；保存新记录前原始字符串先备份。浏览器存储失败时提示导出，归档失败会阻止切换记录。

## 结构

JSON envelope：

```json
{"schema":"trade-review","version":2,"tradeId":"稳定唯一ID","values":{},"targets":[],"riskLegs":[],"events":[],"research":{},"provenance":{},"extensions":{}}
```

`values` 是标量字段及多选数组；`targets` 记录原始目标和初始仓位百分比；`riskLegs` 记录逐腿原始风险；`events` 独立记录警告时间、执行时间及动作。多次建仓首单数量与后续加仓事件分别保存。不把风险信号时刻当作成交时刻，不把有意保留当成操作残余。

`research.actual` 与 `research.simulation` 分别保存实际窗口和原始 SL/TP 模拟窗口，包含 MFE、MAE、触达、来源、周期、完整性与结局。指标用 `{state: "exact|interval|unknown", value, lower, upper, source}`；触达为 `true|false|null`。`research.account` 保存同一资金口径的仓位收益峰值和回吐；不会用价格 MFE 减最终资金 R 拼造回吐。

研究数据关联 Trade ID，依据快照存入 `research.basis`。入场价、SL、数量、乘数或成本改变后，旧回算仍归档，但不再作为当前精确统计；需重新计算并导入。不能用当前新 SL 给旧回算换上「精确」标签。

导入支持：上述复盘 JSON、V1 草稿、`trade-review-import-library` V2、`trade-review-archive` V2、`trade-review-research` V2（必须同 Trade ID）、`trade-review-candles` V1（必须同合约）。所有导入先解析，再确认替换；失败不改当前草稿。

行情包格式：

```json
{"schema":"trade-review-candles","version":1,"instrument":"CL-USDT-SWAP","timeframe":"1H","source":"行情来源","completeness":"完整小时","candles":[{"time":"2026-12-07T01:00:00Z","open":1,"high":2,"low":1,"close":2,"confirmed":true}]}
```

时间须用有时区的 ISO 或毫秒值；界面以北京时间填写。CL / ZEC 已附同合约已确认 1m K 线聚合的完整 1H 参考库（23 / 15 根）。用户选择对应 K 线后自动填 OHLC，不猜哪根才是风险信号。已有冲突 OHLC 不静默覆盖，保留导入候选与来源；更换参考线会保留旧 OHLC 历史。参考整根 1H K 线不用于额外扩展实际持仓 MFE 窗口。

反向研究分别计算 High-Low、Open-Close、推动波段，百分比须明确分母。实体占比是 `abs(C-O)/(H-L)`，收盘位置是 `(C-L)/(H-L)`。CL 原始 1.6% / 2% 仅作为近似观察保留；分母未知明确提示，不升级为已核实比较。振幅不等同方向性位移，没有强制退出阈值。

只有可靠 SL、首单数量、线性 USDT 合约乘数可自动计算首单资金风险。逐腿风险不等同初始 1R。计划 RR 不借用实际 Entry；图示估算不参与精确计算。用户事后确认独立标记为 `user`，不冒充原始委托。

手续费与资金费是带符号现金流；资金费未知时仅提供「扣成交费，未含资金费 R」，完整净 R 保持未知。保本、成本未知、未结束和不适用结果分别保存。心理、规则问题、人工评级各自独立，不自动判定 Good / Bad。

## 验收

```sh
node --test tests/review-template-v2.test.cjs tests/review-template-import.test.cjs
node tests/frontend-review.test.cjs
python3 scripts/build_review_imports.py --check
```

CL：18 张 → 主观减仓 16 张（占初始与当时剩余均 88.89%）→ 有意保留 2 张 → 止损全部退出；反应后回调、信号K线最高点入场、回踩次数当时未关注。

ZEC：792.99 / 780 / 933；实际 MFE 4.828329R、MAE 0.229407R、扣费未含资金费 +0.173632R。风险警告事件不消耗仓位，实际全退是另一个事件；害怕少赚 / 缺乏管理规则不会生成 Good / Bad。

截图预览见 `docs/previews/review-v2-zec-desktop.jpg`、`review-v2-zec-mobile.jpg`。

## V2.1 导入与日常填写修复

导入此前只识别模板字段，原始交易里的 `instrument`、`trade_id`、`entry_ms`、`entry_utc`、`entry_timestamp_ms` 等没有映射，导致品种与时间留空。现在将这些明确字段转换成表单字段；带时区时间明确转北京时间，无时区的模板本地时间不重复加八小时。原始时间（含毫秒精度）保留在来源或旧记录中，仅有日期的记录不编造开仓时刻。单条 fill 不能直接当作完整交易，未知结构也不会默默导入为空白复盘。

支持原始单笔交易、数组、`{trades:[]}`、V2 导入库和草稿历史；单笔立即回填，多笔倒序列出。原始列表不被就地修改，同时间稳定排序，无开仓时间的记录放最后。原有自动备份与版本隔离保持。

常用导入入口直接显示；Trade ID、周期、位置细节、证据、成交核对及备份操作默认折叠。截图卡增加开仓 / 清仓时间，数据、复制记录与 JSON 仍保留完整字段。
