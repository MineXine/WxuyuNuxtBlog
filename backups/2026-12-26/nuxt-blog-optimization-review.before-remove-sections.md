---
title: 从构建稳定到体验收敛，Nuxt 4 博客近期优化复盘
description: 这轮改动从构建日志开始，先后修了 CSS 压缩、预渲染崩溃和失效导航，又把图片管线换回 IPX，重做了首屏加载、控制台弹窗、Artalk 评论区和小说的 Wiki 筛选。
date: 2026-12-20 23:30:00
updated: 2026-12-26 23:05:00
image:
categories: [站点魔改]
tags: ['Nuxt', '性能优化', 'IPX', 'Artalk']
type: tech
---

这轮改动是从 Vercel 的构建日志开始的。

博客跑在 Nuxt 4 上，用 `pnpm generate` 出静态文件，推到 Vercel 构建。前一阵我让 Agent 照 Lighthouse 的规则给站点做优化，顺手补了几个一直想加的功能。目的有两个，按 Lighthouse 的规则把稳定性补起来，再把站点维护和之后的内容创作分开管理。

主题升到了 V3.8.1，文件结构也理了一遍，依赖比之前简单些。这些变化在页面上看不出来，后面改功能时会轻一点。

## 构建日志里的几个错

构建最先挂在一个 CSS 压缩错误上，日志开头两行是这样。

```text
[lightningcss minify] Invalid qualified rule
--error:is(.circle-main .circle-status)
```

报错是 lightningcss 抛的，问题在 `circle.vue` 的样式块。里面用了 Sass 的 `&-icon` 和 `&--error &-icon` 这种拼接写法，`<style>` 标签却只写了 `scoped`，没带 `lang="scss"`。原生 CSS 嵌套认 `&:hover`，不认 `&` 拼出来的新选择器，压缩器读到就判成非法规则。改法只有一行。

```diff
- <style scoped>
+ <style lang="scss" scoped>
```

SCSS 代码和样式行为都没动。

CSS 过了，构建卡在预渲染，报错来自一条 raw markdown 路由。

```text
GET /raw/novel/world/essay-1.md
Cannot read properties of null (reading '0')
minimark/dist/stringify.mjs
```

这条路由由 Nuxt Content 提供。文章缺 `description` 时，它会在开头插一个空 blockquote，minimark 序列化到这一块读到 `undefined`，整页就崩。站里没写 description 的文章很多，一篇篇补不现实，最后在 `content.config.ts` 给字段加了默认值。

```ts
description: z.string().default('')
```

空字符串能正常过 minimark 那一步，文章不用改。

预渲染同时还报了四个 404，`/about`、`/tags`、`/steam` 和 `/ispeak`。这几个页面早先整理站点时删掉了，`app.config.ts` 的导航里还挂着，NuxtLink 一预取，构建期跟着撞出 404。导航里的死链删掉，旧地址写进 `redirects.json`。

```text
/about  → /
/tags   → /archive
/steam  → /equipment
/ispeak → /circle
```

站内不再抓死链，外面存过的旧地址还能落到新页面。这几条在构建配置里走 308 永久重定向。

日志里最后还剩一条 Node 26 的 warning。`package.json` 的 `engines` 写法和 Vercel 项目的设置对不上，它不影响构建结果，我没有为它改构建逻辑。

## 图片管线换回 IPX

构建稳了，接下来看 Lighthouse 报的图片问题。站点图片管线前后换过两次，早先 `UtilImg` 走 `wsrv.nl` 远程缩放，图片不在构建期生成变体；这轮把管线切回 Nuxt Image 的 `ipxStatic`，让 `_ipx` 产物留在静态目录里。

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

## 控制台搬进弹窗

首屏的账算完，回头处理了一个一直别扭的地方。控制台原来是独立页面 `/console`，浏览文章时会被父容器挤成一条窄栏，图表和标签云基本看不清。这轮改成全屏弹窗，仪表盘拆成 `ConsoleDashboard`，用 `Teleport` 挂到 `body`，侧栏底部和右下角的悬浮按钮都能打开。旧 `/console` 地址还留着，打开时会弹出面板并回到首页。关闭可以按 Esc、点遮罩，或者点底部的电源按钮。

数据侧补了两个接口。`/api/stats` 增加了 `tagCounts`，`/api/recent-comments` 代理 Artalk 的最近评论。站点是 SSG，线上没有常驻服务端，这两个接口要是不登记 `routeRules` 里的 `prerender: true`，本地 `pnpm dev` 一切正常，静态站上线就是 404。现在它们在构建期落成静态 JSON。

## 评论区换成 Artalk

评论区原来的 Twikoo 靠 CDN 脚本加载，服务也维护在外面。这次照 `qingyu-org/Comments` 仓库的文档把组件重写成 Artalk。Twikoo 的 CDN 脚本删了，装上 npm 包 `artalk`，引入 `artalk/Artalk.css`，再用 `Artalk.init` 初始化，传进去的有 `pageKey`、`pageTitle`、`server`、`site`、`locale`、`darkMode` 和 `imgLazyLoad`。路由切换时会重新初始化，主题变了同步 `darkMode`，组件卸载再销毁实例，评论图片接进了站内的灯箱。

表情库直接放在本地。`public/emoji/artalk/local.json` 里收了 3 组，微信 109 张，狐妖小红娘 10 张，颜文字 8 条。初始化时引用这份清单。

```ts
emoticons: [emoticonUrl],
preferRemoteConf: false,
```

`preferRemoteConf: false` 让控制中心的表情配置盖不掉本地这份，静态部署也少一个外部依赖。

## 小说 Wiki 的二级筛选

内容这侧，小说 Wiki 原来按章节分区往下列条目，条目多了不好找。现在改成 Wiki 内部的两个二级栏目，世界观和角色，各自显示 3 列 2 排，超过 5 条时最后一格换成「更多」。

角色栏聚合当前小说所有 wiki 分区里的角色条目。每张卡显示卡牌外框、角色图、角色名和所属世界或分区。Schema 新增三个可选字段。

```ts
kind?: 'character' | 'worldview'
world?: string
frame?: string
```

`image` 继续当角色图用。以后加角色，只要在 markdown frontmatter 里标上 `kind: character`，组件不用改。素材也放在本地 `public/image/PageImageAssets/wiki/` 下，有卡牌外框目录 `hongmengjie-card-border.design/`、`大荒.png` 和放角色图的 `characters/`。角色图目前是本地 SVG 占位，后面换成真图就行，卡片结构不动。

## 现在跑到哪一步

性能优化那次提交，`pnpm generate` 跑通，exit 0，ESLint 也过了。最新的 Wiki 二级筛选改完同样通过了 ESLint，提交推送也做了。完整 `pnpm generate` 这次没能在本地跑完，沙箱不给清缓存目录，最后以 Vercel 的构建结果为准。

这个站以前主要发技术文章，更新不多。这轮之后打算把内容创作、站点优化和项目记录混在一起写，更新会勤一些，选题也不再局限在技术。站点这边先把构建、图片和首屏的底子打稳，后面的内容才接得住。

这轮大部分改动交给了 Agent 执行。它出方案快，回头核对更花时间，日志有没有过，数字有没有降，哪些改动该留下。后面还排着几件事。首屏字体子集能再收一收，角色占位图迟早换成真素材，评论接口的缓存策略现在比较粗，线上真实网络下的 LCP 和 CLS 也还没重测。
