---
title: 流水线机组件示例
date: 2026-12-28 18:30:00
updated: 2026-12-28 18:40:00
---

## 交互式流水线组件（`rich-block-anchor`）

复刻自 innei.in 的竖向流水线动态组件：纯黑白灰配色与 1px 细线、多案例切换、逐站扫描动画、阶段 / 闸门带、输出摘要与底部规格栏。以下三组数据取自原文的三个组件实例。

### KV 缓存前缀流水线

请求沿流水线自上而下校验前缀：一处改动，下方全线重算。

::pipeline-machine
---
blockId: TRrtKsJD
nextLabel: 下一案例
initialCase: 0
replayLabel: ↻ 重跑扫描
eyebrow: KV CACHE PREFIX PIPELINE
title: 请求沿流水线自上而下校验前缀：一处改动，下方全线重算
footerLeft: PREFIX MATCH · TOP → BOTTOM
footerRight: BASELINE · 20 TURNS · 96.2% HIT
cases:
  - gaugeMain: 97.4%
    num: "01"
    intakeLeft:
      - k: MODEL
        v: deepseek-flash
      - k: THINKING
        v: enabled
      - k: BLOCK
        v: 128 tok
    label: 严格只追加
    summary: 前 5 站字节一字未改，全绿通过；只在最底端追加 142 tok，命中率保持 97.4%。
    intakeRight: 冲绳 2027 · 第 6 轮（切语言）
    gaugeSub: 6,528 / 6,700 tok
    badge: 97.4%
    items:
      - status: 命中
        meta: 静态规则
        num: "01"
        state: ok
        name: system prompt
        type: station
        metric: 2,100 tok
        weight: 75
        detail: 无时钟、无用户偏好、无账本内容，整个生命周期锁定
      - status: 命中
        meta: 6 tools
        num: "02"
        state: ok
        name: tools 定义
        type: station
        metric: 2,800 tok
        weight: 100
        detail: propose_expense / propose_plan / web_search 等顺序固定
      - status: 命中
        meta: msg[0]
        num: "03"
        state: ok
        name: ‹user_context›
        type: station
        metric: 48 tok
        weight: 4
        detail: zh-CN · Asia/Tokyo 原位不动，语言变更走末尾增量
      - status: 命中
        meta: msg[1]
        num: "04"
        state: ok
        name: 初始 ‹context›
        type: station
        metric: 640 tok
        weight: 23
        detail: 首轮完整账本快照（overview / balances / expenses）永不改写
      - status: 命中
        meta: msg[2..17]
        num: "05"
        state: ok
        name: T1–T5 历史与增量
        type: station
        metric: 970 tok
        weight: 35
        detail: 已发出的对话、工具结果与增量片段原样冻结
      - tag: CACHE END
        type: gate
        text: 51 × 128 = 6,528 tok 命中 · 余数 30 tok 计入 miss
        symbol: —
        revealAfterStation: 4
        tone: ok
      - status: 新增计算
        meta: msg[18..19]
        num: "06"
        state: append
        name: 本轮末尾追加
        type: station
        metric: 142 tok
        weight: 5
        detail: ‹user_context_update›en-US‹/user_context_update› + ‹sent_at›21:00‹/sent_at› 新问题
    tone: ok
  - gaugeMain: 0.0%
    num: "02"
    intakeLeft:
      - k: MODEL
        v: deepseek-flash
      - k: THINKING
        v: enabled
      - k: BLOCK
        v: 128 tok
    label: 时钟放 system
    summary: 仅因 system 里的时钟每分钟刷新，缓存命中归零，多算 +6,528 tok。把时钟下沉到每条消息的 ‹sent_at› 即可根治。
    intakeRight: 冲绳 2027 · 第 6 轮（时钟写进 system）
    gaugeSub: 0 / 6,700 tok
    badge: 0.0%
    items:
      - status: 字节改变
        meta: 静态规则
        num: "01"
        state: err
        name: system prompt
        type: station
        metric: 2,100 tok
        weight: 75
        detail: "Current time: 19:35 → 21:00（入口第 1 站即失配）"
      - tag: BREAK · 01
        type: gate
        text: 第 1 站即熔断 · 下方 5 站全线失效重算
        symbol: ×
        revealAfterStation: 0
        tone: err
      - status: 级联重算
        meta: 6 tools
        num: "02"
        state: cascade
        name: tools 定义
        type: station
        metric: 2,800 tok
        weight: 100
        detail: 内容未变，但前缀已断，2,800 tok 缓存作废
      - status: 级联重算
        meta: msg[0]
        num: "03"
        state: cascade
        name: ‹user_context›
        type: station
        metric: 48 tok
        weight: 4
        detail: 内容未变，被迫重算
      - status: 级联重算
        meta: msg[1]
        num: "04"
        state: cascade
        name: 初始 ‹context›
        type: station
        metric: 640 tok
        weight: 23
        detail: 内容未变，被迫重算
      - status: 级联重算
        meta: msg[2..17]
        num: "05"
        state: cascade
        name: T1–T5 历史与增量
        type: station
        metric: 970 tok
        weight: 35
        detail: 整段历史缓存失效，被迫重算
      - status: 新增计算
        meta: msg[18..19]
        num: "06"
        state: append
        name: 本轮末尾追加
        type: station
        metric: 142 tok
        weight: 5
        detail: 本轮新消息
    tone: err
  - gaugeMain: 72.6%
    num: "03"
    intakeLeft:
      - k: MODEL
        v: deepseek-flash
      - k: THINKING
        v: enabled
      - k: BLOCK
        v: 128 tok
    label: 就地改写状态
    summary: 直接覆盖第 1 轮快照后，后面累计的历史对话全部被连累重算，多花 +1,664 tok；对话越长浪费越大。
    intakeRight: 冲绳 2027 · 第 6 轮（就地覆盖旧状态）
    gaugeSub: 4,864 / 6,700 tok
    badge: 72.6%
    items:
      - status: 命中
        meta: 静态规则
        num: "01"
        state: ok
        name: system prompt
        type: station
        metric: 2,100 tok
        weight: 75
        detail: 原字节一致，通过
      - status: 命中
        meta: 6 tools
        num: "02"
        state: ok
        name: tools 定义
        type: station
        metric: 2,800 tok
        weight: 100
        detail: 原字节一致，通过
      - status: 命中
        meta: msg[0]
        num: "03"
        state: ok
        name: ‹user_context›
        type: station
        metric: 48 tok
        weight: 4
        detail: 前 3 站合计 4,948 tok → 取整命中 4,864 tok
      - tag: BREAK · 04
        type: gate
        text: 前 3 站留存 38 × 128 = 4,864 tok · 第 4 站起历史全线失效
        symbol: ×
        revealAfterStation: 3
        tone: err
      - status: 就地改写
        meta: msg[1]
        num: "04"
        state: err
        name: 初始 ‹context›
        type: station
        metric: 640 tok
        weight: 23
        detail: ‹members›小明, 小周 → +阿杰‹/members› · 覆盖旧快照触发断裂
      - status: 级联重算
        meta: msg[2..17]
        num: "05"
        state: cascade
        name: T1–T5 历史与增量
        type: station
        metric: 970 tok
        weight: 35
        detail: 内容未变，但排在被改写工位之后，整段缓存失效
      - status: 新增计算
        meta: msg[18..19]
        num: "06"
        state: append
        name: 本轮末尾追加
        type: station
        metric: 142 tok
        weight: 5
        detail: 本轮新消息
    tone: err
  - gaugeMain: 18.1%
    num: "04"
    intakeLeft:
      - k: MODEL
        v: deepseek-flash
      - k: THINKING
        tone: err
        v: enabled → disabled
      - k: BLOCK
        v: 128 tok
    label: 压缩关 thinking
    summary: 压缩时顺手关掉 thinking，命中率从 94.1% 跌至 18.1%（多算 +5,376 tok）。压缩请求必须沿用主对话的 thinking 设置。
    intakeRight: 冲绳 2027 · 第 7 轮（上下文压缩请求）
    gaugeSub: 1,280 / 7,072 tok
    badge: 18.1%
    items:
      - status: 截断 1,280
        meta: 静态规则
        num: "01"
        state: err
        name: system prompt
        type: station
        metric: 2,100 tok
        weight: 75
        detail: 仅前 1,280 tok（10 块）留存，后 820 tok 随参数切换失配
      - tag: DEEPSEEK 实测
        type: gate
        text: 切换 thinking 开关 · 缓存读截断至 10 × 128 = 1,280 tok
        symbol: ×
        revealAfterStation: 0
        tone: err
      - status: 级联重算
        meta: 6 tools
        num: "02"
        state: cascade
        name: tools 定义
        type: station
        metric: 2,800 tok
        weight: 100
        detail: 虽原样保留 tools，但 thinking 切换导致 2,800 tok 重算
      - status: 级联重算
        meta: msg[0]
        num: "03"
        state: cascade
        name: ‹user_context›
        type: station
        metric: 48 tok
        weight: 4
        detail: 被迫重算
      - status: 级联重算
        meta: msg[1]
        num: "04"
        state: cascade
        name: 初始 ‹context›
        type: station
        metric: 640 tok
        weight: 23
        detail: 被迫重算
      - status: 级联重算
        meta: msg[2..24]
        num: "05"
        state: cascade
        name: T1–T6 全部历史
        type: station
        metric: 1,112 tok
        weight: 40
        detail: 若保持 thinking 开启，前 5 站可命中 6,656 tok（94.1%）
      - status: 新增计算
        meta: msg[25]
        num: "06"
        state: append
        name: 压缩指令追加
        type: station
        metric: 372 tok
        weight: 13
        detail: ‹compaction_request›总结早期对话 · Do not call tools.‹/compaction_request›
    tone: err
---
::

### 上下文更新 diff 机

6 个账本区块按规则分发：未变静默跳过，每 4 次 diff 周期整刷。

::pipeline-machine
---
blockId: 3UPQmMDf
nextLabel: 下一事件
initialCase: 1
replayLabel: ↻ 重跑装配
eyebrow: CONTEXT UPDATE DIFF MACHINE
title: 6 个账本区块按规则分发：未变静默跳过，每 4 次 diff 周期整刷
footerLeft: WHOLE_EVERY = 4 DIFFS / 16KB
footerRight: 60-TURN EVAL · 26/36 → 33/36 (-26% TOK VS FULL)
cases:
  - intakeCounter:
      label: DIFF COUNTER
      text: 0 / 4
      filled: 0
      total: 4
      tone: op
    gaugeMain: 640 tok
    num: T1
    items:
      - status: 首轮整发
        meta: 字段级增量
        num: "01"
        state: op
        name: ‹overview›
        type: station
        metric: 96 tok
        weight: 40
        detail: 冲绳 2027 · 成员：小明, 小周 · 描述：四天三晚自由行
      - status: 首轮整发
        meta: 短段整发
        num: "02"
        state: op
        name: ‹balances›
        type: station
        metric: 44 tok
        weight: 18
        detail: currency="CNY" · 已结平
      - status: 初始为空
        meta: 短段+空标签
        num: "03"
        state: skip
        name: ‹receipts›
        type: station
        metric: 0 tok
        weight: 0
        detail: 从未发过且当前为空 · 省略不发（0 bytes）
      - status: 首轮整发
        meta: 行级 diff
        num: "04"
        state: op
        name: ‹expenses›
        type: station
        metric: 240 tok
        weight: 100
        detail: 2 笔初始消费记录（整块下发建立基线）
      - status: 首轮整发
        meta: 行级 diff
        num: "05"
        state: op
        name: ‹plans›
        type: station
        metric: 180 tok
        weight: 75
        detail: Day 1–Day 3 行程列表
      - status: 首轮整发
        meta: 行级 diff
        num: "06"
        state: op
        name: ‹cards›
        type: station
        metric: 80 tok
        weight: 33
        detail: 当前无待确认卡片
    label: 首轮建快照
    summary: 新 session 首轮全量下发 640 tok，之后永不就地改写这组消息，所有状态演变都在末尾追加。
    intakeRight: 事件：新 session 首次装配
    gaugeSub: 首次下发完整快照 · 建后续 diff 基线
    badge: 640t
    tone: op
  - intakeCounter:
      label: DIFF COUNTER
      text: 1 / 4
      filled: 1
      total: 4
      tone: ok
    gaugeMain: 118 tok
    num: T2
    items:
      - status: 静默跳过
        meta: 字段级增量
        num: "01"
        state: skip
        name: ‹overview›
        type: station
        metric: 0 tok
        strikeMetric: "96"
        weight: 0
        detail: 未变化 · 省略不发（0 bytes）
      - status: 短段整发
        meta: 短段整发
        num: "02"
        state: ok
        name: ‹balances›
        type: station
        metric: 34 tok
        strikeMetric: "44"
        weight: 65
        detail: '‹balances currency="CNY"›小周: 206.88 / 小明: -206.88‹/balances›'
      - status: 静默跳过
        meta: 短段+空标签
        num: "03"
        state: skip
        name: ‹receipts›
        type: station
        metric: 0 tok
        weight: 0
        detail: 仍为空且从未发过 · 省略不发
      - status: 行级 +added
        meta: 行级 diff
        num: "04"
        state: ok
        name: ‹expenses›
        type: station
        metric: 52 tok
        strikeMetric: "260"
        weight: 100
        detail: ‹expenses update="changes"›‹added›- 1/10 12:10 一兰拉面 2980 JPY‹/added›‹/expenses›
      - status: 静默跳过
        meta: 行级 diff
        num: "05"
        state: skip
        name: ‹plans›
        type: station
        metric: 0 tok
        strikeMetric: "180"
        weight: 0
        detail: 未变化 · 省略不发（省 180 tok）
      - status: 状态增量
        meta: 行级 diff
        num: "06"
        state: ok
        name: ‹cards›
        type: station
        metric: 32 tok
        strikeMetric: "80"
        weight: 62
        detail: ‹cards›- card toolu_1 (expense, accepted)‹/cards›
    label: 确认一笔账
    summary: 仅下发有变化的 3 个区块，合计 118 tok；未变的 overview 与 plans 静默跳过，expenses 计数器推进至 1 / 4。
    intakeRight: 事件：一兰拉面 2,980 JPY 卡片确认入账
    gaugeSub: 对比全量重发 640 tok · 省 81.6%
    badge: 118t
    tone: ok
  - intakeCounter:
      label: DIFF COUNTER
      text: 2 / 4
      filled: 2
      total: 4
      tone: ok
    gaugeMain: 62 tok
    num: T3
    items:
      - status: 字段增量+清空
        meta: 字段级增量
        num: "01"
        state: warn
        name: ‹overview›
        type: station
        metric: 62 tok
        strikeMetric: "96"
        weight: 100
        detail: ‹overview_update›‹members›小明, 小周, 阿杰‹/members›‹description cleared="true"/›‹/overview_update›
      - status: 静默跳过
        meta: 短段整发
        num: "02"
        state: skip
        name: ‹balances›
        type: station
        metric: 0 tok
        strikeMetric: "44"
        weight: 0
        detail: 未变化 · 省略不发
      - status: 静默跳过
        meta: 短段+空标签
        num: "03"
        state: skip
        name: ‹receipts›
        type: station
        metric: 0 tok
        weight: 0
        detail: 未变化 · 省略不发
      - status: 静默跳过
        meta: 行级 diff
        num: "04"
        state: skip
        name: ‹expenses›
        type: station
        metric: 0 tok
        strikeMetric: "260"
        weight: 0
        detail: 未变化 · 省略不发（省 260 tok）
      - status: 静默跳过
        meta: 行级 diff
        num: "05"
        state: skip
        name: ‹plans›
        type: station
        metric: 0 tok
        strikeMetric: "180"
        weight: 0
        detail: 未变化 · 省略不发（省 180 tok）
      - status: 静默跳过
        meta: 行级 diff
        num: "06"
        state: skip
        name: ‹cards›
        type: station
        metric: 0 tok
        strikeMetric: "80"
        weight: 0
        detail: 未变化 · 省略不发
    label: 增员清描述
    summary: 只发 ‹overview_update› 字段级增量（62 tok），被清空字段显式标 cleared="true"，其余 5 块全部静默跳过。
    intakeRight: 事件：新增成员阿杰，同时清空行程描述
    gaugeSub: 对比全量重发 640 tok · 省 90.3%
    badge: 62t
    tone: warn
  - intakeCounter:
      label: DIFF COUNTER
      text: 3 / 4
      filled: 3
      total: 4
      tone: ok
    gaugeMain: 104 tok
    num: T5
    items:
      - status: 静默跳过
        meta: 字段级增量
        num: "01"
        state: skip
        name: ‹overview›
        type: station
        metric: 0 tok
        strikeMetric: "96"
        weight: 0
        detail: 未变化 · 省略不发
      - status: 短段整发
        meta: 短段整发
        num: "02"
        state: ok
        name: ‹balances›
        type: station
        metric: 42 tok
        strikeMetric: "44"
        weight: 78
        detail: ‹balances currency="CNY"›小周 69.26 / 小明 68.30 / 阿杰 -137.57‹/balances›
      - status: 空标签清空
        meta: 短段+空标签
        num: "03"
        state: warn
        name: ‹receipts›
        type: station
        metric: 8 tok
        strikeMetric: "48"
        weight: 15
        detail: ‹receipts/›  ← 仅发这一次，之后再空即恢复省略
      - status: 行级 +added
        meta: 行级 diff
        num: "04"
        state: ok
        name: ‹expenses›
        type: station
        metric: 54 tok
        strikeMetric: "290"
        weight: 100
        detail: ‹expenses update="changes"›‹added›- 1/10 19:00 居酒屋 8600 JPY‹/added›‹/expenses›
      - status: 静默跳过
        meta: 行级 diff
        num: "05"
        state: skip
        name: ‹plans›
        type: station
        metric: 0 tok
        strikeMetric: "180"
        weight: 0
        detail: 未变化 · 省略不发
      - status: 静默跳过
        meta: 行级 diff
        num: "06"
        state: skip
        name: ‹cards›
        type: station
        metric: 0 tok
        strikeMetric: "80"
        weight: 0
        detail: 未变化 · 省略不发
    label: 小票变空
    summary: 曾发过的 receipts 变空时，发一次自闭合 ‹receipts/› 明确通知模型清空（防止旧小票残留）；总计仅 104 tok。
    intakeRight: 事件：小票 4242 转为居酒屋消费，待处理小票归零
    gaugeSub: 对比全量重发 640 tok · 省 83.8%
    badge: 104t
    tone: warn
  - intakeCounter:
      label: DIFF COUNTER
      text: 4 / 4 → FULL REFRESH
      filled: 4
      total: 4
      tone: op
    gaugeMain: 318 tok
    num: T8
    items:
      - status: 静默跳过
        meta: 字段级增量
        num: "01"
        state: skip
        name: ‹overview›
        type: station
        metric: 0 tok
        strikeMetric: "96"
        weight: 0
        detail: 未变化 · 不参与长列表周期整刷
      - status: 短段整发
        meta: 短段整发
        num: "02"
        state: ok
        name: ‹balances›
        type: station
        metric: 42 tok
        strikeMetric: "44"
        weight: 15
        detail: ‹balances currency="CNY"›小周 12.40 / 小明 98.10 / 阿杰 -110.50‹/balances›
      - status: 静默跳过
        meta: 短段+空标签
        num: "03"
        state: skip
        name: ‹receipts›
        type: station
        metric: 0 tok
        weight: 0
        detail: 已于 T5 发过 ‹receipts/›，继续为空不再重复发
      - status: 4/4 周期整刷
        meta: 行级 diff
        num: "04"
        state: op
        name: ‹expenses›
        type: station
        metric: 276 tok
        weight: 100
        detail: ‹expenses update="full"›完整 6 笔账目清单（拉齐模型记忆后计数归零）‹/expenses›
      - status: 静默跳过
        meta: 行级 diff
        num: "05"
        state: skip
        name: ‹plans›
        type: station
        metric: 0 tok
        strikeMetric: "180"
        weight: 0
        detail: 未变化 · 省略不发
      - status: 静默跳过
        meta: 行级 diff
        num: "06"
        state: skip
        name: ‹cards›
        type: station
        metric: 0 tok
        strikeMetric: "80"
        weight: 0
        detail: 未变化 · 省略不发
    label: 第 4 次整刷
    summary: 长对话里只发 diff 会漏记旧行；累计 4 次增量自动触发一次 update="full" 周期整刷并归零计数，比每轮全发仍省 26%。
    intakeRight: 事件：expenses 累计达 4 次 diff 阈值，触发周期整刷
    gaugeSub: 60 轮评测：26/36 → 33/36 · 仅多 6% tok
    badge: 318t
    tone: op
---
::

### 记忆 V2 同步读 × 异步写管线

同步召回只在末尾注入、异步 5 步写由 Jev 预筛后再进无工具 Operator。

::pipeline-machine
---
blockId: UAYqQBv9
nextLabel: 下一场景
initialCase: 0
replayLabel: ↻ 重跑管线
eyebrow: MEMORY V2 · SYNC READ × ASYNC WRITE
title: 同步召回只在末尾注入、异步 5 步写由 Jev 预筛后再进无工具 Operator
footerLeft: JEV 10,973 TOK ($0.042/M) · ‹0.2% LLM SPEND
footerRight: EVAL · RECALL 14/14 · WRITE 5/5
cases:
  - gaugeMain: ADD +1
    num: "01"
    intakeLeft:
      - k: USER MSG
        v: 「小周对花生严重过敏，晚饭别点含花生的菜」
    label: 写入新偏好
    summary: 同步路径未命中旧记忆，不增加主请求负担；回复发出后，后台 Jev 判定有长期价值，交由无工具 LLM Operator 产出 ADD 写入长期记忆。
    intakeRight: "Operator thinking: off"
    gaugeSub: 同步 240 ms · 异步 Operator 1,311 tok
    badge: ADD
    items:
      - note: 发请求前执行 · 硬超时 800 ms
        type: phase
        symbol: ↓
        title: SYNC · 同步召回路径
      - status: 0 条命中
        meta: jev-latest · timeout 800ms
        num: "01"
        state: ok
        name: Jev 同步相关性召回
        type: station
        metric: 240 ms
        detail: 检索现有记忆库，尚无饮食禁忌相关记录
      - status: 直通响应
        meta: append-only 末尾
        num: "02"
        state: ok
        name: 主对话请求装配
        type: station
        metric: 0 tok 注入
        detail: 不插入 ‹memory_recall›，KV Cache 前缀零扰动
      - note: 回复发出后后台执行 · 不阻塞主对话
        type: phase
        symbol: ⚡
        title: ASYNC · 异步 5 步写管线
      - status: 放行写管线
        meta: jev-latest · $0.042/M
        num: "03"
        state: ok
        name: Jev 记忆价值与特征分类
        type: station
        metric: score 0.91
        detail: 识别跨轮饮食安全约束（花生过敏），来源 stated，放行写管线
      - status: 无冲突
        meta: existing pool
        num: "04"
        state: ok
        name: 载入主体全部可见记忆
        type: station
        metric: 0 条候选
        detail: 不按特征裁剪，避免撤销或合并时遗漏跨类目旧条目
      - status: ADD
        meta: deepseek-flash · thinking off
        num: "05"
        state: op
        name: 无工具 LLM Operator
        type: station
        metric: 1,311 tok
        detail: 'JSON ops：add { subject: "companion", fact: "小周对花生严重过敏" }'
      - status: 已生效
        meta: parseOps + Postgres
        num: "06"
        state: ok
        name: 代码双重校验与落库
        type: station
        metric: +1 row
        detail: 校验 evidence 为 userText 子串后写入持久化存储
    tone: op
  - gaugeMain: RECALL + DEL
    num: "02"
    intakeLeft:
      - k: USER MSG
        v: 「其实我现在吃香菜了，晚饭照常点吧」
    label: 召回并撤销
    summary: 同步路径仅花 265 ms 召回饮食记忆并追加在请求末尾；后台虽然特征路由分到了 diet.taste，但因 existing 传入了本人全部可见记忆，Operator 直接输出 delete m_7 移除旧禁忌。
    intakeRight: 末尾注入 · 前缀零破坏
    gaugeSub: 同步 265 ms · 命中召回 + 跨类目撤销
    badge: RECALL+DEL
    items:
      - note: 发请求前执行 · 硬超时 800 ms
        type: phase
        symbol: ↓
        title: SYNC · 同步召回路径
      - status: 命中召回
        meta: jev-latest · timeout 800ms
        num: "01"
        state: ok
        name: Jev 同步相关性召回
        type: station
        metric: 265 ms
        detail: 命中 retract_self0 (0.89) 及饮食偏好维度
      - status: 末尾追加
        meta: append-only 末尾
        num: "02"
        state: ok
        name: 末尾注入 ‹memory_recall›
        type: station
        metric: +28 tok
        detail: 仅追加在当前轮消息前，不改写 system 与历史快照
      - note: 回复发出后后台执行 · 不阻塞主对话
        type: phase
        symbol: ⚡
        title: ASYNC · 异步 5 步写管线
      - status: 放行写管线
        meta: jev-latest · $0.042/M
        num: "03"
        state: ok
        name: Jev 特征分类与撤销标记
        type: station
        metric: score 0.89
        detail: 特征分到 diet.taste，同时标记 retracting=["self"]
      - status: 命中 m_7
        meta: existing (6 rows)
        num: "04"
        state: ok
        name: 载入主体全部可见记忆
        type: station
        metric: 6 条全载
        detail: 带入本人全部 6 条记忆，包含归在 diet.avoid 的 m_7「不吃香菜」
      - status: DELETE m_7
        meta: deepseek-flash · thinking off
        num: "05"
        state: op
        name: 无工具 LLM Operator
        type: station
        metric: 1,340 tok
        detail: JSON ops：delete m_7（下一轮前经 ‹user_context_update› 移除旧禁忌）
      - status: 已同步
        meta: parseOps + Postgres
        num: "06"
        state: ok
        name: 代码双重校验与落库
        type: station
        metric: -1 row
        detail: 校验通过并删除 m_7，同时追加 revoked="true" 通知下一轮
    tone: ok
  - gaugeMain: NOOP · 0 TOK
    num: "03"
    intakeLeft:
      - k: USER MSG
        v: 「哈哈好的谢谢，那我们先去逛国际通」
    label: 闲聊被拦截
    summary: 绝大多数闲聊轮次在 03 Jev 初筛即被拦截，完全不唤醒 LLM Operator；Jev 总花费不到主模型开销的 0.2%。
    intakeRight: Operator 跳过
    gaugeSub: Jev 初筛拦截 · 省下 1,311 Operator tok
    badge: FILTERED
    items:
      - note: 发请求前执行 · 硬超时 800 ms
        type: phase
        symbol: ↓
        title: SYNC · 同步召回路径
      - status: 0 条命中
        meta: jev-latest · timeout 800ms
        num: "01"
        state: ok
        name: Jev 同步相关性召回
        type: station
        metric: 210 ms
        detail: 无相关长期偏好需要注入
      - status: 直通响应
        meta: append-only 末尾
        num: "02"
        state: ok
        name: 主对话请求装配
        type: station
        metric: 0 tok 注入
        detail: 直接进入主模型回复
      - note: 回复发出后后台执行 · 不阻塞主对话
        type: phase
        symbol: ⚡
        title: ASYNC · 异步 5 步写管线
      - status: 拦截 NOOP
        meta: jev-latest · $0.042/M
        num: "03"
        state: warn
        name: Jev 记忆价值与特征分类
        type: station
        metric: score 0.12
        detail: 所有主体事实得分 ‹ 0.7，属于纯即时确认与动线
      - tag: JEV GATE
        type: gate
        text: 无长期事实价值 · 熔断后续写管线，省下 1,311 tok LLM 调用
        symbol: ×
        revealAfterStation: 2
        tone: warn
      - status: 已跳过
        meta: existing pool
        num: "04"
        state: skip
        name: 载入主体全部可见记忆
        type: station
        metric: —
        detail: 未触发查询
      - status: 已跳过
        meta: deepseek-flash · thinking off
        num: "05"
        state: skip
        name: 无工具 LLM Operator
        type: station
        metric: 0 tok
        detail: 无需调用大模型做增删改决策
      - status: 已跳过
        meta: parseOps + Postgres
        num: "06"
        state: skip
        name: 代码双重校验与落库
        type: station
        metric: 0 write
        detail: 存储零写入
    tone: warn
  - gaugeMain: FAIL-OPEN
    num: "04"
    intakeLeft:
      - k: USER MSG
        v: 「明天退房前还要买什么伴手礼？」
    label: 800ms 降级
    summary: 同步检索偶发抖动超过 800 ms 硬超时时，管线立即 Fail-Open 放行主对话，绝不拖慢首字响应；后台写链路独立运行不受影响。
    intakeRight: 同步降级 · 不阻塞主链路
    gaugeSub: 800 ms 硬超时截断 · 主对话零卡顿
    badge: FAIL-OPEN
    items:
      - note: 发请求前执行 · 硬超时 800 ms
        type: phase
        symbol: ↓
        title: SYNC · 同步召回路径
      - status: 超时熔断
        meta: jev-latest · timeout 800ms
        num: "01"
        state: err
        name: Jev 同步相关性召回
        type: station
        metric: › 800 ms
        detail: 上游检索超过 800 ms 硬超时，立即取消等待
      - status: 降级直通
        meta: append-only 末尾
        num: "02"
        state: warn
        name: Fail-Open 降级放行
        type: station
        metric: 0 tok 注入
        detail: 跳过本次记忆注入，主模型直接用当前上下文正常回复
      - note: 回复发出后后台执行 · 与同步路径隔离
        type: phase
        symbol: ⚡
        title: ASYNC · 异步 5 步写管线
      - status: 拦截 NOOP
        meta: jev-latest · 独立后台任务
        num: "03"
        state: warn
        name: Jev 记忆价值与特征分类
        type: station
        metric: score 0.18
        detail: 独立后台执行，单纯提问无需写入新记忆
      - tag: ASYNC ISOLATED
        type: gate
        text: 异步写链路独立隔离 · 本轮无新事实，Jev 拦截退出
        symbol: ×
        revealAfterStation: 2
        tone: warn
      - status: 已跳过
        meta: existing pool
        num: "04"
        state: skip
        name: 载入主体全部可见记忆
        type: station
        metric: —
        detail: 未触发
      - status: 已跳过
        meta: deepseek-flash · thinking off
        num: "05"
        state: skip
        name: 无工具 LLM Operator
        type: station
        metric: 0 tok
        detail: 未触发
      - status: 已跳过
        meta: parseOps + Postgres
        num: "06"
        state: skip
        name: 代码双重校验与落库
        type: station
        metric: 0 write
        detail: 未触发
    tone: err
---
::

