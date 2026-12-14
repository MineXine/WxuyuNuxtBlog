# 04 · 模板与可访问性

> 模板是组件的公开接口。这里写错，样式和交互都会跟着歪。
> 本章规则都能被肉眼检查，不依赖工具。

---

## 1. 骨架

```vue
<template>
<div class="blog-widget">            <!-- 根节点顶格 -->
	<hgroup class="widget-header">   <!-- 1 tab -->
		<slot name="title" />
	</hgroup>
</div>
</template>
```

- 根节点**顶格**，子级每层 1 tab。
- 单根优先。多根只在「布局碎片」时使用，并加注释说明为什么。
- 组件根节点必须带一个语义类名；纯渲染组件（`UtilDate`）除外。

---

## 2. 属性顺序

按「结构 → 标识 → 静态 → 动态 → 事件」排列：

```vue
<button
	v-for="(themeData, themeName) in appConfig.themes"
	:key="themeName"
	v-tip="themeData.tip"
	:aria-label="themeData.tip"
	:class="{ active: colorMode.preference === themeName }"
	@click="colorMode.preference = themeName"
>
```

| 优先级 | 内容 | 说明 |
| --- | --- | --- |
| 1 | `v-for` + `:key` | 紧邻，中间不插属性 |
| 2 | `v-if` / `v-else-if` / `v-else` | 不与 `v-for` 同元素 |
| 3 | `v-model` / `v-show` / 自定义指令 | — |
| 4 | 静态属性 | `class`、`type`、`name`、`role` |
| 5 | 动态绑定 | `:src`、`:class`、`:style`、`:aria-*` |
| 6 | 事件 | `@click`、`@keydown.enter` |

**换行**：≥ 4 个属性或含对象字面量就分行，每个属性独占一行，`>` 单独收尾。

---

## 3. 条件与循环

```vue
<!-- ✓ v-if 在 v-for 外层 -->
<template v-if="list.length">
	<PostArticle v-for="item in list" :key="item.path" v-bind="item" />
</template>

<!-- ✗ 同元素混用（ESLint 会警告，且优先级反直觉） -->
<PostArticle v-for="item in list" v-if="item.visible" />
```

`key` 的选择：

| 场景 | key |
| --- | --- |
| 内容列表 | 稳定业务 id（`article.path`、`item.id`） |
| 静态配置列表（导航、主题） | `index` 可以接受，但更好的是 `item.url` / `name` |
| 需要强制重建 | 显式加后缀：`` :key="`${path}:${name}`" `` |

```ts
// 文章页的 aside：同一组件跨文章复用，但目录状态要按文章隔离
:key="`${post?.path ?? route.path}:${widget.name}`"
```

**不要在模板里做过滤/排序**，那是 `computed` 的职责。模板只允许：布尔判断、简单属性访问、三元（短）。

---

## 4. 文本渲染

| 写法 | 何时用 |
| --- | --- |
| `{{ text }}` | 有混合内容、需要保留换行结构 |
| `v-text="text"` | 单一表达式，避免插值产生多余空白节点 |
| `v-html` | 仅限可信 HTML（`error.stack`、shiki 输出、mermaid svg），且必须注释来源 |

```vue
<!-- ✓ 单表达式用 v-text -->
<span v-text="label" />

<!-- ✓ 混合内容用插值 -->
<span class="tip">
	切换&emsp;
	<Key code="Enter" icon @press="openActiveItem" />
	选择
</span>
```

`v-html` 的三条约束：

1. 数据来源必须是本仓库生成或已转义（`escape()`、shiki、mermaid）。
2. 不得拼接用户输入。
3. 同一文件出现 2 处以上 `v-html`，必须加注释说明各自来源。

---

## 5. 图标

统一用 `<Icon>`（`@nuxt/icon`）：

```vue
<Icon name="tabler:pencil-minus" />
<Icon :name="copied ? 'tabler:check' : 'tabler:copy'" />
```

规则：

- 名字格式 `集合:图标`，常用集合：`tabler`、`ri`、`simple-icons`、`line-md`、`catppuccin`、`solar`。
- **尺寸由 CSS 控制**（`.iconify { font-size: 1.2em }`），不要写 `size` 属性。
- 图标是装饰时，父级有可读文本即可；图标是唯一内容时，必须给按钮加 `aria-label`。
- 需要方向翻转的用 `.rtl-flip`（`main.css` 已提供）。
- 需要预载的图标放一个 `v-show="false"`，避免切换时闪烁：

```vue
<Icon v-show="false" name="tabler:check" />
<Icon :name="copied ? 'tabler:check' : 'tabler:copy'" />
```

- 自定义 SVG 放 `app/assets/icons/`，在 `nuxt.config.ts` 的 `icon.customCollections` 注册。

---

## 6. 链接

**所有链接走 `UtilLink`**，它统一处理三种情况：

```vue
<UtilLink :to="item.url">…</UtilLink>
```

| 输入 | 渲染 | 场景 |
| --- | --- | --- |
| `to` 以 `#` 开头 | `<a href="#id">` | 页内锚点 |
| `to === undefined` | `<span>` | 纯文本（禁用态） |
| 其他 | `<NuxtLink>`，外链自动 `target="_blank"` | 站内/站外跳转 |

规则：

- 站内跳转不要写 `<a href>`，会丢预取和客户端路由。
- 锚点**必须**用 `<a href="#...">`，不要用 `<button @click="scrollTo">`——否则键盘用户拿不到焦点：

```vue
<!-- widget/Toc.vue -->
<a :href="`#${entry.id}`" :title="entry.text">{{ entry.text }}</a>
```

- 外链图标由 `ProseA` 统一加域名图标，业务组件不要重复加。
- `target="_blank"` 只在 `UtilLink` 内部判断，业务侧不手写。

---

## 7. 图片

三个层次，按用途选：

| 组件 | 用途 | 特点 |
| --- | --- | --- |
| `UtilImg` | 站点图片统一入口 | 站内图走 `NuxtImg` + 构建期 `ipxStatic`，外链/镜像图回退原生 `<img>`；按 `display-width` 生成 1x / 1.5x / 2x |
| `NuxtImg` | 底层图片组件 | 一般不直接使用；需要 IPX 能力时优先经 `UtilImg`，避免裸 `sizes` 产生 `0w` |
| `Pic` | Markdown 里的 `::pic` | 图注 + 灯箱放大 |

```vue
<UtilImg class="article-cover" :src="image" :alt="title" display-width="480" />
<Pic src="/a.png" caption="图注" width="800" />
```

规则：

- `alt` 必填。装饰图写 `alt=""`，不要省略。
- 尺寸约束用 props（`width`/`height`）而不是内联 `style`，`UtilImg` 会算 `max-width: min(100%, …)`。
- 灯箱只在 `Pic` 上开启（`zoom` 默认 `true`），业务组件不要自己 `modalStore.use` 一个 Lightbox。

---

## 8. 表单与键盘

```vue
<input
	v-model="word"
	type="search"
	class="search-input"
	placeholder="键入开始搜索"
	@keydown.up.prevent
	@keydown.down.prevent
>
```

- 键盘快捷键展示用 `<Key>`，不要手写 `<kbd>`：

```vue
<Key code="K" cmd prevent @press="layoutStore.toggle('search')" />
```

- 需要「点击可聚焦」的非按钮元素，加 `tabindex="0"` + `@keypress.enter`：

```vue
<span ref="tip-text" class="tip" tabindex="0" @keypress.enter="copy()">…</span>
```

- 可编辑文本用 `contenteditable="plaintext-only"` + `spellcheck="false"`，并阻止换行（`@beforeinput`）。
- 表单提交一律 `@submit.prevent`，不要依赖页面刷新。

---

## 9. 可访问性清单

| 要求 | 做法 | 反例 |
| --- | --- | --- |
| 图标按钮可读 | `aria-label="切换菜单"` | `<button><Icon name="tabler:menu" /></button>` |
| 装饰元素忽略 | `aria-hidden`（如 `Pic` 的 figcaption） | 让屏幕阅读器念图注两遍 |
| 隐藏层不可聚焦 | `inert` + `:inert="!hasAside"` | `display: none` 后又用 JS 显示 |
| 语义标签 | `<nav>`、`<main>`、`<section>`、`<figure>`、`<dl>`、`<menu>`、`<hgroup>` | 全用 `<div>` |
| 标题层级 | 页面一个 `h1`，组件内从 `h2` 起 | 组件里写 `h1` |
| 焦点可见 | 依赖 `:focus-visible`，不要 `outline: none` 了事 | `outline: 0` 无替代 |
| 跳过导航 | 布局已含 `<BlogSkipToContent>` | 自定义一套 |
| 区域命名 | `role="region" aria-label="Mermaid 图表"` | 无标签的滚动区 |
| 状态播报 | 分页 `:aria-label="`第${page}页，共${totalPages}页`"` | 只有视觉高亮 |

`inert` 的正确用法（`BlogAside`）：

```vue
<aside
	id="blog-aside"
	:class="{ 'show': layoutStore.state === 'aside', 'is-empty': !hasAside }"
	:inert="!hasAside"
>
```

---

## 10. 过渡与动画标记

| 标记 | 作用 | 谁消费 |
| --- | --- | --- |
| `data-transition-enter` | 首次入场使用原生动画 | `animation.css` |
| `data-transition-key` | 卡片与文章页头的共享快照匹配 | `article-transition.client.ts` |
| `data-article-transition` | 转场进行中，禁用其它动画 | 全局 CSS |
| `data-native-entered` | 已播放过原生入场，不重复 | 转场清理逻辑 |
| `data-list-key` | 列表重排动画的身份标识 | `ListTransition` |
| `data-changing` | 列表高度动画进行中 | `ListTransition` 样式 |

规则：

- `<Transition>` 的 `name` 必须是 `animation.css` 里已定义的（`float-in`、`collapse`、`aside`），不要临时造。
- `v-if` 与 `<Transition>` 配对；`v-show` 配 `<Transition>` 只在需要保留 DOM 时使用。
- 元素同时是「转场快照对象」时，`transition` 必须能被 `:root[data-article-transition] &` 关掉：

```css
#blog-panel {
	transition: transform 0.1s;

	:root[data-article-transition] & {
		transition: none !important;
		view-transition-name: article-panel;
	}
}
```

- 新组件如果参与页面转场，必须同时提供：`view-transition-name`、进入/退出的 `::view-transition-*` 规则、`prefers-reduced-motion` 兜底。

---

## 11. 模板反模式

```vue
<!-- ✗ 模板里做数据加工 -->
<div v-for="item in list.filter(i => i.visible).sort((a, b) => b.date - a.date)">

<!-- ✗ 模板里调用会创建新对象的函数（每次渲染新引用） -->
<div :style="getStyle()">

<!-- ✗ 用 index 作为可排序列表的 key -->
<PostArticle v-for="(item, i) in list" :key="i" />

<!-- ✗ 在模板里拼长表达式 -->
<span>{{ item.categories?.[0] ? item.categories[0] : '未分类' }}</span>

<!-- ✗ 内联样式覆盖设计令牌 -->
<span style="color: #f33">

<!-- ✗ 用 div 当按钮 -->
<div @click="submit">提交</div>

<!-- ✗ v-html 拼用户输入 -->
<div v-html="comment.content" />
```

对应的正确写法：

```vue
<div v-for="item in visibleSorted" :key="item.path">
<div :style="styleObject">
<PostArticle v-for="item in list" :key="item.path" />
<span>{{ categoryLabel(item) }}</span>
<span class="text-error">{{ message }}</span>
<button type="button" @click="submit">提交</button>
<div v-html="sanitizedHtml" />  <!-- 来源：shiki 输出 -->
```

---

## 12. 模板长度

- 单文件模板 ≤ 150 行。超过就抽子组件，或把重复结构改成 `v-for`。
- 单元素属性 ≤ 8 个。超过说明这个元素承担了太多逻辑，考虑拆。
- 嵌套 ≤ 5 层。第 6 层开始，阅读者已经不知道自己在哪个容器里。
