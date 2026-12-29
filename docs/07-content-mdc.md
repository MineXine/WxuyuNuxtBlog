# 07 · 内容与 MDC

> 文章不是「HTML 拼贴」，是**经过构建期管线处理的结构化数据**。
> 写内容组件时，你同时在给三种消费者设计接口：Markdown 作者、`ContentRenderer`、静态生成的 HTML。

---

## 1. 内容管线

```
content/**/*.md
   │
   ├─ remark-demo            把 ```demo 代码块展开为 <Demo> 容器组件
   ├─ remark-code-component  把 mermaid / music-abc 代码块转成组件节点
   ├─ remark-math            数学公式语法
   ├─ remark-blob-reading-time 注入 readingTime（含 Blob 图与 pipeline-machine 可见文字）
   │
   ├─ rehype-meta-slots      抽取 ::meta-xxx 到 file.data.slots
   ├─ rehype-katex           构建期渲染公式
   │
   ├─ MDC → minimark 树
   │
   └─ <ContentRenderer :value="post" /> → Prose 组件 + MDC 组件
```

关键事实：

- `content.build.markdown.highlight: false` —— 代码高亮**不在构建期做**，由 `ProsePre` / `ProseCode` 在客户端用 Shiki 渲染。
- `toc: { depth: 4, searchDepth: 4 }` —— 目录只到 `h4`。
- 内容集合有两个：`content`（文章与页面，schema 见 `content.config.ts`）与 `novel`（小说，见 `11-novel-system.md`）。
- `content` 集合的 `source` 是 `**`，小说文件也会被它索引，但不会进入文章列表（列表查询限定 `posts/%`）。

---

## 2. 组件放置与命名

| 文件 | Markdown 写法 | 说明 |
| --- | --- | --- |
| `content/Alert.vue` | `::alert{type="warning"}` | MDC 名去掉 `Content` 前缀，kebab-case |
| `content/CardList.vue` | `::card-list` | 多词文件名 → kebab |
| `content/LinkCard.vue` | `::link-card` | — |
| `content/MusicScore.vue` | 由 `music-abc` 代码块自动转换 | 不手写 |
| `content/BranchTree.vue` | `::branch-tree` | 自上而下单头分支树，Blob 接口渲染 |
| `content/MindMap.vue` | `::mind-map` | 横向单头/多头思维导图，Blob 接口渲染 |
| `content/PipelineMachine.vue` | `::pipeline-machine` | 复刻 innei.in `rich-block-anchor` 的交互式流水线组件 |
| `content/ProsePre.vue` | 不直接写 | 覆盖 Nuxt Content 的 `<pre>` 渲染 |
| `content/ProseA.vue` | 不直接写 | 覆盖 `<a>`，自动加域名图标 |

规则：

- 内容组件放 `content/`，文件名 PascalCase，Markdown 侧 kebab-case。
- **不要**叫 `ContentAlert` 再去 Markdown 里写 `::content-alert`。
- 只被其他组件内部使用的，不要放 `content/`（会被 MDC 暴露给作者）。
- 组件名避免和 HTML 标签冲突（不要 `content/Div.vue`、`content/Span.vue`）。

### Blob 图组件（`::branch-tree` / `::mind-map`）

两组件共用 `app/utils/blobDiagram.ts` 的数据接口与布局引擎，由 `app/composables/useBlobDiagram.ts` 处理数据/主题，再由 `app/components/util/BlobDiagramStage.vue` 将 SVG 字符串经 `new Blob([svg])` + `URL.createObjectURL` 转成 `blob:` URL 渲染。

| prop | 类型 | 说明 |
| --- | --- | --- |
| `title` | string | 顶部第一行标题；缺省取 `blob.title` |
| `description` | string | 顶部第二行简介；缺省取 `blob.description` |
| `blob` | object / JSON 字符串 | 统一数据接口：`{ label, children }` 或 `{ title, description, nodes: [...] }` |
| `blobUrl` | string | 远程接口地址，返回 JSON 或 SVG；优先级高于 `blob` |
| `columns` | `auto` / 1–4 | 仅 `mind-map`：`1` 为单一横向带，`≥2` 为多列横向网格 |
| `heads` | `auto` / `single` / `multi` | 仅 `mind-map`：强制单头或提升一级子节点为多头 |
| `blockId` | string | 富文本块锚点 ID，对应 `<div class="rich-block-anchor" data-block-id="...">`；缺省由标题与简介派生 8 位稳定 ID |

两组件外层均包覆 `<div class="rich-block-anchor" data-block-id="...">` 块级锚点容器（与 Innei 富文本块结构一致），内部为 `<figure class="blob-diagram">`。

### 视觉风格与节点字段

统一采用柔和手绘卡片风格：蓝 / 紫 / 绿 / 橙四色浅底分组 + 细饱和描边 + 白色卡片 + 轻阴影 + `var(--font-basic)`（与博客正文完全一致的霞鹜文楷字体栈）+ 细箭头 / 双箭头连接，深色模式自动切换为暗色柔和色板。`branch-tree` 为「顶部单头标题带 → 纵向彩色分组带 → 白色卡片 + 右侧说明气泡」；`mind-map` 单一横向为「彩色阶段卡 + 双箭头 → 浅蓝详情卡网格」，多列横向或单头为「彩色头卡向右展开白色子卡」。

节点（`blob` 内）额外支持：

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `tone` | `blue` / `purple` / `green` / `orange` / `neutral` | 指定分组/头卡色板；缺省按分支顺序轮换 |
| `note` | string | 分支右侧说明气泡，自动折行并以细箭头连到分组 |
| `desc` | string | 卡片副标题，行内或折行显示 |
| `group` / `detailLabel` / `flowDown` / `flowUp` | string | `blob` 顶层字段，用于 `mind-map` 单一横向模式的外框标签、详情容器标签与上下行箭头文字 |

标题（第一行）与简介（第二行）直接绘制在 SVG 顶部，与下方图形同属一个 SVG，导出时一并包含；内容区通过 `<g transform>` 整体下移，画布宽高自动纳入头部尺寸。

组件内绘制到 SVG 的可见文字（标题、简介、节点 `label` / `desc` / `note`、`group` / `detailLabel` / `flowDown` / `flowUp`）由 `remark-plugins/remark-blob-reading-time.ts` 纳入 `readingTime` 字数统计，YAML 键名与 `tone` / `color` / `columns` 等结构配置不计入。

尺寸按容器自适应（桌面 `clamp(320px, 56vh, 620px)`，移动端 `clamp(280px, 52vh, 440px)`），不暴露宽高属性；光标悬停到画布上时右下角浮出缩放控件（缩小 / 百分比 / 放大 / 适应 / 导出），且仅在悬停时由滚轮接管缩放（非悬停时页面正常滚动），移动端为双指缩放、控件常驻；视口支持拖动平移；本地 `blob` 数据在 SSR 首屏即输出完整 SVG，远程 `blobUrl` 场景则由可读节点列表兜底。画布以内联 SVG 渲染，直接继承页面 `--font-basic`，因此标题、简介与图内文字的字体、字重和数字样式与博客正文完全一致；主题颜色在客户端读取后内联进 SVG 并随 `colorMode` 更新。导出按钮仍通过 `createBlobDiagramUrl` 生成 Blob URL，导出时把 `var(--font-basic)` 展开为页面实际字体栈。

### 交互式流水线组件（`::pipeline-machine`）

复刻自 [innei.in 文章](https://innei.in/posts/tech/append-only-context-kv-cache-memory-design) 的 `rich-block-anchor` 动态组件（原文 3 个实例：KV 缓存前缀流水线、上下文更新 diff 机、记忆 V2 管线）。外层保持 `<div class="rich-block-anchor" data-block-id="...">` 块级锚点，内部为 `<section class="vp-widget" data-theme="light|dark">`，沿用原组件全部 `vp-*` 类名与结构。

| prop | 类型 | 说明 |
| --- | --- | --- |
| `data` | object / JSON 字符串 | 完整配置（原组件 props 对象）；下方独立 prop 优先级更高 |
| `eyebrow` | string | 顶部大写小标题，缺省 `PIPELINE` |
| `title` | string | 必填，组件标题（缺失或无 `cases` 时显示 `Invalid props` 占位） |
| `footerLeft` / `footerRight` | string | 底部等宽规格栏左右文字，均为空时不渲染 |
| `replayLabel` / `nextLabel` | string | 「重跑」与「下一案例」按钮文案，缺省 `↻ 重跑扫描` / `下一案例` |
| `initialCase` | number | 初始案例索引，越界自动收敛到有效范围 |
| `cases` | array | 必填，案例列表，见下方字段 |
| `blockId` | string | 富文本块锚点 ID；缺省由 `title|eyebrow` 派生 8 位稳定 ID |

`cases[]` 字段：

- 公共：`num`、`label`、`badge`、`tone`（`ok/op/warn/err`）、`gaugeMain`、`gaugeSub`、`summary`、`intakeRight`、`intakeLeft: [{ k, v, tone? }]`、`intakeCounter: { label, text, filled, total, tone? }`、`items[]`
- `items[].type = 'phase'`：`symbol`、`title`、`note`，渲染为阶段分隔带
- `items[].type = 'gate'`：`symbol`、`text`、`tag`、`tone`、`revealAfterStation`（缺省为此前最后一个站点），渲染为闸门带
- 其余为站点：`num`、`name`、`meta`、`detail`、`metric`、`strikeMetric`、`weight`（0–100 底部比例条）、`state`（`ok/op/warn/err/cascade/skip/append`）、`status`

交互与原版一致：点击顶部案例页签或「下一案例」循环切换，点击「重跑」逐站扫描（每站 80ms 进入 `scanning / 校验中`，60ms 后落定目标状态并按 `revealAfterStation` 揭示闸门）；`prefers-reduced-motion: reduce` 时跳过动画直接落定。`data-theme` 跟随博客 `colorMode`，SSR 首屏输出初始案例的终态。窄容器（`@container (max-width: 520px)`）下案例页签变 2 列、站点行改为上下两行；样式采用 `var(--font-basic)` / `var(--font-monospace)` 与博客字体一致。

数据与示例见 `content/previews/pipeline-machine.md`（三个实例直接取自原文），字数组件可见字段由 `remark-plugins/remark-blob-reading-time.ts` 计入 `readingTime`。

---

## 3. Prose 覆盖

Nuxt Content 会渲染标准 Markdown 元素，本项目覆盖了四个：

| 组件 | 覆盖对象 | 关键行为 |
| --- | --- | --- |
| `ProseA` | `<a>` | 域名图标、外链 tip、渐变下划线、图片链接适配 |
| `ProseCode` | 行内 `<code>` | 可选复制按钮、按语言懒高亮、`@supports` 半透明底 |
| `ProsePre` | 代码块 `<pre>` | 文件名/语言/操作栏、折叠、行号、diff 高亮、复制、换行切换 |
| `ProseTable` | `<table>` | 表头吸附、横向滚动/自动换行切换、滚动遮罩 |

写覆盖组件的约束：

- props 必须兼容 Nuxt Content 传入的原始属性（`code`、`language`、`filename`、`meta`、`class`）。
- 必须能接受**没有 language** 的内容（`ProseCode` 的 `language?`）。
- 必须在 SSR 下输出可读文本，客户端再增强（高亮、复制按钮）。
- 不要在这些组件里假设自己一定在 `.article` 内。

---

## 4. Frontmatter

字段由 `ArticleSchema` 定义，`content.config.ts` 里用 zod 校验并给默认值。

| 字段 | 类型 | 默认 | 说明 |
| --- | --- | --- | --- |
| `title` | string | — | 页面标题；列表卡片标题 |
| `description` | string | — | 摘要、SEO、卡片描述、订阅源 |
| `date` | string | — | 创建时间（`YYYY-MM-DD HH:mm:ss` 或 ISO） |
| `updated` | string | — | 更新时间；与 `date` 差异显著时才展示 |
| `published` | string | — | 发布/公开时间；与 `date`（创建时间）区分，sitemap 的 `lastmod` 依次取 `updated` → `published` → `date` |
| `categories` | string[] | `['未分类']` | **第一个**是主分类，决定图标与颜色 |
| `tags` | string[] | `[]` | 标签 |
| `type` | `'tech' \| 'story'` | `'tech'` | 文章版式，映射为 `.md-tech` / `.md-story` |
| `image` | string | — | 封面；同时用于卡片、页头、OG |
| `recommend` | number | — | 非空则进首页精选轮播，值越大越靠前 |
| `references` | `{title, link}[]` | — | 参考链接 |
| `draft` | boolean | `false` | 草稿 |
| `permalink` | string | — | 自定义链接；会覆盖文件路由 |
| `readingTime` | object | 自动 | 由 `remark-reading-time` 注入，**不要手写** |

### 页面外观字段

以下字段写作时放在 frontmatter **顶层**（与 `content/theme.md` 一致），运行时通过 `post.meta` 读取：

| 字段 | 类型 | 默认 | 说明 |
| --- | --- | --- | --- |
| `aside` | string[] | `['toc']` | 右栏 widget 列表，支持 `toc`、`blog-log`、`blog-stats`、`meta-aside-*` |
| `hideInfo` | boolean | — | 隐藏页头日期/分类/字数 |
| `coverDim` | boolean | — | 封面压暗（`brightness(0.75)`） |
| `coverFilter` | string | — | 自定义 CSS `filter`，优先级高于 `coverDim` |

`post.meta.slots` 由插件写入，作者不可手填。

---

## 5. `meta-*` 插槽

文章里写的 `::meta-aside-xxx` 不会渲染在正文，而是被 `rehype-meta-slots` 抽走，挂到 `post.meta.slots`。

```md
---
aside: [toc, meta-aside-github]
---

::meta-aside-github{title="项目仓库"}
:::link-card
---
title: L33Z22L11/blog-v3
link: https://github.com/L33Z22L11/blog-v3
---
:::
::
```

渲染链路：

```
rehype-meta-slots          把 <meta-aside-github> 从正文摘掉 → file.data.slots.github
  ↓
article meta.slots         随内容一起返回
  ↓
pages/[...slug].vue        asideWidgetNames = post.meta.aside
  ↓
useWidgets                 'meta-aside-github' → h(LazyBlogWidget, slots.props, ContentRenderer)
```

规则：

- 名字格式固定 `meta-aside-<name>`，`<name>` 与 `aside` 数组中的字符串一致。
- 属性会透传给 `BlogWidget`（`title`、`card` 等），所以**属性名要符合 `BlogWidget` 的 props**。
- 正文里的 `::meta-*` 必须成对闭合，且不能嵌在其它 MDC 容器里（它在 AST 顶层被摘取）。
- 新增 widget 类型时，优先用 `meta-aside-*` 而不是往 `rawWidgets` 里加组件——前者不需要改代码。

---

## 6. demo 代码块

````md
```demo
::alert{type="tip"}
这是一个可交互示例
::
```
````

渲染为「组件 / 语法」双 Tab（`content/Demo.vue`）：

- Tab 1：`ContentRenderer` 渲染示例（走完整 MDC 处理）。
- Tab 2：`ProsePre` 渲染源码（`language="mdc"`）。

配置项（写在代码块 info 上）：

| 写法 | 作用 |
| --- | --- |
| `demo` | 默认 |
| `demo wrap` | 源码自动换行 |
| `demo expand` | 源码默认展开（不折叠） |

**嵌套围栏**：示例里含代码块时，外层用更多反引号：

`````md
````demo
```ts
const a = 1
```
````
`````

---

## 7. MDC 语法速查

### 行内属性

```md
::alert{type="warning" title="注意"}
内容
::
```

### YAML 属性块（复杂对象/数组）

```md
::link-card
---
title: 组件样式示例
link: /previews/example
class: gradient-card active
---
**使用必读**
::
```

### 布尔简写

```md
::folding{open}
::alert{card}
```

### 嵌套

```md
::::meta-aside-bar
:::link-card
---
title: 嵌套容器
---
:::
::::
```

外层比内层多一个冒号。

### 具名插槽

```md
::tab
---
tabs:
  - 组件
  - 语法
active: 1
---
#tab1
组件内容
#tab2
语法内容
::
```

### 通用容器

```md
::div{class="my-wrapper"}
...
::
```

---

## 8. 内容组件设计规则

1. **props 必须可序列化**：string / number / boolean / array / object。禁止函数、组件、Symbol。
2. **默认值要合理**：Markdown 作者不写属性时，组件也要成立（`Alert` 默认 `type="tip"`）。
3. **不依赖页面上下文**：不读 `useRoute()`、不读 `useArticle()`、不假设自己在 `.article` 里。
4. **不 `await` 数据**：内容组件在渲染期同步执行，异步数据会破坏 SSG。
5. **首屏必须是可读文本**：高亮、图表、灯箱都是增强，不能是渲染前提。
6. **样式自包含**：内容组件会被放进任意版式（tech/story），不要依赖父级的字号或颜色假设。
7. **不要输出 `<h1>`**：会破坏文章标题层级。
8. **块级元素不能进 `<p>`**：`Pic` 用 `<figure>` 就是为此（见下节）。

---

## 9. 已知坑（都带注释在代码里）

| 位置 | 现象 | 原因 | 规避 |
| --- | --- | --- | --- |
| `content/Tab.vue` | 插槽里的代码缩进被吞 | MDC 解析器处理缩进块的行为 | 注释已标注；复杂示例用 `demo` 而非 `tab` |
| `content/Pic.vue` | 水合不匹配 | `<ProseImg>` 被 `<p>` 包裹，内含块级元素时浏览器自动闭合 | 用 `<figure>` 包裹，不用 `<div>` |
| `content/Mermaid.vue` | 图表被清空 | mermaid 按 `.mermaid` 类名扫描页面 | 容器类名用 `.mermaid-diagram` |
| `content/ProsePre.vue` | 代码首行多出空行 | `<pre>` 前的换行会被计入 | `<pre>` 前不换行（代码里有注释说明） |
| `remark-code-component` | 代码块变成组件不生效 | 语言名不匹配 | 只映射 `mermaid`、`music-abc`，新增要改 `nuxt.config.ts` |
| `rehype-meta-slots` | `meta-*` 内容出现在正文 | 不在 AST 顶层 | 放在文档任意顶层位置，不要嵌容器 |

---

## 10. 文章写作约定（与组件相关部分）

- 图片一律 `::pic`，带 `caption`；需要缩放保持默认 `zoom`。
- 提示用 `::alert{type=...}`，不要手写 `<div class="alert">`。
- 折叠用 `::folding`，不要用 HTML `<details>`。
- 时间线用 `::timeline`，每条用 `{标题}` 语法。
- 引用用 `::quote`，需要作者署名时用插槽。
- 链接卡片用 `::link-card`（站内/站外都可）。
- 视频用 `::video-embed`，不要直接贴 `<iframe>`。
- 需要右栏信息卡时用 `::meta-aside-*`，不要往正文塞卡片再 `position: fixed`。

---

## 11. 新增一个内容组件的检查表

- [ ] 文件在 `app/components/content/`，名字 PascalCase，MDC 名 kebab-case
- [ ] props 全部可序列化，有合理默认值
- [ ] 不读路由、不读文章上下文、不 `await`
- [ ] 首屏输出可读文本，客户端只做增强
- [ ] 样式只用令牌，`scoped`
- [ ] 窄屏、暗色、RTL 正常
- [ ] 在 `content/previews/example.md` 里补一段用法示例
- [ ] 在 `docs/07-content-mdc.md` 的组件表里登记
