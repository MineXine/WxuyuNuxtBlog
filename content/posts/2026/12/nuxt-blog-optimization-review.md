---
title: 从构建稳定到体验收敛，Nuxt 4 博客近期优化复盘
description: 这轮改动照 Lighthouse 的规则展开，把图片管线换回 IPX，重做首屏加载，评论区换到 Artalk，小说 Wiki 改成二级筛选，主题也升到了 V3.8.1。
date: 2026-12-20 23:30:00
updated: 2026-12-28 22:46:00
image:
categories: [站点魔改]
tags: ['Nuxt', '性能优化', 'IPX', 'Artalk']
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

这轮改动是照 Lighthouse 的规则做的，顺手把几个一直想加的功能补上了。

博客跑在 Nuxt 4 上，用 `pnpm generate` 出静态文件，推到 Vercel 构建。前一阵我让 Agent 给站点做优化，目的有两个，把稳定性补起来，再把站点维护和之后的内容创作分开管理。

主题升到了 V3.8.1，文件结构也理了一遍，依赖比之前简单些。这些变化在页面上看不出来，后面改功能时会轻一点。主题升级的来源是 Clarity 上游的 V3.8.1 更新，原生 CSS 迁移和 Sass 处理写在仓库根的 `MIGRATION.md` 里。

这几项改动的依据来自 Lighthouse 报告和几份官方文档。先把四个改动落点的触发点、做法和来源放在一张图里，下面再逐段拆原理。

::mind-map
---
title: 这轮优化的四个落点与来源
description: Lighthouse 报告指出方向，官方文档给出做法，最终改动落回本站配置
columns: 1
blob:
  group: 优化落点（按文章顺序）
  detailLabel: 方案来源与对应做法
  flowDown: 对照方案
  flowUp: 回到实现
  nodes:
    - label: 图片管线 IPX
      desc: 小图不再下载整张原图
      children:
        - label: Lighthouse 图片尺寸审计
          desc: 按组件实际显示宽度交付图片，避免 200px 卡片下载大图
        - label: Nuxt Image 构建期出图
          desc: ipxStatic 在生成时写出 1x、1.5x、2x 静态变体
    - label: 首屏 LCP
      desc: 让 LCP 图更早到，少抢首屏资源
      children:
        - label: Lighthouse LCP 审计
          desc: 首屏大图不懒加载，并提高抓取优先级
        - label: Nuxt 性能指南与 rAF
          desc: 预取改 interaction，布局读取收进 requestAnimationFrame
    - label: Artalk 评论区
      desc: 客户端进构建产物，表情放本地
      children:
        - label: qingyu-org/Comments 文档
          desc: 按其接入方式把 Twikoo 组件重写为 Artalk
        - label: Artalk 界面配置说明
          desc: 本地表情清单配合 preferRemoteConf 关闭远程覆盖
    - label: 小说 Wiki
      desc: 平铺列表改成世界观与角色两栏
      children:
        - label: 内容结构需求
          desc: 条目增多后需要二级入口和固定展示上限
        - label: Nuxt Content Collections 与仓库文档
          desc: Schema 加 kind、world、frame，沿用 novel 目录约定
---
::

## 图片管线换回 IPX

先看 Lighthouse 报的图片问题。站点图片管线前后换过两次，早先 `UtilImg` 走 `wsrv.nl` 远程缩放，图片不在构建期生成变体；这轮把管线切回 Nuxt Image 的 `ipxStatic`，让 `_ipx` 产物留在静态目录里。

```ts
image: {
  densities: [1, 1.5, 2],
  format: ['avif', 'webp'],
  provider: env.NODE_ENV === 'production' ? 'ipxStatic' : 'ipx',
}
```

`UtilImg` 内部改成输出 `NuxtImg`。站内图片现在走 `/_ipx/...`，外链头像和镜像图回退到原图。它之前还会把裸的 `sizes="28vw"` 直接交给 IPX，生成出 `0w` 的 srcset，这个写法也去掉了；变体按组件传来的 `displayWidth` 出 1x、1.5x、2x 三档。

`displayWidth` 是拿浏览器量了各组件实际渲染宽度再填的，没有按设计稿估。

| 组件 | 实测宽度 | 新档位 |
| --- | ---: | --- |
| 首页轮播封面 | 200px | 200 / 300 / 400 |
| 文章卡片封面 | 318px | 320 / 480 / 640 |
| 装备页大图 | 348px | 348 / 522 / 696 |
| 圈子头像 | 32px | 32 |
| 友链图标 | 48px | 48 |
| 小说封面 | 104px | 104 |
| 友链横幅 | 732px | 732 |

一轮构建下来，产物里的 `_ipx` 变体一共 237 个。页面里基本看不到直连 `/image/...` 的原图，只有 SEO 用的 `og:image` 还保留原始地址。

这轮图片优化最管用的地方很朴素。组件量出自己 1x 显示多宽，构建期就只按这组宽度生成。静态部署的好处留着，200px 的轮播图也不会再下载一张 480px 的图。

原理不复杂。CSS 把图片限制在 200px 宽，只改变排版，不会让浏览器少下字节；没有 `srcset` 时，它仍然按 `src` 取回整张原图，再缩小显示。`srcset` 给同一张图列出多个候选和 `1x`、`1.5x`、`2x` 密度描述符，浏览器按设备的像素比挑一档。IPX 把这一步放到构建期，`pnpm generate` 时就把各档文件写进 `_ipx`，线上只发静态文件。这也是 `displayWidth` 要拿浏览器实测的原因，档位按设计稿估大了，小卡片照样会下载过大的文件。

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

方案来自两处现成依据。Lighthouse 的图片尺寸审计要求按实际显示尺寸交付图片，Nuxt Image 文档写明 `nuxt generate` 会在构建期完成图片优化。仓库里的 `docs/10-images.md` 把 `ipxStatic` 和运行时 `ipx`、`wsrv`、Vercel Image 的取舍逐条记了下来，这次照着那份记录落回代码。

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

## 首屏还慢在哪里

图片档位收下来，本地跑一遍 Lighthouse，LCP 是 1316ms，还是偏慢。我看了那次加载的请求，原因有三个。首页第一张轮播图是实际的 LCP 元素，它挂着 `loading="lazy"`。NuxtLink 默认在链接进入视口时就预取，首屏一次拉了 15 个 `_payload.json` 和对应的路由 chunk。`useAvoidTransform` 在挂载时同步调 `useElementBounding` 读布局，水合后紧跟着一次强制重排。

`UtilImg` 因此加了 `priority` 和 `preload` 两个参数，首页第一篇文章封面这样传。

```vue
<UtilImg
  class="article-cover"
  :src="image"
  :alt="title"
  display-width="320"
  priority
  preload
/>
```

`priority` 会把图片设成 `eager` 和 `fetchpriority="high"`，`preload` 再往 head 里放一条 preload。首张轮播图同样处理，其余文章卡片保持 `lazy`。

NuxtLink 的预取改成悬停或聚焦时再触发。

```ts
experimental: {
  defaults: {
    nuxtLink: {
      prefetchOn: {
        visibility: false,
        interaction: true,
      },
    },
  },
}
```

`useAvoidTransform` 重写后，所有 `getBoundingClientRect` 集中收进 `requestAnimationFrame`，挂载、滚动和窗口尺寸变化共用一帧，不再挤进渲染和样式计算中间。

改完在本地再测一遍，数字如下。

| 指标 | 优化前 | 优化后 |
| --- | ---: | ---: |
| LCP | 1316ms | 284ms |
| 首屏 payload 预取 | 15 个 | 1 个 |
| LoAF 强制样式/布局 | 22ms | 5ms |

这组数字是本地不限速跑出来的，绝对值会随机器和网络波动，能说明的是方向。线上真实网络下的 LCP 还没复测，排在后面。

首屏这一步的因果关系清楚。浏览器先发现 LCP 元素，再按优先级下载图片、解析布局、绘制；首屏其他请求越多，主线程越忙，LCP 就往后拖。NuxtLink 默认在链接可见时就预取，首屏一次发 15 个 payload 请求，和 LCP 图抢连接与带宽。给 LCP 图加上 `fetchpriority="high"` 并去掉 `loading="lazy"`，再把预取推迟到悬停或聚焦，等于把首屏的网络和主线程让给最要紧的那张图。

强制重排走的是另一条路径。`useAvoidTransform` 在挂载时调 `useElementBounding`，它会读 `getBoundingClientRect` 之类的几何值；浏览器刚处理完水合后的样式改动，布局还没算，读操作只能立刻触发一次同步布局，拿到最新数值。把读取统一放进 `requestAnimationFrame` 后，挂载、滚动和窗口变化共用同一帧，读取不再夹在渲染和样式计算中间，强制布局的次数压了下来。

::branch-tree
---
title: 首屏 LCP 的三条等待
description: 从发现 LCP 图到布局绘制，三处改动各管一段
blob:
  label: 首屏为什么慢
  nodes:
    - label: LCP 图被排在后面
      tone: blue
      note: 首张轮播图就是 LCP 元素，原本却挂着 loading="lazy"。
      children:
        - label: loading lazy 推迟发现
          desc: 图片接近视口才发请求
        - label: priority 改成 eager
          desc: 同时加 fetchpriority="high"，提前进 head preload
    - label: 首屏请求互相竞争
      tone: purple
      note: NuxtLink 默认在链接可见时预取，首屏一次拉走 15 个 payload 与 chunk。
      children:
        - label: visibility 预取
          desc: 链接进入视口就发请求
        - label: interaction 预取
          desc: 悬停或聚焦时才触发，首屏请求降到 1 个
    - label: 水合后的同步测量
      tone: green
      note: 挂载时读布局会触发强制重排，LoAF 里的强制样式和布局从 22ms 降到 5ms。
      children:
        - label: useElementBounding 读几何
          desc: 同步 getBoundingClientRect 让布局立刻重算
        - label: 统一收进 rAF
          desc: 挂载、滚动和缩放共用一帧批量读取
---
::

依据来自 Lighthouse 的 LCP 审计，它把「LCP 图被延迟加载」和「首屏关键请求优先级」分别列成问题；Chrome 的图片优先级指南建议给 LCP 图 `fetchpriority="high"`，并且最多只标一两张。预取开关对应 Nuxt 性能指南里的 `prefetchOn` 配置，布局测量收进 `requestAnimationFrame` 则是 web.dev 讲布局抖动时给出的常规解法。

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

## 评论区换成 Artalk

评论区原来的 Twikoo 靠 CDN 脚本加载，服务也维护在外面。这次照 `qingyu-org/Comments` 仓库的文档把组件重写成 Artalk。Twikoo 的 CDN 脚本删了，装上 npm 包 `artalk`，引入 `artalk/Artalk.css`，再用 `Artalk.init` 初始化，传进去的有 `pageKey`、`pageTitle`、`server`、`site`、`locale`、`darkMode` 和 `imgLazyLoad`。路由切换时会重新初始化，主题变了同步 `darkMode`，组件卸载再销毁实例，评论图片接进了站内的灯箱。

表情库直接放在本地。`public/emoji/artalk/local.json` 里收了 3 组，微信 109 张，狐妖小红娘 10 张，颜文字 8 条。初始化时引用这份清单。

```ts
emoticons: [emoticonUrl],
preferRemoteConf: false,
```

`preferRemoteConf: false` 让控制中心的表情配置盖不掉本地这份，静态部署也少一个外部依赖。

Twikoo 原来有两处站外加载，客户端脚本走 CDN，评论服务也维护在站外。访客打开文章时，浏览器得先跨域取回脚本和样式，再初始化评论框；CDN 慢一拍或者被网络拦掉，评论框就出不来。换到 Artalk 后，客户端从 npm 包进构建产物，随静态站点一起发布，表情清单放在同源的 `public/emoji/artalk/local.json`，不再依赖远程表情配置。

配置优先级和组件生命周期也得跟着改。`preferRemoteConf: false` 让 `Artalk.init` 传入的表情清单排在前头，控制中心的远程配置改不动它；单页应用切换文章时，组件重新初始化，卸载时销毁实例，免得一个页面留下多份评论框监听。

::branch-tree
---
title: 评论区换掉的是哪几层依赖
description: 客户端、表情包和配置优先级分别从哪来
blob:
  label: 从 Twikoo 到 Artalk
  nodes:
    - label: 原来的外部加载
      tone: blue
      note: Twikoo 的脚本在 CDN 上，服务也维护在站外，脚本慢一步评论框就出不来。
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
      note: 评论接口仍走 Artalk 服务，但表情配置不再被远程控制中心覆盖。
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

## 小说 Wiki 的二级筛选

内容这侧，小说 Wiki 原来按章节分区往下列条目，条目多了不好找。现在改成 Wiki 内部的两个二级栏目，世界观和角色，各自显示 3 列 2 排，超过 5 条时最后一格换成「更多」。

角色栏聚合当前小说所有 wiki 分区里的角色条目。每张卡显示卡牌外框、角色图、角色名和所属世界或分区。Schema 新增三个可选字段。

```ts
kind?: 'character' | 'worldview'
world?: string
frame?: string
```

`image` 继续当角色图用。以后加角色，只要在 markdown frontmatter 里标上 `kind: character`，组件不用改。素材也放在本地 `public/image/PageImageAssets/wiki/` 下，有卡牌外框目录 `hongmengjie-card-border.design/`、`大荒.png` 和放角色图的 `characters/`。角色图目前是本地 SVG 占位，后面换成真图就行，卡片结构不动。

这里的原理和数据怎样被组织有关。Nuxt Content 在构建时把 markdown 的 frontmatter 交给 Schema 校验，字段声明成可选之后，旧条目不用改也能过；`kind` 把角色和世界观拆开，页面只按这个值分流，不用猜文件名或目录。角色栏聚合当前小说所有 wiki 分区里的角色条目，把分散在各章的卡牌收进一个视图。三列两排一共六个位置，条目超过五条时最后一个位置让给「更多」，页面高度就不会随着条目数量一直涨。卡牌外框、角色图、名字和所属世界或分区都来自 frontmatter 和本地素材，换真图只改文件，不碰卡片结构。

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

这一节和 Lighthouse 无关，方案来自内容结构需求，以及仓库里已经定下的 novel 系统约定。`docs/11-novel-system.md` 写着 wiki 目录按章节建文件夹、标题和展示信息放在 `index.md` 的 frontmatter；新增的 `kind`、`world`、`frame` 只是把展示需要补进 Schema，校验由 Nuxt Content 的集合定义完成。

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

## 现在跑到哪一步

性能优化那次提交，`pnpm generate` 跑通，exit 0，ESLint 也过了。最新的 Wiki 二级筛选改完同样通过了 ESLint，提交推送也做了。完整 `pnpm generate` 这次没能在本地跑完，沙箱不给清缓存目录，最后以 Vercel 的构建结果为准。

这个站以前主要发技术文章，更新不多。这轮之后打算把内容创作、站点优化和项目记录混在一起写，更新会勤一些，选题也不再局限在技术。站点这边先把构建、图片和首屏的底子打稳，后面的内容才接得住。

这轮大部分改动交给了 Agent 执行。它出方案快，回头核对更花时间，构建有没有过，数字有没有降，哪些改动该留下。后面还排着几件事。首屏字体子集能再收一收，角色占位图迟早换成真素材，评论接口的缓存策略现在比较粗，线上真实网络下的 LCP 和 CLS 也还没重测。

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
