---
title: 给博客做了五项更新，接下来准备写什么
description: 最近用 Agent 给博客做了一轮优化和功能补充，首屏 LCP 从 1316ms 降到 284ms，图片统一走 IPX，内容预渲染崩溃修好了，评论区换成 Artalk，主题升到 V3.8.1，小说 Wiki 也加了二级筛选。
date: 2026-12-26 23:05:00
updated: 2026-12-26 23:05:00
image:
categories: [站点魔改]
tags: ['Nuxt', '站点更新', 'IPX', 'Artalk']
type: tech
---

最近我用 Agent 给博客做了一轮优化和功能补充。目标有两个，按 Lighthouse 的规则把稳定性补起来，以及把站点维护和之后的内容创作分开管理。

这轮更新主要有五项。

1. **首页 LCP 加载**。首页轮播图和首篇文章封面从懒加载改成优先加载，挂载时的强制重排也修了，首屏不会因为布局读取闪一下。
2. **图片管线**。站内图片统一走 IPX，按组件实际显示宽度生成不同分辨率的图，用不上的尺寸不再下载。
3. **内容结构**。预渲染阶段的崩溃修好了，文章都能正常生成静态页；小说 Wiki 也有了二级筛选，能承载更复杂的展示。
4. **评论区**。Twikoo 换成 Artalk，表情包放在本地，外部依赖少了一个，评论区更稳一些。
5. **主题和文件架构**。主题升到 V3.8.1，依赖复杂度降下来，文件结构重新理过，性能和可维护性都好一些。

更新完，博客的定位也挪了一点。以前这里主要发技术文章，更新不多；后面准备把内容创作、站点优化和项目记录混在一起写，更新会更勤，选题范围也会更宽，不再局限于现有的这些内容。这一轮先把站点底子弄稳，下面逐项说改了什么。

## 首页先让该快的图快起来

本地跑 Lighthouse，首页 LCP 是 1316ms。看那次加载的请求，拖慢首屏的有三处。首页第一张轮播图就是 LCP 元素，却挂着 `loading="lazy"`；NuxtLink 默认在链接进入视口时预取，首屏一次拉了 15 个 `_payload.json` 和对应的路由 chunk；`useAvoidTransform` 在挂载时同步调 `useElementBounding` 读布局，水合后紧跟着一次强制重排。

修法也分三处。`UtilImg` 加了 `priority` 和 `preload` 两个参数，首页第一张轮播图和第一篇文章封面都标上，图片设成 `eager`、`fetchpriority="high"`，head 里再放一条 preload，其余卡片继续懒加载。NuxtLink 的预取改成悬停或聚焦时才触发，配置里把 `visibility` 关掉、`interaction` 打开。`useAvoidTransform` 重写后，所有 `getBoundingClientRect` 集中收进同一个 `requestAnimationFrame`，挂载、滚动和窗口尺寸变化共用一帧。

改完再测，本地 LCP 从 1316ms 降到 284ms，首屏 payload 预取从 15 个变成 1 个，LoAF 里的强制样式和布局从 22ms 降到 5ms。

| 指标 | 优化前 | 优化后 |
| --- | ---: | ---: |
| LCP | 1316ms | 284ms |
| 首屏 payload 预取 | 15 个 | 1 个 |
| LoAF 强制样式/布局 | 22ms | 5ms |

这些数字是本地不限速跑出来的，换台机器或网络会有波动，方向是清楚的。线上真实网络还没重测，这一项排在后面。

## 图片只生成实际用得上的尺寸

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

## 内容预渲染不崩了，Wiki 能分栏

预渲染阶段还卡着一个崩溃，来自 raw markdown 路由。文章缺 `description` 时，Nuxt Content 会在开头插一个空 blockquote，minimark 序列化到那里读到 `undefined`，整页就挂。站里没写 description 的文章不少，一篇篇补不现实，最后在 `content.config.ts` 给 `description` 加了空字符串默认值，序列化能过，原文章不用动。

小说 Wiki 原来按章节分区一路往下排，条目一多就不好找。现在拆成世界观和角色两个二级栏目，各自三列两排，超过五条时最后一格显示「更多」。角色栏会聚合当前小说所有 wiki 分区里的角色条目，卡片上有卡牌外框、角色图、名字和所属世界或分区。Schema 加了 `kind`、`world`、`frame` 三个可选字段，`image` 继续当角色图用。以后加角色只在 frontmatter 里写 `kind: character`，组件不用改。角色图目前是本地 SVG 占位，素材放在 `public/image/PageImageAssets/wiki/` 下，以后换真图就行，卡片结构不动。

## 评论区换成 Artalk

原来的 Twikoo 靠 CDN 脚本加载，服务也放在外面。这次照 `qingyu-org/Comments` 仓库的文档把组件重写成 Artalk。Twikoo 的 CDN 脚本删了，装上 npm 包 `artalk`，引入 `artalk/Artalk.css`，用 `Artalk.init` 初始化，传的有 `pageKey`、`pageTitle`、`server`、`site`、`locale`、`darkMode` 和 `imgLazyLoad`。路由切换会重新初始化，主题变化同步 `darkMode`，组件卸载时销毁实例，评论图片接进了站内灯箱。

表情包直接放在本地。`public/emoji/artalk/local.json` 里有 3 组，微信 109 张、狐妖小红娘 10 张、颜文字 8 条。初始化时引用这份清单，同时设 `preferRemoteConf: false`，控制中心的远程配置盖不掉本地这份，静态部署也少一个外部依赖。侧栏的最近评论通过 `/api/recent-comments` 代理 Artalk，SSG 下这个接口在构建期落成静态 JSON。

## 主题升到 V3.8.1，构建和弹窗也顺手改了

主题升到 V3.8.1，文件结构重新理过，依赖比之前简单。页面上看不出多大动静，后面改起来牵扯少了。构建期的几个错也一并处理了。`circle.vue` 的样式用了 Sass 的 `&-icon` 拼接写法，标签却只写了 `scoped`，没带 `lang="scss"`，lightningcss 压缩时直接报非法规则，补上就好了。导航里还挂着 `/about`、`/tags`、`/steam`、`/ispeak` 四个早删掉的页面，NuxtLink 一预取，构建期跟着撞出 404。死链从 `app.config.ts` 删掉，旧地址写进 `redirects.json`，走 308 跳到 `/`、`/archive`、`/equipment`、`/circle`。Node 26 的 `engines` warning 不影响结果，没为它改构建逻辑。

控制台原来是一个独立页面 `/console`，在文章布局里被挤成窄栏，图表和标签云看不清。这轮改成全屏弹窗，仪表盘拆成 `ConsoleDashboard`，用 `Teleport` 挂到 `body`，侧栏底部和右下角悬浮按钮都能打开。旧的 `/console` 地址保留，访问时会弹出面板再回首页，Esc、点遮罩或底部电源按钮都能关。数据侧新加了 `/api/stats` 的 `tagCounts` 和代理 Artalk 的 `/api/recent-comments`，两个接口都在 `routeRules` 里登记了 `prerender: true`，不然本地 `pnpm dev` 正常，静态站上线就是 404。

## 现在到哪一步

性能优化那次提交里，`pnpm generate` 跑通，exit 0，ESLint 也过了。Wiki 二级筛选改完过了 ESLint，提交推送也做了。完整 `pnpm generate` 这次没在本地跑完，沙箱不给清缓存目录，最后以 Vercel 的构建结果为准。

后面还排着几件事。首屏字体子集能再收一收，角色占位图换成真素材，评论接口的缓存策略现在比较粗，线上真实网络下的 LCP 和 CLS 也要重测。站点维护和内容创作分开以后，这些可以按自己的节奏慢慢来。
