# 05 · 样式体系

> 本项目的样式是「令牌驱动 + 原生嵌套 + 组件内闭环」。
> 一个组件样式是否合格，只看一件事：**把所有 `<style>` 抽出来单独读，能不能看出它属于哪个组件、用什么主题、动多久。**

---

## 1. 令牌分层

```
① 调色板层  --c-*        颜色语义（文本、背景、边框、主色、状态色）
② 语义层    --ld-*       随明暗模式改变用途的槽位（卡片、模糊、激活、阴影）
③ 系统层    --font-* / --box-shadow-* / --motion-* / --z-index-*
④ 组件层    组件根选择器内自定义的 --xxx，只在本组件生效
```

**引用方向只能自上而下**：组件层可以读 ① ② ③，① 不允许引用组件层。

---

## 2. 颜色令牌

定义在 `app/assets/css/color.css`，`:root, .light` 与 `.dark` 两套。

| 令牌 | 用途 | 浅色 | 深色 |
| --- | --- | --- | --- |
| `--c-text` | 标题、强调 | 明度 0%（纯黑） | 明度 100%（纯白） |
| `--c-text-1` | 正文 | 明度 20% | 明度 90% |
| `--c-text-2` | 次要信息、元数据 | 明度 40% | 明度 70% |
| `--c-text-3` | 占位、禁用、分隔 | 明度 70% | 明度 50% |
| `--c-bg` | 最底层 | 明度 100% | 明度 7% |
| `--c-bg-1` | 页面背景（`body`） | 明度 98%，饱和度 20% | 明度 10% |
| `--c-bg-2` | 卡片内区块、代码块 | 明度 95% | 明度 14% |
| `--c-bg-3` | 更深一层（代码块底栏） | 明度 92% | 明度 18% |
| `--c-bg-soft` | 悬停、分隔、弱填充 | 20% 明度 / 10% 透明度 | 95% 明度 / 15% 透明度 |
| `--c-border` | 边框、描边 | 明度 91% | 明度 20% |
| `--c-bg-a50` | 半透明背景（悬浮面板） | 98% 明度 / 50% 透明度 | 10% 明度 / 50% 透明度 |
| `--c-bg-a80` | 半透明背景（抽屉、毛玻璃） | 98% 明度 / 80% 透明度 | 10% 明度 / 80% 透明度 |
| `--c-primary` | 主色、链接、激活 | 饱和度 100%，明度 55% | 饱和度 100%，明度 70% |
| `--c-primary-soft` | 主色弱化（选中底、高亮） | 60% 明度 / 15% 透明度 | 60% 明度 / 20% 透明度 |
| `--c-accent` | 次强调（渐变描边） | `hsl(180 70% 60%)` | 同（不随模式变化） |
| `--c-success` / `-soft` | 成功 | `#5A5` / `#3F32` | 同 |
| `--c-warning` / `-soft` | 警告 | `#D85` / `#F932` | 同 |
| `--c-error` / `-soft` | 错误 | `#D55` / `#F332` | 同 |

所有 `--c-*` 的色相都取自 `--hue-theme`（默认 `220deg`），修改它即可整站换色。**不要在组件里重定义 `--hue-theme`**。

### 语义层

| 令牌 | 含义 | 浅色取值 | 深色取值 |
| --- | --- | --- | --- |
| `--ld-bg-card` | 卡片表面 | `--c-bg` | `--c-bg-3` |
| `--ld-bg-blur` | 毛玻璃层 | `--c-bg-1` | `--c-bg-a80` |
| `--ld-bg-active` | 激活态填充 | `--c-bg` | `--c-primary-soft` |
| `--ld-shadow` | 阴影颜色 | `--c-bg-soft` | `--c-bg-a50` |

**为什么要有 `--ld-*`**：同一个「卡片」在浅色下是纯白，在深色下是抬升一级的灰。业务代码只写 `background-color: var(--ld-bg-card)`，不需要判断模式。

### 颜色使用规则

```css
/* ✓ 正文/标题/次要文本 */
color: var(--c-text);
color: var(--c-text-2);

/* ✓ 卡片表面 */
background-color: var(--ld-bg-card);

/* ✓ 悬停 */
background-color: var(--c-bg-soft);

/* ✓ 主色弱化底 + 主色字（激活态标准组合） */
background-color: var(--c-primary-soft);
color: var(--c-primary);

/* ✓ 半透明毛玻璃 */
background-color: var(--c-bg-a50);
backdrop-filter: blur(0.5rem);
```

禁止：

```css
color: #333;                       /* 裸色 */
color: rgb(0 0 0 / 60%);           /* 绕过令牌 */
background: white;                 /* 深色下刺眼 */
border-color: var(--c-text-1);     /* 该用 --c-border */
```

### 允许的字面颜色（穷举）

| 值 | 场景 |
| --- | --- |
| `#0003` | 遮罩层背景 |
| `#FFF` / `#FFF7` | 渐变蒙版（`mask-image`） |
| `#0003` / `#0005` | 封面图上的文字渐变底 |
| `white` | 封面图上的文字（`PostHeader.has-cover`） |
| `transparent` | 渐变端点 |

出现上表以外的字面颜色，必须在同一行写注释说明为什么不能用令牌。

### `color-mix` 与现代语法

需要「基于当前色的浅填充」时，用 `@supports` 渐进增强：

```css
background-color: var(--c-bg-2);

@supports (color: color-mix(in srgb, transparent, transparent)) {
	border-color: color-mix(in srgb, currentcolor 10%, transparent);
	background-color: color-mix(in srgb, currentcolor 5%, transparent);
}
```

注意：`currentColor` 在 `color-mix` 里会和 `--c-primary` 混错（`content/Alert.vue` 的注释记录过这个坑），需要混主色时直接写 `var(--c-primary)`。

---

## 3. 字体与排版

| 令牌 | 字体栈 | 用途 |
| --- | --- | --- |
| `--font-basic` | InterVariable → Noto Sans SC → sans-serif | 全局正文 |
| `--font-serif` | Noto Serif SC（含本地可变字体） | 故事类文章、引用 |
| `--font-creative` | DOUYINSANSBOLD-GB → InterVariable | 标题、数字、装饰性文本 |
| `--font-stroke-free` | 抖音体 → Inter → 苹方/雅黑 | 需要描边的大字（归档年份） |
| `--font-monospace` | JetBrains Mono → Cascadia → Consolas | 代码 |

对应的全局类（`reusable.css`）：

```css
.text-creative, .text-tech { font-family: var(--font-creative); font-weight: 550; }
.text-story { font-family: var(--font-serif); }
```

字号策略：

- 组件内**用 `em`**，跟随父级字号缩放。例：`.blog-widget { font-size: 0.9em }`，内部 `padding: 0.5rem` 仍用 rem。
- 页面级标题用 `em` 相对组件根，避免逐层 rem 换算。
- 正文排版在 `article.css` 统一控制（`.article` 下 `line-height: 1.8`、段落间距、列表、引用、图片、`hr`）。
- 文章版式差异通过根类切换：`.md-tech` / `.md-story`（由 `getPostTypeClassName(type, { prefix: 'md' })` 生成）。

---

## 4. 间距、圆角与单位

| 单位 | 用途 | 示例 |
| --- | --- | --- |
| `em` | 组件内部间距、图标尺寸、圆角 | `padding: 0.5em 0.8em` |
| `rem` | 页面级间距、栅格、固定装饰尺寸 | `margin: 1rem`、`border-radius: 1rem` |
| `px` | 1px 细线、极小值 | `border: 1px solid`、`box-shadow: inset 0 -0.15em` |
| `%` / `vw` / `vh` / `dvh` | 相对尺寸 | `width: 90%`、`height: 100dvh` |
| `clamp()` / `min()` / `max()` | 响应式约束 | `margin: clamp(1rem, 2rem, 5vh) 1rem` |
| `ch` | 与字符数相关的宽度 | `--fadeout-width: 3ch` |

圆角惯例：小控件 `0.2–0.3em`，卡片 `0.5em`，大容器 `0.8–1em`，胶囊 `1em`。
`round-cobblestone` 用 `corner-shape: superellipse(1.2)` 做「圆角石头」质感，需要 `@supports` 兜底。

---

## 5. scoped、穿透与选择器

### 默认 scoped

```css
/* 只作用于本组件模板内的元素 */
.pagination-num { width: 3em; }
```

### `:deep()` —— 只用于「别人的 DOM」

合法场景：

1. 第三方库渲染的节点（Twikoo、Tippy、Mermaid、Shiki）。
2. Nuxt Content 渲染的 Markdown 内容。
3. 子组件内部结构确实需要父级微调（应尽量避免）。

```css
/* 第三方：Tippy 的弹出层在组件外 */
:deep(~ [data-tippy-root] > .tippy-box) {
	padding: 0.3em;
	font-size: inherit;
}

/* 内容渲染：Shiki 生成的行 */
:deep(.line.highlighted) {
	background-color: var(--ld-bg-active);
}
```

规则：

- `:deep()` 里**不要再嵌 3 层以上**，否则等于在别人的 DOM 上盖房。
- 用 `:where()` 降权，避免和第三方样式打架：

```css
:deep(:where(.tk-preview-container, .tk-content)) { … }
```

- 覆盖第三方时必须写明「为什么」：

```css
/* 不可命名为 .mermaid：mermaid 会按此类名自动扫描并接管元素 */
.mermaid-diagram { … }
```

### `:global()`

只用于 `::view-transition-*` 这类无法被 scoped 命中的伪元素：

```css
:global(::view-transition-group(article-panel)) {
	border-radius: 0.5rem;
	z-index: 1;
}
```

### 选择器策略

| 手段 | 目的 | 示例 |
| --- | --- | --- |
| `:where()` | 权重归零 | `:where(menu, ol, ul):not([class])` |
| `> ` 子代 | 限制作用范围 | `.widget-body > .bg-img` |
| `&` 嵌套 | 表达状态 | `&.active`、`&:hover`、`&:empty` |
| `:has()` | 父级条件 | `&:has(> #blog-aside:not(.is-empty))` |
| 属性选择器 | 状态钩子 | `[data-article-transition]`、`[open]` |

**层级上限 3 层**（不含伪类）。超过就是结构设计问题。

---

## 6. 布局

- 主栅格在 `layouts/default.vue` 的 `#blog-root`：`grid-template-columns: var(--sidebar-width) minmax(0, 1fr) var(--aside-width)`。
- **逻辑属性优先**：`inset-inline-start`、`margin-inline-end`、`padding-inline`、`border-inline-start`。RTL 由 `--start` / `--end` 自动翻转。
- 需要裁剪 + 定位上下文时用 `contain: paint`，并注释：

```css
.post-header {
	contain: paint; /* overflow hidden + position relative */
}
```

- 溢出用 `overflow: clip`（不产生滚动容器）优先于 `hidden`。
- 横向滚动容器统一加 `scrollcheck-x`（滚动遮罩 + 细滚动条），纵向用 `scrollcheck-y`，隐藏滚动条用 `scrollbar-hidden`。
- 宽高比用 `aspect-ratio`，不要用 padding-top 黑魔法。
- 蒙版渐隐用 `mask-image: linear-gradient(to var(--end), transparent, #FFF 50%)`，方向跟随 RTL。

---

## 7. 响应式

只有三个断点，写在 `MIGRATION.md` 里，**不允许新增**：

| 名称 | 宽度 | 布局变化 |
| --- | --- | --- |
| phone | `528px` | 单列、封面图上置、Panel 双按钮横排 |
| mobile | `768px` | 侧栏变抽屉、右栏隐藏、页脚通栏 |
| tablet | `1080px` | 右栏隐藏、侧栏收窄 |

写法固定为「反向用 `not`」：

```css
/* 桌面（> 1080px） */
@media not (max-width: 1080px) {
	&:has(> #blog-aside:not(.is-empty)) { … }
}

/* 平板及以下（≤ 1080px） */
@media (max-width: 1080px) {
	position: fixed;
}
```

为什么不写 `min-width`：项目里既有「仅桌面」也有「仅窄屏」，用同一组 `max-width` 数字 + `not` 比维护两套阈值更不容易错。

补充：

- 矮屏用 `@media (max-height: 528px)`（Panel 布局）。
- 容器查询用于「组件在窄容器里换布局」：`container-type: inline-size` + `@container (max-width: 528px)`（`post/Article.vue`）。
- 高分屏用 `@media (max-resolution: 1.2dppx)`（字体栈微调）。

---

## 8. 动效

### 令牌

| 令牌 | 值 | 用途 |
| --- | --- | --- |
| `--motion-duration` | `0.3s` | 常规进出场 |
| `--motion-fade-duration` | `0.2s` | 纯淡入淡出 |
| `--motion-exit-duration` | `0.1s` | 退场 |
| `--motion-delay` | `0.05s` | 列表逐个延迟 |
| `--motion-easing` | `ease-out` | 默认缓动 |
| `--max-bezier-to-full` | `cubic-bezier(0.5, 0, 1, 0.5)` | 展开 |
| `--max-bezier-to-collapse` | `cubic-bezier(0, 0.5, 0.5, 1)` | 收起 |
| `--delay` | `0.2s` | 遮罩/浮层 |
| `--float-distance` | 组件内覆盖，默认 `12px` | 浮入距离 |

### 写法

```css
.article-card {
	animation: float-in var(--motion-duration) var(--motion-easing) var(--delay, 0s) backwards;
}

.pagination {
	transition: max-width 0.2s var(--max-bezier-to-full);
}
```

规则：

- **写明过渡属性**。`transition: all 0.2s` 只允许出现在小型交互件（按钮、标签、图标）上。
- 时长从令牌取，不要写 `0.37s` 这种随手值。
- `keyframes` 命名 kebab-case：`float-in`、`content-in`、`widget-in`、`article-radius`、`scrollcheck-x`、`vf-weight`。
- 交错动画用 `--delay` + `getFixedDelay(index * 0.05)`，不要为每个元素写一条规则。
- 布局动画优先用 WAAPI（`ListTransition`、`animateBetweenRects`），CSS 只做声明式过渡。

### 必须尊重减少动效

新动画必须加进 `animation.css` 的清单：

```css
@media (prefers-reduced-motion: reduce) {
	#blog-sidebar,
	#blog-aside,
	.article-card,
	/* 新增的动画类名追加到这里 */
	{
		transition: none !important;
		animation: none !important;
	}
}
```

JS 侧判断：

```ts
const reducedMotion = usePreferredReducedMotion()
const immediate = reducedMotion.value === 'reduce' || document.documentElement.hasAttribute('data-article-transition')
```

### View Transition

页面转场是**契约最脆弱**的部分，改动前必读 `plugins/article-transition.client.ts`。

- 快照名固定为：`article-hero`、`article-body`、`article-aside`、`article-navigation`、`article-panel`、`article-pagination`。
- 参与转场的元素必须有 `data-transition-enter`（入场）或 `data-transition-key`（共享元素匹配）。
- 转场期间根元素有 `data-article-transition`，所有 CSS 过渡/动画必须能被它关掉。
- 新增快照名要同时在 `animation.css` 补 `::view-transition-*` 规则，并处理 WebKit 的整页快照分支。

---

## 9. 暗色模式

- 实现方式：`@nuxtjs/color-mode`，`classSuffix: ''`，根元素挂 `.light` / `.dark`。
- 组件**不需要写 `.dark &`**，只要用 `--c-*` / `--ld-*`，两套值自动生效。
- 需要针对模式微调时（例如图片滤镜），才写：

```css
.light .iconify[class*="i-catppuccin:"] {
	filter: invert(0.7) hue-rotate(180deg) saturate(4);
}
```

- `color-scheme` 已由 `color.css` 声明（浅色 `only light`，深色 `dark`），组件不要重复设置。
- 新增状态色必须同时给出 `-soft` 变体，否则深色下会过曝。

---

## 10. RTL

| 需求 | 写法 |
| --- | --- |
| 左右定位 | `inset-inline-start` / `inset-inline-end` |
| 内外边距 | `margin-inline`、`padding-inline` |
| 边框方向 | `border-inline-start` |
| 位移方向 | `var(--transform-start-far)` / `var(--transform-end-far)` |
| 渐变方向 | `to var(--end)` |
| 图标镜像 | `.rtl-flip` |

主样式在 `main.css` 定义 `--start` / `--end`，`:dir(rtl)` 下互换。组件不要自己写 `[dir="rtl"] &`。

---

## 11. 样式该放哪儿

| 内容 | 位置 |
| --- | --- |
| 令牌、重置、字体、正文排版 | `app/assets/css/*.css` |
| 可复用的卡片/滚动/文本工具类 | `app/assets/css/reusable.css` |
| 布局栅格 | `layouts/default.vue` 的全局 `<style>` |
| 组件私有样式 | 组件 `<style scoped>` |
| 文章内联样式 | 不写；用 `article.css` 的元素选择器统一控制 |

新增全局类的前提：**至少 2 个互不相关的组件需要它**，并且命名符合现有风格（`reusable.css` 里的清单就是白名单）。

---

## 12. 样式反模式

```css
/* ✗ 裸色 + 裸层级 + 裸时长 */
.alert { color: #f33; z-index: 999; transition: 0.3s; }

/* ✗ 用 !important 压第三方 */
.tippy-box { padding: 0 !important; }

/* ✗ scoped 里改全局标签 */
button { padding: 1em; }        /* 会命中所有子组件按钮 */

/* ✗ 无意义的深层嵌套 */
.panel .panel-inner .panel-body .panel-body-content .item { … }

/* ✗ 在组件里重定义调色板 */
:root { --c-primary: red; }

/* ✗ 用 display:none 隐藏可交互层（丢失 a11y） */
.drawer { display: none; }
```

对应的正确写法：

```css
.alert { color: var(--c-error); }
.tippy-box { padding: 0; }                 /* 提升选择器或在全局覆写 */
.panel > button { padding: 1em; }          /* 限定作用域 */
.item { … }
/* 组件内只允许重定义局部变量，且限定在根选择器 */
.alert { --c-bg-2: color-mix(in srgb, var(--c-primary) 8%, var(--ld-bg-card)); }
```

---

## 13. 样式审查五问

1. 颜色里有几个是裸值？除允许清单外应为 0。
2. `:deep` 用了几次？超过 3 次说明组合方式有问题。
3. 选择器最深几层？> 3 层重写。
4. 新动画进了 `prefers-reduced-motion` 清单吗？
5. 把组件放到 320px 宽、深色、RTL、减少动效四个条件下，还成立吗？
