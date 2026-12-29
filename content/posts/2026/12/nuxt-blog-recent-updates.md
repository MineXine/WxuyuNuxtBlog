---
title: 给博客做了五项更新，接下来准备写什么
description: 最近用 Agent 给博客做了一轮优化和功能补充，首屏 LCP 从 1316ms 降到 284ms，图片统一走 IPX，内容预渲染崩溃修好了，评论区换成 Artalk，主题升到 V3.8.1，小说 Wiki 也加了二级筛选。
date: 2026-12-26 23:05:00
updated: 2026-12-28 23:13:00
image:
categories: [站点魔改]
tags: ['Nuxt', '站点更新', 'IPX', 'Artalk']
type: tech
references:
  - title: Nuxt Image 文档的构建期图片优化
    link: https://nuxt.com/docs/4.x/getting-started/images
  - title: Nuxt 性能指南的 NuxtLink 预取说明
    link: https://nuxt.com/docs/3.x/guide/best-practices/performance
  - title: web.dev 的优化 LCP 指南
    link: https://web.dev/articles/optimize-lcp
  - title: Chrome 的图片优先级指南
    link: https://developer.chrome.com/docs/modern-web-guidance/guides/performance/optimize-image-priority
  - title: web.dev 的布局抖动说明
    link: https://web.dev/articles/avoid-large-complex-layouts-and-layout-thrashing
  - title: Artalk 界面配置文档
    link: https://artalk.js.org/guide/frontend/config.html
  - title: qingyu-org/Comments 仓库文档
    link: https://github.com/qingyu-org/Comments
  - title: Nuxt Content 集合定义文档
    link: https://content.nuxt.com/docs/collections/define
---

最近我用 Agent 给博客做了一轮优化和功能补充。目标有两个，按 Lighthouse 的规则把稳定性补起来，以及把站点维护和之后的内容创作分开管理。

这轮更新主要有五项。

1. **首页 LCP 加载**。首页轮播图和首篇文章封面从懒加载改成优先加载，挂载时的强制重排也修了，首屏不会因为布局读取闪一下。
2. **图片管线**。站内图片统一走 IPX，按组件实际显示宽度生成不同分辨率的图，用不上的尺寸不再下载。
3. **内容结构**。预渲染阶段的崩溃修好了，文章都能正常生成静态页；小说 Wiki 也有了二级筛选，能承载更复杂的展示。
4. **评论区**。Twikoo 换成 Artalk，表情包放在本地，外部依赖少了一个，评论区更稳一些。
5. **主题和文件架构**。主题升到 V3.8.1，依赖复杂度降下来，文件结构重新理过，性能和可维护性都好一些。

更新完，博客的定位也挪了一点。以前这里主要发技术文章，更新不多；后面准备把内容创作、站点优化和项目记录混在一起写，更新会更勤，选题范围也会更宽，不再局限于现有的这些内容。这一轮先把站点底子弄稳，下面逐项说改了什么。

下文按改动性质分成三组。优化包括首页 LCP、图片管线和主题文件结构；功能新增包括 Artalk 评论区与小说 Wiki 二级筛选；修复问题落在内容预渲染崩溃上。首屏那次强制重排修复放在 LCP 优化里一起讲。

这几项更新的依据来自 Lighthouse 报告、官方文档和仓库里的约定。先把五个落点的触发点和方案来源放进一张图里，再逐段拆原理。

::mind-map
---
title: 这五项更新的落点与方案来源
description: Lighthouse 报告指出方向，官方文档与仓库约定给出做法
columns: 1
blob:
  group: 优化落点（按上文顺序）
  detailLabel: 方案来源与对应做法
  flowDown: 对照方案
  flowUp: 回到实现
  nodes:
    - label: 首页 LCP
      desc: 首屏关键图更早到
      children:
        - label: Lighthouse LCP 审计
          desc: 首屏大图不懒加载，提高抓取优先级
        - label: Nuxt 性能指南与 rAF
          desc: 预取改 interaction，布局读取收进 requestAnimationFrame
    - label: 图片管线 IPX
      desc: 按实测尺寸生成静态变体
      children:
        - label: Lighthouse 图片尺寸审计
          desc: 200px 封面不再下载整张原图
        - label: Nuxt Image 构建期出图
          desc: ipxStatic 生成 1x、1.5x、2x 静态变体
    - label: 内容结构
      desc: 预渲染兜底与 Wiki 二级筛选
      children:
        - label: Nuxt Content 集合默认值
          desc: description 默认空字符串，避开 minimark 序列化崩溃
        - label: 内容结构需求与 novel 文档
          desc: Schema 增加 kind、world、frame，Wiki 分成世界观与角色
    - label: 评论区 Artalk
      desc: 客户端进产物，表情放本地
      children:
        - label: qingyu-org/Comments 文档
          desc: 按其接入方式把 Twikoo 组件重写为 Artalk
        - label: Artalk 界面配置说明
          desc: 本地 emoticons 配合 preferRemoteConf 关闭远程覆盖
    - label: 主题和文件架构
      desc: Clarity V3.8.1 升级与目录整理
      children:
        - label: Clarity 上游更新
          desc: 升到 V3.8.1，取消老旧组件并归置自定义组件
        - label: 迁移说明 MIGRATION.md
          desc: 原生 CSS 迁移、Sass 与 Stylelint 变动写在仓库根
---
::

##  整体优化
###  首页先让该快的图快起来

本地跑 Lighthouse，首页 LCP 是 1316ms。看那次加载的请求，拖慢首屏的有三处。首页第一张轮播图就是 LCP 元素，却挂着 `loading="lazy"`；NuxtLink 默认在链接进入视口时预取，首屏一次拉了 15 个 `_payload.json` 和对应的路由 chunk；`useAvoidTransform` 在挂载时同步调 `useElementBounding` 读布局，水合后紧跟着一次强制重排。

修法也分三处。`UtilImg` 加了 `priority` 和 `preload` 两个参数，首页第一张轮播图和第一篇文章封面都标上，图片设成 `eager`、`fetchpriority="high"`，head 里再放一条 preload，其余卡片继续懒加载。NuxtLink 的预取改成悬停或聚焦时才触发，配置里把 `visibility` 关掉、`interaction` 打开。`useAvoidTransform` 重写后，所有 `getBoundingClientRect` 集中收进同一个 `requestAnimationFrame`，挂载、滚动和窗口尺寸变化共用一帧。

改完再测，本地 LCP 从 1316ms 降到 284ms，首屏 payload 预取从 15 个变成 1 个，LoAF 里的强制样式和布局从 22ms 降到 5ms。

| 指标 | 优化前 | 优化后 |
| --- | ---: | ---: |
| LCP | 1316ms | 284ms |
| 首屏 payload 预取 | 15 个 | 1 个 |
| LoAF 强制样式/布局 | 22ms | 5ms |

这些数字是本地不限速跑出来的，换台机器或网络会有波动，方向是清楚的。线上真实网络还没重测，这一项排在后面。

首屏的等待可以拆成三段。LCP 图被 `loading="lazy"` 拖到后面才被发现；NuxtLink 的默认预取在首屏先拉走 15 个 payload 和路由 chunk，与 LCP 图争带宽；水合后同步读布局，又把样式计算和布局重算挤进主线程。给 LCP 图 `eager`、`fetchpriority="high"` 和 preload，是缩短第一段；预取改成悬停或聚焦触发，是给第二段让路；布局读取收进同一个 `requestAnimationFrame`，是让第三段不再反复触发强制布局。

::branch-tree
---
title: 首屏 LCP 的三段等待
description: 从发现 LCP 图到布局绘制，三处改动各缩短一段
blob:
  label: 首屏慢在哪
  nodes:
    - label: LCP 图发现得晚
      tone: blue
      note: 首张轮播图就是 LCP 元素，原本却挂着 loading="lazy"。
      children:
        - label: lazy 推迟请求
          desc: 等图片接近视口才发请求
        - label: priority 加 preload
          desc: eager、fetchpriority="high"，head 里再放一条 preload
    - label: 首屏请求互相争
      tone: purple
      note: NuxtLink 默认在链接可见时预取，首屏一次拉走 15 个 payload 和路由 chunk。
      children:
        - label: visibility 预取
          desc: 链接进入视口就发请求
        - label: interaction 预取
          desc: 悬停或聚焦才触发，首屏预取降到 1 个
    - label: 水合后同步读布局
      tone: green
      note: 挂载时读几何值会触发强制重排，LoAF 里的强制样式布局从 22ms 降到 5ms。
      children:
        - label: useElementBounding
          desc: 同步 getBoundingClientRect 让布局立刻重算
        - label: 收进 requestAnimationFrame
          desc: 挂载、滚动和窗口变化共用一帧
---
::

依据来自 Lighthouse 的 LCP 审计和 Chrome 的图片优先级指南，首屏大图不应懒加载，最多只给一两张图 `fetchpriority="high"`；预取开关出自 Nuxt 性能指南的 `prefetchOn`，布局测量收进 `requestAnimationFrame` 是 web.dev 讲布局抖动时的常规解法。

::pipeline-machine
---
eyebrow: LCP PIPELINE · LOCAL LAB
title: 首屏三步扫描，LCP 图先出发，预取与测量随后让路
footerLeft: LOCAL LAB · 1316MS → 284MS
footerRight: ONLINE RUM · LCP / CLS PENDING
replayLabel: ↻ 重跑首屏
nextLabel: 切换状态
cases:
  - num: "01"
    label: 优化前
    badge: 1316ms
    tone: err
    gaugeMain: 1316ms
    gaugeSub: 首屏 payload 15 个
    intakeLeft:
      - k: LCP 图
        v: loading=lazy
      - k: PREFETCH
        v: visibility
      - k: LAYOUT
        v: 挂载同步读取
    intakeRight: 本地 Lighthouse · 不限速
    summary: LCP 图被懒加载排在后面，NuxtLink 首屏预取 15 个 payload，挂载时同步读布局再触发一次强制重排。
    items:
      - type: station
        num: "01"
        name: LCP 图懒加载
        meta: loading=lazy
        metric: 延迟发现
        state: err
        status: 排队靠后
        detail: 首张轮播图就是 LCP 元素，却要等进入视口才发请求
      - type: station
        num: "02"
        name: NuxtLink 预取
        meta: visibility
        metric: 15 个 payload
        state: err
        status: 争抢首屏带宽
        detail: 链接进入视口就预取，首屏拉走 15 个 _payload.json 与路由 chunk
      - type: station
        num: "03"
        name: 挂载同步测量
        meta: useElementBounding
        metric: LoAF 22ms
        state: err
        status: 强制重排
        detail: 水合后读 getBoundingClientRect，布局在渲染中间被迫重算
      - type: gate
        symbol: "·"
        tag: BEFORE
        tone: err
        revealAfterStation: 2
        text: 三处等待叠加，首屏 LCP 停在 1316ms
  - num: "02"
    label: 优化后
    badge: 284ms
    tone: ok
    gaugeMain: 284ms
    gaugeSub: 首屏 payload 1 个
    intakeLeft:
      - k: LCP 图
        v: priority + preload
      - k: PREFETCH
        v: interaction
      - k: LAYOUT
        v: rAF 合并
    intakeRight: 本地 Lighthouse · 不限速
    summary: 首屏关键图改成 eager 并加 fetchpriority 与 preload，预取挪到交互时触发，布局读取收进同一帧。
    items:
      - type: station
        num: "01"
        name: LCP 图优先
        meta: priority + preload
        metric: eager + high
        state: ok
        status: 提前抓取
        detail: 设成 eager 与 fetchpriority=high，head 中补一条 preload
      - type: station
        num: "02"
        name: 预取改 interaction
        meta: 悬停或聚焦
        metric: 1 个 payload
        state: ok
        status: 首屏让路
        detail: 关掉 visibility 预取，首屏只保留 1 个 payload 请求
      - type: station
        num: "03"
        name: rAF 合并读取
        meta: requestAnimationFrame
        metric: LoAF 5ms
        state: append
        status: 一帧批量测量
        detail: 挂载、滚动和窗口变化共用一帧，不再挤进渲染和样式计算中间
      - type: gate
        symbol: "·"
        tag: AFTER
        tone: ok
        revealAfterStation: 2
        text: 本地不限速测得 LCP 284ms、payload 1 个、LoAF 22ms → 5ms
---
::

### 图片只生成实际用得上的尺寸

之前站内图片走 `wsrv.nl` 远程缩放，构建期拿不到变体。这轮换回 Nuxt Image 的 `ipxStatic`，生产环境把 `_ipx` 产物留在静态目录里，开发环境用 `ipx`；格式出 `avif` 和 `webp`，密度按 `[1, 1.5, 2]` 出三档。

`UtilImg` 内部改成输出 `NuxtImg`。外链头像和镜像图回退到原图，站内图走 `/_ipx/...`。组件之前还会把裸的 `sizes="28vw"` 交给 IPX，算出 `0w` 的 srcset，这个写法去掉了。现在每个组件按传入的 `displayWidth` 出图，宽度是拿浏览器量了各组件实际渲染宽度再填的，没有照设计稿估。

| 组件 | 实测宽度 | 新档位 |
| --- | ---: | --- |
| 首页轮播封面 | 200px | 200 / 300 / 400 |
| 文章卡片封面 | 318px | 320 / 480 / 640 |
| 装备页大图 | 348px | 348 / 522 / 696 |
| 小说封面 | 104px | 104 |
| 友链横幅 | 732px | 732 |

一轮构建下来，静态目录里有 237 个 `_ipx` 变体。页面里基本看不到直连 `/image/...` 的原图，只有 SEO 用的 `og:image` 还留着原始地址。200px 的轮播封面不会再下载一张 480px 的图，静态部署的好处也还在。

浏览器拿到 `<img>` 时先看 `src`，没有候选描述就按原始文件下载；CSS 把卡片限制在 200px 宽只改变排版，不会减少字节。`srcset` 用 `1x`、`1.5x`、`2x` 密度描述符列出多个候选，浏览器再按设备像素比选一档。IPX 把这些候选放到构建期生成，`pnpm generate` 时写进 `_ipx`，运行时不用再起缩放服务；`displayWidth` 来自浏览器实测，档位才贴近卡片实际尺寸。外链图和 `og:image` 不参与这条管线，前者读不到，后者要留给社交抓取原始地址。

::branch-tree
---
title: 一张 200px 封面怎么少下载
description: CSS 宽度决定排版，srcset 与构建期变体决定实际下载哪一档
blob:
  label: 图片按需下发
  nodes:
    - label: 问题在下载，不在显示
      tone: blue
      note: 图片放在 200px 的卡片里，原图仍按自身尺寸完整下载再缩放。
      children:
        - label: 浏览器只认 src
          desc: 没有候选描述时直接请求原始文件
        - label: 解码和传输按原图算
          desc: 大图占带宽，也占解码与内存
    - label: srcset 把选择交给浏览器
      tone: purple
      note: 1x、1.5x、2x 对应不同设备像素比，浏览器按当前屏挑最接近的一档。
      children:
        - label: 构建期生成变体
          desc: ipxStatic 在 pnpm generate 时写入 _ipx
        - label: 组件给实测宽度
          desc: displayWidth 来自浏览器测量，不按设计稿估
        - label: 输出密度描述符
          desc: 页面拿到 1x、1.5x、2x 三个候选地址
    - label: 图片管线的边界
      tone: green
      note: 外链图 IPX 读不到，保留原图；SEO 继续用原始绝对地址。
      children:
        - label: 外链和镜像图回退
          desc: 头像、友链图标直接走原生 img
        - label: 裸 sizes 不再使用
          desc: 旧写法会算出 0w srcset，已去掉
---
::

方案来自两处现成依据。Lighthouse 的图片尺寸审计要求按实际显示尺寸交付图片，Nuxt Image 文档写明 `nuxt generate` 会在构建期完成图片优化。仓库里的 `docs/10-images.md` 记下了 `ipxStatic`、运行时 `ipx`、`wsrv` 和 Vercel Image 之间的取舍，这次照着那份记录落回代码。

::pipeline-machine
---
eyebrow: IMAGE PIPELINE · BUILD TIME
title: 封面按 displayWidth 分流，构建期出三档，浏览器只下一档
footerLeft: IPXSTATIC · PNPM GENERATE
footerRight: DENSITIES 1X / 1.5X / 2X · 237 VARIANTS
replayLabel: ↻ 重跑出图
nextLabel: 切换状态
cases:
  - num: "01"
    label: 构建期出图
    badge: 1x/1.5x/2x
    tone: ok
    gaugeMain: 237 个变体
    gaugeSub: 静态 _ipx 目录
    intakeLeft:
      - k: SOURCE
        v: public/image
      - k: WIDTH
        v: displayWidth 实测
      - k: PROVIDER
        v: ipxStatic
    intakeRight: pnpm generate 生产构建
    summary: 组件报出 1x 实际宽度，构建期按 1x、1.5x、2x 生成三档，浏览器按设备像素比只取一档。
    items:
      - type: station
        num: "01"
        name: 原图留在 public
        meta: 源文件
        metric: 原始尺寸
        state: op
        status: 等待构建
        detail: 图片继续放 public/image，构建时由 IPX 读取并生成候选
      - type: station
        num: "02"
        name: displayWidth 实测
        meta: 浏览器测量
        metric: 200px 起
        state: ok
        status: 声明显示宽度
        detail: 首页轮播 200px、文章卡片 318px、装备页 348px，不按设计稿估
      - type: station
        num: "03"
        name: ipxStatic 生成
        meta: pnpm generate
        metric: 三档变体
        state: ok
        status: 写出 _ipx
        detail: 1x、1.5x、2x 文件在构建期写入静态目录
      - type: gate
        symbol: "·"
        tag: DEPLOY
        tone: ok
        revealAfterStation: 2
        text: 部署时必须原样保留 dist/_ipx，不能被清理脚本删掉
      - type: station
        num: "04"
        name: 浏览器取一档
        meta: srcset 密度描述符
        metric: 200 / 300 / 400
        state: append
        status: 按像素比选择
        detail: 普通屏取 1x，1.5 倍屏或 2 倍屏取更高档，200px 封面不再下 480px 图
  - num: "02"
    label: 例外与边界
    badge: 原图直出
    tone: warn
    gaugeMain: 2 类图片
    gaugeSub: 外链 + og:image
    intakeLeft:
      - k: EXTERNAL
        v: 外链头像 / 镜像图
      - k: SEO
        v: og:image
      - k: LEGACY
        v: 裸 sizes 已移除
    intakeRight: 走原生 img 回退
    summary: 外链图和 SEO 原图不参与 IPX；旧的裸 sizes 写法会产出 0w srcset，已经删掉。
    items:
      - type: station
        num: "01"
        name: 外链与镜像图
        meta: 跨域源
        metric: 回退原图
        state: skip
        status: 绕过 IPX
        detail: 头像和友链图标直接走原生 img，不生成变体
      - type: station
        num: "02"
        name: og:image
        meta: SEO 元信息
        metric: 原始地址
        state: warn
        status: 保留绝对路径
        detail: 社交分享继续使用原始绝对地址，不参与缩略图
      - type: station
        num: "03"
        name: 裸 sizes 已删除
        meta: 历史写法
        metric: 0w → 移除
        state: skip
        status: 不再下发
        detail: sizes=28vw 曾被 @nuxt/image 解析成 0w srcset，现在只走 displayWidth 与密度描述符
---
::

### 主题升到 V3.8.1，文件结构也理过了

主题升到 V3.8.1，文件结构重新理过，依赖比之前简单。页面上看不出多大动静，后面改起来牵扯少了。

主题升级的变动主要在依赖和目录。Clarity 从 3.8.0 起做原生 CSS 迁移，不再默认提供 Sass 和 Stylelint，升级到 V3.8.1 时要先按 `MIGRATION.md` 处理；V3.8.1 又取消老旧组件，把自定义组件的位置重新归置，依赖比之前简单。页面上看不到变化，收益在维护端。

::branch-tree
---
title: 主题升级和文件结构调整改了什么
description: 版本、迁移约束与目录收拢三条线一起影响维护成本
blob:
  label: Clarity V3.8.1
  nodes:
    - label: 上游版本变化
      tone: blue
      note: Clarity 升到 V3.8.1，页面看不出变化，改动集中在组件与目录。
      children:
        - label: 取消老旧组件
          desc: 上游 V3.8.1 清理掉不再使用的旧组件
        - label: 自定义组件归位
          desc: 组件文件存放位置按当前结构重新整理
        - label: 文件结构整理
          desc: 目录重新理过，后续改功能牵扯更少
    - label: 样式迁移约束
      tone: purple
      note: 仓库从 3.8.0 起做原生 CSS 迁移，Sass 和 Stylelint 不再默认提供，先看迁移说明。
      children:
        - label: 原生 CSS
          desc: 3.8.0 迁移包含破坏性更改，不再默认提供 Sass
        - label: MIGRATION.md
          desc: 仓库根记录迁移步骤和保留 SCSS 的过渡方案
        - label: 依赖复杂度
          desc: 主题依赖收敛，项目依赖比之前简单
    - label: 维护端收益
      tone: green
      note: 站点维护和内容创作分开管理，性能与可维护性的收益落在维护端。
      children:
        - label: 页面无感
          desc: 页面上没有明显变化，改代码时牵扯少了
        - label: 后续功能
          desc: 组件和目录收拢后，加功能少碰旧结构
        - label: 创作分开
          desc: 站点维护与内容更新各走各的节奏
---
::

这部分依据来自 Clarity 主题上游的 V3.8.1 更新，仓库根目录的 `README.md` 和 `MIGRATION.md` 记录了原生 CSS 迁移、Sass 与 Stylelint 的变动。

::pipeline-machine
---
eyebrow: THEME PIPELINE · CLARITY V3.8.1
title: 主题与文件结构扫描，版本升级带动依赖和目录收敛
footerLeft: CLARITY V3.8.1 · MIGRATION
footerRight: DEPS SIMPLER · FILES REORGANIZED
replayLabel: ↻ 重跑升级
nextLabel: 切换案例
cases:
  - num: "01"
    label: 主题升级
    badge: V3.8.1
    tone: op
    gaugeMain: V3.8.1
    gaugeSub: Clarity 上游更新
    intakeLeft:
      - k: THEME
        v: Clarity
      - k: VERSION
        v: 3.8.1
      - k: MIGRATION
        v: 原生 CSS
    intakeRight: 页面无明显变化
    summary: 主题升到 V3.8.1，取消老旧组件并重新归置自定义组件，文件结构一起理过。
    items:
      - type: station
        num: "01"
        name: Clarity 上游升级
        meta: 主题版本
        metric: V3.8.1
        state: op
        status: 升级到位
        detail: 主题升到 V3.8.1，老旧组件取消
      - type: station
        num: "02"
        name: 原生 CSS 迁移
        meta: MIGRATION.md
        metric: 无默认 Sass
        state: ok
        status: 按迁移说明处理
        detail: 3.8.0 起不再默认提供 Sass 和 Stylelint
      - type: station
        num: "03"
        name: 自定义组件归位
        meta: 文件结构
        metric: 重新整理
        state: ok
        status: 存放位置收敛
        detail: 取消老旧组件，自定义组件文件位置重新归置
      - type: gate
        symbol: "·"
        tag: CHECK
        tone: ok
        revealAfterStation: 2
        text: 页面上看不出多大动静，后面改功能时牵扯少了
  - num: "02"
    label: 依赖与维护
    badge: 更简单
    tone: ok
    gaugeMain: 更简单
    gaugeSub: 依赖与文件结构
    intakeLeft:
      - k: DEPS
        v: 依赖简化
      - k: FILES
        v: 重新理过
      - k: FLOW
        v: 维护与创作分开
    intakeRight: 维护端收益
    summary: 依赖比之前简单，文件结构整理完毕，性能与可维护性都好一些；站点维护和内容创作分开管理。
    items:
      - type: station
        num: "01"
        name: 依赖简化
        meta: 依赖复杂度
        metric: 比之前简单
        state: ok
        status: 收敛
        detail: 主题依赖复杂度降下来
      - type: station
        num: "02"
        name: 文件结构整理
        meta: 目录与组件
        metric: 重新理过
        state: ok
        status: 结构更清楚
        detail: 文件结构重新整理，后续改功能牵扯少
      - type: station
        num: "03"
        name: 维护与创作分开
        meta: 工作方式
        metric: 分别管理
        state: append
        status: 节奏分开
        detail: 站点维护和内容创作分开管理，整体性能和可维护性更好
      - type: gate
        symbol: "·"
        tag: CONTINUE
        tone: ok
        revealAfterStation: 2
        text: 后续加功能继续按这套结构走
---
::

## 功能新增
### 评论区换成 Artalk

原来的 Twikoo 靠 CDN 脚本加载，服务也放在外面。这次照 `qingyu-org/Comments` 仓库的文档把组件重写成 Artalk。Twikoo 的 CDN 脚本删了，装上 npm 包 `artalk`，引入 `artalk/Artalk.css`，用 `Artalk.init` 初始化，传的有 `pageKey`、`pageTitle`、`server`、`site`、`locale`、`darkMode` 和 `imgLazyLoad`。路由切换会重新初始化，主题变化同步 `darkMode`，组件卸载时销毁实例，评论图片接进了站内灯箱。

表情包直接放在本地。`public/emoji/artalk/local.json` 里有 3 组，微信 109 张、狐妖小红娘 10 张、颜文字 8 条。初始化时引用这份清单，同时设 `preferRemoteConf: false`，控制中心的远程配置盖不掉本地这份，静态部署也少一个外部依赖。侧栏的最近评论通过 `/api/recent-comments` 代理 Artalk，SSG 下这个接口在构建期落成静态 JSON。

Twikoo 原来有两处靠站外，客户端脚本走 CDN，服务也放在外面。浏览器得先跨域取回脚本和样式，再初始化评论框；CDN 慢一拍或者被网络拦掉，评论框就出不来。换到 Artalk 后，客户端从 npm 包进构建产物，随静态站点一起发布，表情清单放在同源的 `public/emoji/artalk/local.json`。`preferRemoteConf: false` 让 `Artalk.init` 传入的本地清单优先，远程控制中心改不动它；单页应用切换文章时重新初始化，卸载时销毁实例，免得一个页面留下多份评论框监听。

::branch-tree
---
title: 评论区换掉的是哪几层依赖
description: 客户端、表情包和配置优先级分别从哪来
blob:
  label: 从 Twikoo 到 Artalk
  nodes:
    - label: 原来的外部加载
      tone: blue
      note: Twikoo 的脚本在 CDN 上，服务也放在外面，脚本慢一步评论框就出不来。
      children:
        - label: CDN 脚本
          desc: 浏览器先跨域取 JS 和 CSS，再初始化评论框
        - label: 站外服务
          desc: 评论数据与接口不在静态构建产物里
    - label: 搬回站内的部分
      tone: purple
      note: 客户端包和表情清单都进了仓库，跟随静态站点一起部署。
      children:
        - label: npm 包 artalk
          desc: 引入 Artalk.css，用 Artalk.init 初始化
        - label: 本地表情
          desc: local.json 同源读取，微信 109 张、狐妖 10 张、颜文字 8 条
        - label: 组件生命周期
          desc: 路由切换重初始化，卸载时销毁实例
    - label: 留在站外的接口
      tone: green
      note: 评论接口仍走 Artalk 服务，表情配置不再被远程控制中心覆盖。
      children:
        - label: preferRemoteConf 关闭
          desc: Artalk.init 传入的本地配置优先
        - label: 最近评论代理
          desc: /api/recent-comments 在构建期生成静态 JSON
---
::

接入方式和参数来自 `qingyu-org/Comments` 仓库的前端说明以及 Artalk 的界面配置文档。前者是清羽维护的 Artalk 分支，后者是上游客户端文档，两边对 `emoticons` 和配置优先级的描述一致。

::pipeline-machine
---
eyebrow: COMMENTS PIPELINE · LOCAL FIRST
title: 评论框加载扫描，从跨域脚本到本地客户端与表情清单
footerLeft: ARTALK · LOCAL EMOJI · LIFECYCLE
footerRight: EMOTICONS 109 + 10 + 8
replayLabel: ↻ 重跑加载
nextLabel: 切换方案
cases:
  - num: "01"
    label: Twikoo 旧方案
    badge: 外部依赖
    tone: warn
    gaugeMain: 2 处站外
    gaugeSub: CDN 脚本 + 站外服务
    intakeLeft:
      - k: CLIENT
        v: CDN 脚本
      - k: SERVICE
        v: 站外维护
      - k: RUNTIME
        v: 运行时加载
    intakeRight: 浏览器跨域取脚本
    summary: 客户端脚本走 CDN，评论服务维护在站外，任一环慢一步或被拦，评论框都可能出不来。
    items:
      - type: station
        num: "01"
        name: CDN 脚本
        meta: 跨域加载
        metric: JS + CSS
        state: err
        status: 先去第三方域名
        detail: Twikoo 靠 CDN 脚本加载，脚本慢或被拦评论框就不出现
      - type: station
        num: "02"
        name: 站外服务
        meta: 评论接口
        metric: 外部服务
        state: warn
        status: 维护在站外
        detail: 评论服务不在站点构建产物里，可用性跟着站外走
      - type: gate
        symbol: "·"
        tag: RISK
        tone: err
        revealAfterStation: 0
        text: 脚本请求延迟或失败时，评论框初始化被卡住
  - num: "02"
    label: Artalk 新方案
    badge: 少一个 CDN
    tone: ok
    gaugeMain: npm 客户端
    gaugeSub: 本地表情 + 生命周期
    intakeLeft:
      - k: CLIENT
        v: npm artalk
      - k: EMOJI
        v: local.json
      - k: REMOTE
        v: preferRemoteConf 关闭
    intakeRight: 随静态站一起发布
    summary: 客户端包进构建产物，表情清单同源读取，初始化参数优先于远程配置。
    items:
      - type: station
        num: "01"
        name: npm 包 artalk
        meta: 构建产物
        metric: Artalk.js + CSS
        state: ok
        status: 随站点发布
        detail: 删掉 Twikoo CDN 脚本，引入 artalk 包和 Artalk.css
      - type: station
        num: "02"
        name: Artalk.init
        meta: 路由切换时重建
        metric: 生命周期
        state: op
        status: 初始化与销毁
        detail: 传入 pageKey、pageTitle、server 等参数，主题变化同步 darkMode，卸载时销毁实例
      - type: station
        num: "03"
        name: 本地表情清单
        meta: local.json
        metric: 3 组 127 条
        state: ok
        status: 同源读取
        detail: 微信 109 张、狐妖小红娘 10 张、颜文字 8 条
      - type: station
        num: "04"
        name: preferRemoteConf 关闭
        meta: 配置优先级
        metric: 本地优先
        state: append
        status: 远程配置盖不掉
        detail: 控制中心的表情配置无法覆盖 Artalk.init 传入的本地清单
      - type: gate
        symbol: "·"
        tag: CHECK
        tone: ok
        revealAfterStation: 3
        text: 评论服务接口仍走 Artalk，侧栏最近评论由 /api/recent-comments 代理并在构建期生成静态 JSON
---
::

### 小说 Wiki 的二级筛选

小说 Wiki 原来按章节分区一路往下排，条目一多就不好找。现在拆成世界观和角色两个二级栏目，各自三列两排，超过五条时最后一格显示「更多」。角色栏会聚合当前小说所有 wiki 分区里的角色条目，卡片上有卡牌外框、角色图、名字和所属世界或分区。Schema 加了 `kind`、`world`、`frame` 三个可选字段，`image` 继续当角色图用。以后加角色只在 frontmatter 里写 `kind: character`，组件不用改。角色图目前是本地 SVG 占位，素材放在 `public/image/PageImageAssets/wiki/` 下，以后换真图就行，卡片结构不动。

这部分靠数据组织。`kind` 区分角色和世界观，`world`、`frame` 补充展示字段且都可选；页面按 `kind` 把当前小说所有 wiki 分区里的角色聚到角色栏，三列两排最多放五张卡，超过五条时最后一格换成「更多」，页面高度不会随条目数量一直涨。卡牌外框、角色图、名字和所属分区都来自 frontmatter 和本地素材，换真图只改文件，不碰卡片结构。

::branch-tree
---
title: Wiki 二级筛选靠哪些字段撑起来
description: 从 frontmatter 到卡片网格，一条数据只回答一件事
blob:
  label: 小说 Wiki 的二级筛选
  nodes:
    - label: 数据入口在 frontmatter
      tone: blue
      note: 旧条目不需要补字段，新角色在 frontmatter 写上 kind 就能进对应栏目。
      children:
        - label: kind
          desc: character 归角色，worldview 归世界观
        - label: world 与 frame
          desc: 记录所属世界与卡牌外框，都可选
        - label: image
          desc: 继续当角色图用，素材放在本地 wiki 目录
    - label: 页面只做聚合和分组
      tone: purple
      note: 角色栏把当前小说所有 wiki 分区里的角色条目聚到一起，不要求按章存放。
      children:
        - label: 世界观栏
          desc: 按 wiki 分区保留原有层级
        - label: 角色栏
          desc: 聚合所有分区的 character 条目
        - label: 卡片信息
          desc: 外框、角色图、角色名与所属世界或分区
    - label: 展示上限固定为 3 列 2 排
      tone: green
      note: 超过五条时最后一格换成「更多」，条目再多也不会把页面无限拉长。
      children:
        - label: 六个格子
          desc: 三列两排，正常显示五张角色卡
        - label: 更多入口
          desc: 第六条起收进最后一格
---
::

Wiki 部分与 Lighthouse 无关，来源是内容结构需求，Schema 字段与 novel 目录约定写在仓库的 `docs/11-novel-system.md` 里，校验交给 Nuxt Content 的集合定义。

::pipeline-machine
---
eyebrow: WIKI PIPELINE · NOVEL SCHEMA
title: 一条 Wiki 条目怎样进入世界观栏或角色栏
footerLeft: NOVEL · KIND / WORLD / FRAME
footerRight: GRID 3 × 2 · MORE AFTER 5
replayLabel: ↻ 重跑筛选
nextLabel: 切换条目
cases:
  - num: "01"
    label: 世界观条目
    badge: worldview
    tone: op
    gaugeMain: 世界观栏
    gaugeSub: 按 wiki 分区保留层级
    intakeLeft:
      - k: KIND
        v: worldview
      - k: LAYOUT
        v: 分区条目
      - k: SCHEMA
        v: 可选字段
    intakeRight: 旧条目缺省也能展示
    summary: 世界观条目按原有 wiki 分区进入世界观栏，kind、world、frame 都可选，旧 markdown 不用补字段。
    items:
      - type: station
        num: "01"
        name: frontmatter 声明
        meta: markdown 条目
        metric: kind=worldview
        state: op
        status: 声明类型
        detail: 新条目在 frontmatter 标上 kind，不标时按原有目录展示
      - type: station
        num: "02"
        name: Schema 校验
        meta: Nuxt Content
        metric: 可选字段
        state: ok
        status: 构建期通过
        detail: kind、world、frame 都设为可选，旧条目不需要批量改数据
      - type: station
        num: "03"
        name: 世界观栏
        meta: 二级筛选
        metric: 按分区保留
        state: ok
        status: 保持现有层级
        detail: wiki 分区沿用原有章节结构，世界观条目按分区列出
  - num: "02"
    label: 角色条目
    badge: character
    tone: ok
    gaugeMain: 角色栏
    gaugeSub: 聚合当前小说所有分区
    intakeLeft:
      - k: KIND
        v: character
      - k: IMAGE
        v: 角色图
      - k: FRAME
        v: 卡牌外框
    intakeRight: 3 列 2 排 · 第 6 条起收起
    summary: 角色条目从所有 wiki 分区聚合，按 3 列 2 排展示，超过五条时最后一格换成「更多」。
    items:
      - type: station
        num: "01"
        name: frontmatter 声明
        meta: markdown 条目
        metric: kind=character
        state: op
        status: 标记成角色
        detail: 以后加角色只写 kind，组件不用改；image 继续当角色图用
      - type: station
        num: "02"
        name: 跨分区聚合
        meta: 当前小说全部 wiki 分区
        metric: 角色条目
        state: ok
        status: 汇入角色栏
        detail: 不用把角色条目挪到同一个目录，分散在各分区也能聚到一起
      - type: station
        num: "03"
        name: 卡片渲染
        meta: 3 列 2 排
        metric: 5 张 + 更多
        state: append
        status: 外框包裹角色图
        detail: 显示卡牌外框、角色图、角色名与所属世界或分区，超过五条时最后一格换成更多
      - type: gate
        symbol: "·"
        tag: LOCAL ASSETS
        tone: ok
        revealAfterStation: 2
        text: 外框与角色图占位都放在 public/image/PageImageAssets/wiki/，换真图只改文件
---
::

## 修复问题  
### 内容预渲染不再崩

预渲染阶段原来卡着一个崩溃，来自 raw markdown 路由。文章缺 `description` 时，Nuxt Content 会在开头插一个空 blockquote，minimark 序列化到那里读到 `undefined`，整页就挂。站里没写 description 的文章不少，一篇篇补不现实，最后在 `content.config.ts` 给 `description` 加了空字符串默认值，序列化能过，原文章不用动。

原理在数据默认值。raw markdown 路由要序列化文章，缺 `description` 时空 blockquote 被插到开头，minimark 读到 `undefined` 中断；在 Schema 层把默认值设成空字符串，字段在进入序列化前就补齐，现有文章的 frontmatter 一个字都不用改。

::branch-tree
---
title: 预渲染崩溃的来路与兜底位置
description: 缺 description 时在哪一步崩，为什么改 Schema 就能兜住
blob:
  label: raw markdown 预渲染
  nodes:
    - label: 崩溃发生在序列化
      tone: blue
      note: 缺 description 的文章不少，逐篇补 frontmatter 不现实。
      children:
        - label: raw markdown 路由
          desc: 预渲染要读取文章并生成静态页
        - label: 空 blockquote
          desc: 缺 description 时开头被插入空块
        - label: minimark 读 undefined
          desc: 序列化到空块读到 undefined，整页挂掉
    - label: 兜底放在 Schema
      tone: purple
      note: 在 content.config.ts 给 description 设空字符串默认值，不改任何文章。
      children:
        - label: description 默认值
          desc: z.string().default('') 写在集合 Schema
        - label: 进序列化前补齐
          desc: 空字符串能正常通过 minimark
        - label: 旧文章零改动
          desc: 不用一篇篇补 frontmatter
    - label: 修复后的边界
      tone: green
      note: 页面逻辑没有改动，只是给缺省数据补了默认值，所有内容恢复正常预渲染。
      children:
        - label: 预渲染恢复
          desc: raw markdown 路由不再中断整页生成
        - label: 静态页正常
          desc: 内容都能进构建产物
        - label: 页面不变
          desc: description 仍为空，不改变现有展示
---
::

来源是 Nuxt Content 集合定义的默认值用法，崩溃点是 minimark 对空 blockquote 的序列化；仓库在 `content.config.ts` 把 `description` 从可选改成空字符串默认值。

::pipeline-machine
---
eyebrow: FIX PIPELINE · PRERENDER
title: raw markdown 预渲染扫描，默认值补齐后序列化通过
footerLeft: PRERENDER · SCHEMA DEFAULT · MINIMARK
footerRight: DESCRIPTION DEFAULT · RAW ROUTE FIXED
replayLabel: ↻ 重跑修复
nextLabel: 切换状态
cases:
  - num: "01"
    label: 修复前
    badge: 整页崩
    tone: err
    gaugeMain: 崩溃
    gaugeSub: 缺 description 的文章
    intakeLeft:
      - k: ROUTE
        v: raw markdown
      - k: FIELD
        v: description 缺失
      - k: PARSER
        v: minimark
    intakeRight: 预渲染阶段
    summary: 文章缺 description 时，raw markdown 路由插入空 blockquote，minimark 序列化到这一块读到 undefined，整页就挂。
    items:
      - type: station
        num: "01"
        name: raw markdown 路由
        meta: 文章路由
        metric: 缺 description
        state: err
        status: 读取文章
        detail: Nuxt Content 提供的 raw markdown 路由在预渲染时读取文章
      - type: station
        num: "02"
        name: 空 blockquote
        meta: 缺省内容
        metric: 空块
        state: err
        status: 插入开头
        detail: 没写 description 时，开头会多出一个空 blockquote
      - type: station
        num: "03"
        name: minimark 序列化
        meta: stringify.mjs
        metric: undefined
        state: err
        status: 整页崩
        detail: 序列化到空块读到 undefined，预渲染中断
      - type: gate
        symbol: "·"
        tag: CRASH
        tone: err
        revealAfterStation: 2
        text: 站里没写 description 的文章不少，逐篇补不现实
  - num: "02"
    label: 修复后
    badge: 正常生成
    tone: ok
    gaugeMain: 通过
    gaugeSub: 内容都能生成静态页
    intakeLeft:
      - k: SCHEMA
        v: content.config.ts
      - k: DEFAULT
        v: 空字符串
      - k: PARSER
        v: minimark
    intakeRight: 构建期静态生成
    summary: description 有了空字符串默认值，序列化正常，缺 description 的文章也能照常生成静态页。
    items:
      - type: station
        num: "01"
        name: 默认值兜底
        meta: content.config.ts
        metric: 空字符串
        state: op
        status: 进序列化前补齐
        detail: description 设为空字符串默认值，原文章不用改
      - type: station
        num: "02"
        name: 预渲染通过
        meta: minimark
        metric: 序列化正常
        state: ok
        status: 不再崩
        detail: 空字符串能正常过 minimark，整站内容都能预渲染
      - type: station
        num: "03"
        name: 静态页生成
        meta: pnpm generate
        metric: 正常产出
        state: append
        status: 页面不变
        detail: 内容进入构建产物，页面展示逻辑不受影响
      - type: gate
        symbol: "·"
        tag: OK
        tone: ok
        revealAfterStation: 2
        text: 修复落在 Schema 默认值，原文章不用逐篇补字段
---
::

## 现在到哪一步

性能优化那次提交里，`pnpm generate` 跑通，exit 0，ESLint 也过了。Wiki 二级筛选改完过了 ESLint，提交推送也做了。完整 `pnpm generate` 这次没在本地跑完，沙箱不给清缓存目录，最后以 Vercel 的构建结果为准。

后面还排着几件事。首屏字体子集能再收一收，角色占位图换成真素材，评论接口的缓存策略现在比较粗，线上真实网络下的 LCP 和 CLS 也要重测。站点维护和内容创作分开以后，这些可以按自己的节奏慢慢来。

::pipeline-machine
---
eyebrow: STATUS PIPELINE · CHECK → NEXT
title: 验收与待办扫描，已跑通的站保持通过，未测的留在下一步
footerLeft: BUILD · ESLINT · VERCEL
footerRight: NEXT · FONT / ART / CACHE / RUM
replayLabel: ↻ 重跑验收
nextLabel: 切换清单
cases:
  - num: "01"
    label: 已跑通
    badge: exit 0
    tone: ok
    gaugeMain: exit 0
    gaugeSub: 本地完整 generate 未跑完
    intakeLeft:
      - k: GENERATE
        v: exit 0
      - k: ESLINT
        v: 通过
      - k: VERIFY
        v: Vercel 构建
    intakeRight: 性能优化提交 + Wiki 改动
    summary: 性能优化提交的 pnpm generate 跑通且 ESLint 通过，Wiki 二级筛选也过了 ESLint 并推送；本地完整 generate 受沙箱限制，以 Vercel 结果为准。
    items:
      - type: station
        num: "01"
        name: 性能优化提交
        meta: pnpm generate
        metric: exit 0
        state: ok
        status: 构建跑通
        detail: 生成成功，ESLint 也通过
      - type: station
        num: "02"
        name: Wiki 二级筛选
        meta: ESLint
        metric: 通过
        state: ok
        status: 已提交推送
        detail: 改完同样通过 ESLint，提交和推送都做了
      - type: station
        num: "03"
        name: 本地完整 generate
        meta: 沙箱限制
        metric: 未跑完
        state: warn
        status: 交给 Vercel
        detail: 沙箱不给清缓存目录，最终以 Vercel 的构建结果为准
      - type: gate
        symbol: "·"
        tag: STATUS
        tone: ok
        revealAfterStation: 2
        text: 已有的检查别回退，未完成的构建交给线上验证
  - num: "02"
    label: 接下来
    badge: 4 件待办
    tone: op
    gaugeMain: 4 件待办
    gaugeSub: 按自己的节奏推进
    intakeLeft:
      - k: FONT
        v: 子集继续收
      - k: ART
        v: 占位图换真图
      - k: CACHE
        v: 评论接口细化
    intakeRight: 线上 LCP / CLS 待重测
    summary: 站点维护和内容创作分开以后，这四件事按节奏推进，不用再和主题改动挤在一起。
    items:
      - type: phase
        symbol: ›
        title: 内容与素材
        note: 字体和角色图还能再轻一点
      - type: station
        num: "01"
        name: 首屏字体子集
        meta: 字体
        metric: 继续收
        state: op
        status: 待优化
        detail: 首屏字体子集能再收一收
      - type: station
        num: "02"
        name: 角色占位图
        meta: 素材
        metric: 换真图
        state: op
        status: 待替换
        detail: 目前的本地 SVG 占位图迟早换成真素材
      - type: station
        num: "03"
        name: 评论接口缓存
        meta: 评论
        metric: 策略较粗
        state: warn
        status: 待细化
        detail: 评论接口现在的缓存策略还比较粗
      - type: station
        num: "04"
        name: 线上 LCP 与 CLS
        meta: 真实网络
        metric: 未重测
        state: warn
        status: 待复测
        detail: 线上真实网络下的 LCP 和 CLS 还没有重测
---
::
