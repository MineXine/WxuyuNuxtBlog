---
title: 从构建稳定到体验收敛：Nuxt 4 博客近期优化复盘
description: 记录本轮博客在构建稳定性、IPX 图片管线、首屏性能、控制台、评论区与小说 Wiki 上的优化过程，以及可以复用的经验。
date: 2026-12-20 23:30:00
updated: 2026-12-20 23:30:00
image:
categories: [站点魔改]
tags: ['Nuxt', '性能优化', 'IPX', 'Artalk']
type: tech
---

## 前言

这一轮改动跨度不大，但涉及的面比较杂：先修 Vercel 构建，再统一图片管线，随后处理首屏性能、控制台、评论区，最后把小说 Wiki 重构成二级筛选结构。

如果只看提交记录，会感觉是在“东补一块、西补一块”；但把这些改动连起来看，其实主线很清楚：

1. **先让构建稳定下来**；
2. **再把图片从“能显示”优化到“按真实尺寸显示”**；
3. **减少首屏无意义请求和强制重排**；
4. **把新增功能收进统一的交互入口**；
5. **让内容结构能承载更复杂的展示需求**。

这篇文章按这条主线做一次完整复盘。

---

## 一、先让构建稳定下来

最开始的问题来自 Vercel 构建日志，错误分布在几个完全不同的阶段。

### 1. CSS 压缩失败

报错核心是：

```text
[lightningcss minify] Invalid qualified rule
--error:is(.circle-main .circle-status)
```

根因并不是 Lightning CSS，而是 `circle.vue` 的样式块使用了 Sass 拼接写法：

```scss
.circle-status {
  &-icon { ... }
  &--error &-icon { ... }
}
```

但 `<style>` 没有声明 `lang="scss"`，原生 CSS 嵌套把 `&-icon` 解析成非法选择器。

修复方式很克制，只补一行：

```diff
- <style scoped>
+ <style lang="scss" scoped>
```

现有 SCSS 代码和功能都没有改动。

### 2. `/raw/*.md` 预渲染崩溃

第二轮构建卡在预渲染：

```text
GET /raw/novel/world/essay-1.md
Cannot read properties of null (reading '0')
minimark/dist/stringify.mjs
```

根因是 Nuxt Content 的 raw markdown 路由会在文章缺少 `description` 时插入一个空 blockquote，minimark 序列化时读到 `undefined` 后崩溃。

全站有大量文章没有 `description`，所以不能只补一篇。最终在 `content.config.ts` 里给 `description` 加默认值：

```ts
description: z.string().default('')
```

空字符串可以被 minimark 正常序列化，文章内容不用改。

### 3. 失效导航导致 404

预渲染还报了四个 404：

```text
/about
/tags
/steam
/ispeak
```

这些页面在之前的整理中已经被删除，但导航还指向它们。处理方式是：

- 从 `app.config.ts` 移除死链；
- 在 `redirects.json` 中保留旧地址重定向：

```text
/about  → /
/tags   → /archive
/steam  → /equipment
/ispeak → /circle
```

这样站内不再预取死链，外部旧链接仍然可用。

### 4. 构建阶段的核心经验

| 问题 | 根因 | 处理方式 |
| --- | --- | --- |
| CSS 压缩失败 | 原生 CSS 中写了 Sass 的 `&-` 拼接 | 补 `lang="scss"` |
| raw markdown 崩溃 | `description` 为 `undefined` | schema 默认值 `''` |
| 预渲染 404 | 导航指向已删除页面 | 移除死链 + 301 重定向 |
| Node 26 warning | `engines` 与 Vercel 设置不一致 | 非失败原因，保持构建逻辑 |

---

## 二、图片管线：回到 IPX，但按真实尺寸生成

图片优化经历过两段思路。

早期 `UtilImg` 走 `wsrv.nl` 远程缩放，站点图片不在构建期生成变体。后来为了保留静态产物中的 `_ipx`，我把链路切回 Nuxt Image 的 `ipxStatic`：

```ts
image: {
  densities: [1, 1.5, 2],
  format: ['avif', 'webp'],
  provider: env.NODE_ENV === 'production' ? 'ipxStatic' : 'ipx',
}
```

`UtilImg` 内部改为输出 `NuxtImg`：

- 站内图片走 `/_ipx/...`；
- 外链头像、镜像图保留原图回退；
- 不再把裸 `sizes="28vw"` 交给 IPX，避免生成 `0w` srcset；
- 按组件的 `displayWidth` 生成 1x / 1.5x / 2x 变体。

### 按页面实测宽度重设档位

我没有按“设计稿大概多宽”来填 `displayWidth`，而是用浏览器实测各组件的实际渲染宽度：

| 组件 | 实测宽度 | 新档位 |
| --- | ---: | --- |
| 首页轮播封面 | 200px | 200 / 300 / 400 |
| 文章卡片封面 | 318px | 320 / 480 / 640 |
| 装备页大图 | 348px | 348 / 522 / 696 |
| 圈子头像 | 32px | 32 |
| 友链图标 | 48px | 48 |
| 小说封面 | 104px | 104 |
| 友链横幅 | 732px | 732 |

最终构建产物中有 **237 个 `_ipx` 变体**。页面里不再直连 `/image/...` 原图，SEO 的 `og:image` 仍保留原图地址。

### 这一段的结论

图片优化不是“全站换 AVIF”就结束了，真正有效的是：

> 组件声明自己 1x 显示多宽，构建期只生成这一组档位。

这样既保留静态部署优势，也不会为 200px 的轮播图下载 480px 的变体。

---

## 三、首屏性能：LCP、预取与强制重排

图片尺寸收敛后，首屏慢的问题还剩三个来源：

1. LCP 图片是 `loading="lazy"`；
2. NuxtLink 默认在链接进入视口时预取，首屏批量拉取 payload；
3. 悬浮避让逻辑在挂载时同步读取布局。

### 1. LCP 图片提升优先级

首页第一篇文章封面是实际 LCP 元素。现在 `UtilImg` 支持 `priority` 和 `preload`：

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

首张轮播图也改为 `eager + fetchpriority="high"`，其余文章卡片保持 `lazy`。

### 2. NuxtLink 改为交互时预取

默认预取会把多篇文章的 `_payload.json` 和路由 chunk 一起拉下来。现在改为：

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

首屏 `_payload.json` 请求从 **15 个降到 1 个**。

### 3. 布局测量延后到 rAF

`useAvoidTransform` 里原本同步调用 `useElementBounding`，水合后会触发强制样式/布局计算。重写后所有 `getBoundingClientRect` 集中到 `requestAnimationFrame` 中执行。

本地实测结果：

| 指标 | 优化前 | 优化后 |
| --- | ---: | ---: |
| LCP | 1316ms | 284ms |
| 首屏 payload 预取 | 15 个 | 1 个 |
| LoAF 强制样式/布局 | 22ms | 5ms |

这些数字来自本地未限速环境，绝对值会随机器和网络波动，但趋势是明确的。

---

## 四、控制台：从独立页面变成全屏弹窗

控制台最初是独立 `/console` 页面，在浏览状态下会被父容器压缩成窄栏。后来改成：

- 仪表盘抽成 `ConsoleDashboard`；
- 通过 `Teleport` 渲染到 `body`；
- 侧栏底部和右下悬浮按钮都能打开；
- 旧 `/console` 地址自动打开弹窗并回到首页；
- 支持 Esc、遮罩和底部电源按钮关闭。

数据侧也补了两个接口：

- `/api/stats`：增加 `tagCounts`；
- `/api/recent-comments`：代理 Artalk 最近评论，构建期预渲染为静态 JSON。

因为是 SSG 部署，所有 API 都必须在构建期落盘，否则线上静态站点没有运行时服务端可用。

---

## 五、评论区：从 Twikoo 切到 Artalk

评论区按 `qingyu-org/Comments` 仓库文档重写为 Artalk。

### 主要变化

- 移除 Twikoo CDN 脚本；
- 新增 npm 依赖 `artalk`；
- 引入 `artalk/Artalk.css`；
- 通过 `Artalk.init` 初始化：
  - `pageKey`
  - `pageTitle`
  - `server`
  - `site`
  - `locale`
  - `darkMode`
  - `imgLazyLoad`
- 路由切换时重新初始化；
- 主题切换时同步 `darkMode`；
- 组件卸载时销毁实例；
- 评论图片接入站内灯箱。

### 本地表情包

为了不依赖 Artalk 后端或远程 CDN 的表情配置，新增：

```text
public/emoji/artalk/local.json
```

其中包含：

- 微信：109 张
- 狐妖小红娘：10 张
- 颜文字：8 条

初始化时直接引用本地清单：

```ts
emoticons: [emoticonUrl],
preferRemoteConf: false,
```

这样控制中心的表情配置不会覆盖本地配置，静态部署也不会多一个外部依赖。

---

## 六、小说 Wiki：二级筛选与角色卡牌

小说 Wiki 最初只是按章节分区列条目。现在改为 Wiki 内部的二级筛选栏：

- `世界观`
- `角色`

两个栏目各自显示，默认都是 3 列 × 2 排；超过 5 条时，最后一格替换成「更多」。

### 角色栏

角色栏会聚合当前小说所有 wiki 分区中的角色条目，每张卡显示：

- 本地卡牌外框；
- 角色图片；
- 角色名；
- 所属世界 / 分区。

Schema 新增字段：

```ts
kind?: 'character' | 'worldview'
world?: string
frame?: string
```

`image` 复用为角色图。这样新增角色只需要在 markdown frontmatter 里标记 `kind: character`，不需要改组件。

### 素材

新增了本地卡牌外框和角色占位图：

```text
public/image/PageImageAssets/wiki/
├── hongmengjie-card-border.design/
├── 大荒.png
└── characters/
```

占位图目前是本地 SVG，后续替换成真实角色图即可，卡片结构不用改。

---

## 七、踩坑与经验

### 1. 原生 CSS 嵌套不是 Sass

`&:hover` 在原生 CSS 嵌套里合法，但 `&-icon`、`&--error` 这种拼接不是。样式块用了 Sass 语法就必须声明 `lang="scss"`。

### 2. SSG 下 API 必须预渲染

`/api/stats`、`/api/recent-comments` 这类接口如果不登记 `routeRules`，本地 dev 正常，线上静态站点会 404。

### 3. 默认预取不一定适合内容站

NuxtLink 默认预取对后台系统很友好，但对长列表博客会造成首屏请求放大。内容站更适合 `interaction: true`。

### 4. 水合后同步读布局会放大 LoAF

`useElementBounding`、`getBoundingClientRect` 这类调用尽量放进 `requestAnimationFrame`，否则容易和渲染、样式计算挤在同一个长任务里。

### 5. 外链图片不要交给 IPX

站内图片走 IPX，外链头像和镜像图保留原图回退。否则容易遇到域名校验或构建期无法访问的问题。

---

## 八、验收状态

截至性能优化提交，主要验证结果如下：

| 项目 | 状态 |
| --- | --- |
| `pnpm generate` | 性能优化提交通过，exit 0 |
| ESLint | 通过 |
| `_ipx` 变体 | 237 个 |
| 首图属性 | `eager` + `fetchpriority="high"` + preload |
| 首屏 payload | 15 个 → 1 个 |
| LCP | 1316ms → 284ms（本地未限速） |
| 强制样式/布局 | 22ms → 5ms |
| 评论区 | Twikoo 已移除，Artalk + 本地表情包接入 |
| 小说 Wiki | 二级筛选与角色卡完成 |

最新 Wiki 二级筛选改造已完成 ESLint 检查并提交推送；完整 `pnpm generate` 因本地沙箱拒绝缓存目录清理未能跑完，后续以 Vercel 构建结果为准。

---

## 结语

这轮优化里，最有价值的不是某一个框架参数，而是三个判断：

1. **先定位真实瓶颈，再改代码**：LCP、预取、强制重排都是浏览器实测出来的，不是猜的。
2. **让组件自己声明尺寸**：图片优化只有和真实渲染尺寸绑定，才不会变成无意义的批量生成。
3. **静态部署要按静态部署的方式设计**：API 预渲染、本地表情包、本地卡牌素材，本质上都是减少运行时依赖。

后续如果要继续优化，优先级我会放在：

- 首屏字体子集的进一步收敛；
- 角色占位图替换为真实素材；
- 评论接口缓存策略细化；
- 在线上环境复测 LCP 与 CLS。
