# ICT 模型与复盘字段

查证日期：2026-12-11。以下用于整理复盘分类，不是互斥、完整的官方模型目录，也不增加交易的必备条件。

## 原分类混淆在哪里

旧 `entryModel` 的 Direct POI Entry、Reaction + Pullback、Structure Confirmation、Breakout Entry，描述的是怎样进场。它们不等同于某个具名 ICT setup。Limit / Market / Stop 是订单类型；OB、FVG、IMB、OTE、Breaker 又可能是价格参考。原值保留，不把“结构确认”自动改成“2022 Model”。

| 模型或设置 | 复盘时表示什么 | 原始课程或来源 |
| --- | --- | --- |
| 2022 Model | 研究流动性、结构转移与 FVG 的组合，不能看到任意 MSB 就认定整套成立 | [ICT 2022 Episode 6](https://www.youtube.com/watch?v=Bkt8B3kLATQ)，[对应课程字幕存档](https://info.quagmyre.com/xwiki/bin/view/Forex/The-Inner-Circle-Trader/ICT-Youtube-Series-2022/ICT-YT-2022-02-04-ICT-Mentorship-2022-Episode-6-srt/) |
| OTE | 对推动后的回撤入场进行分类；同时可以作为位置参考，不要求每笔都使用 | [ICT OTE Primer](https://www.youtube.com/watch?v=Cg0-CFJOJvg) |
| Silver Bullet | 有特定时间条件的交易模型；不能仅凭一次 FVG 回踩归类 | [ICT Silver Bullet Time Based Trading Model](https://www.youtube.com/watch?v=tRq1hyGGtl4)，[字幕存档](https://pickscribe.com/v/tRq1hyGGtl4/) |
| Breaker | 以 breaker 区域与回测为核心的设置；须由用户确认当时的结构判断 | [Breaker 概念整理（第三方）](https://www.fundedenigma.com/education/ict-concepts-decoded/breaker-blocks) |
| Unicorn | 常见的 Breaker 与同向 FVG 重叠组合称呼，不是任意 OB 加 FVG | [组合定义整理（第三方）](https://www.fundedenigma.com/education/ict-concepts-decoded/breaker-fvg-unicorn-box-setup) |
| Turtle Soup | 假突破 / 流动性运行后的反向设置，不自动要求等同 2022 模型的完整确认链 | [ICT 2025 Turtle Soup Deferred Entry](https://www.youtube.com/watch?v=5N4QHrY6DRc)，[Rejection Block 课程字幕](https://youtubetotranscript.com/transcript?current_language_code=en&v=oALYX0HCSYw) |
| MMXM | Market Maker Buy / Sell Model，属于更大的价格交付框架，可包含具体入场设置 | [ICT 2023 Market Maker Models](https://www.youtube.com/watch?v=iKsIbUblSWM)，[课程字幕](https://info.quagmyre.com/xwiki/bin/view/Forex/The-Inner-Circle-Trader/ICT-Youtube-Series-2023/ICT-YT-2023-11-01-ICT-Mentorship-2023-Market-Maker-Models/) |

这些类别可交叠，例如一个 MMXM 内也可能有 OTE 或 2022 风格设置。本页没有把课程按年代、Charter 编号、所有 PD Array、时间框架与社区派生名堆成一个必填列表。

## 页面实现

- `values.reviewModel`：原有可选字段，显示为“策略模型”，新增上述常用选项；旧 HTF POI / LTF Confirmation 标为自定义分类，未知旧值仍原样显示。
- `values.entryModel`：继续保存原六项进场方式，放入完整研究；没有更名 JSON key 或改写历史值。
- `values.entryLocation`、`values.orderType`：继续独立保存参考位置和下单方式。
- 不自动推断模型成立，不修改入场 / 退出规则。暂不分类可以直接生成复盘卡。
- 策略分类、执行方式、位置、原始订单与来源继续走既有 V2 JSON / 草稿 / 按 ID 合并，导出保留原始精度。

## 进一步精简

默认一张记录页：交易摘要、计划（SL / TP / 类别）、入场（可选模型 / 一句话理由）、复盘（执行 / 评级 / 问题原因 / 下次一件事）。去掉重复说明和大块分卡；做得好的、问题分类、旧执行方式与研究数据在完整研究中保留。

所有结构化时间在界面、卡片及复制记录中显示为北京时间空格格式；JSON 与 datetime-local 控件保留原 ISO 数据。原始 JSON 查看器和来源记录保持原样，不对原文做全局字符替换。
