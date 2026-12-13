# 02 · 代码风格

> 目标：读任意一个文件，不需要先看作者是谁。
> 风格不是审美问题——它是**减少 diff 噪音**和**降低认知切换成本**的工程手段。

---

## 1. 文件骨架

### Vue 单文件组件

顺序固定为 **script → template → style**，三段都顶格写标签。

```vue
<script setup lang="ts">
const props = defineProps<{
	label?: string
}>()
</script>

<template>
<div class="z-toggle">
	<span v-text="label" />
</div>
</template>

<style scoped>
.z-toggle {
	user-select: none;
}
</style>
```

规则：

- 一律 `<script setup lang="ts">`；需要 JSX 时用 `lang="tsx"`（如 `post/Comment.vue`、`content/Timeline.vue`）。
- 没有 template 的纯逻辑组件可以省略 `<template>`；没有样式的组件不要留空 `<style>`。
- `<style>` 一律 `scoped`，唯一例外是 `layouts/default.vue`（带 `eslint-disable` 注释）。
- 不写 `<script>` + `export default` 的 Options API，除非需要 `name` 参与递归/缓存。

### TypeScript 模块

```ts
import type { ArticleProps } from '~/types/article'
import { groupBy } from 'es-toolkit/array'

interface GroupOptions {
	key: keyof ArticleProps
}

/** 一句话说明这个函数解决什么问题。 */
export function groupArticle<T extends ArticleProps>(list: readonly T[], options: GroupOptions) {
	// ...
}
```

顺序：类型导入 → 第三方导入 → 项目别名导入（`~~/`、`~/`、`#...`）→ 相对导入 → 类型/接口 → 常量 → 函数/导出。
导入块内**不插空行**，类型导入永远在最前。

---

## 2. 缩进与空白

| 载体 | 缩进 | 依据 |
| --- | --- | --- |
| `.vue` / `.ts` / `.css` | **Tab**（1 tab = 1 级） | `stylistic.indent: 'tab'`、`css-stylistic/indentation: tab` |
| Vue 模板 | 根节点顶格（0 缩进），子级 1 tab | `vue/html-indent: ['error', 'tab', { baseIndent: 0 }]` |
| `.json` | 2 空格 | `jsonc/indent` |
| `.yaml` | 2 空格 | `yaml/indent` |
| Markdown（`content/`） | 不约束 | `content/**` 规则放宽 |

模板顶格是**硬规则**，它在视觉上把「组件边界」和「DOM 层级」分开：

```vue
<template>
<div class="post-list">          <!-- 顶格：组件根 -->
	<PostArticle />               <!-- 1 tab：子级 -->
</div>
</template>
```

不要在模板里用空格对齐属性，多属性直接换行：

```vue
<button
	v-for="(themeData, themeName) in appConfig.themes"
	:key="themeName"
	:class="{ active: colorMode.preference === themeName }"
	@click="colorMode.preference = themeName"
>
```

**换行阈值**：属性 ≥ 4 个，或其中有对象/数组字面量，就换行；≤ 3 个短属性可单行。

---

## 3. 标点

| 位置 | 规则 | 示例 |
| --- | --- | --- |
| TS/JS 语句结尾 | **不写分号** | `const a = 1` |
| TS/JS 字符串 | 单引号 | `name: 'tabler:home'` |
| TS/JS 模板字符串 | 反引号，仅在需要插值或多行时使用 | `` `第${page}页` `` |
| Vue 模板属性 | 双引号 | `class="z-button"` |
| CSS 字符串 | 双引号 | `content: ""`、`font-family: "InterVariable"` |
| 多行对象/数组/参数 | 保留尾逗号 | 见下方 |
| 空行 | 段落之间最多 1 行；不连续空 2 行 | — |

```ts
const typeMap = {
	tip: {
		icon: 'tabler:note',
		color: '#3A7',
		title: '提醒',
	},
	info: {
		icon: 'tabler:info-circle',
		color: 'var(--c-text-1)',
		title: '信息',
	},
}
```

---

## 4. 命名

### 总表

| 对象 | 规则 | 示例 |
| --- | --- | --- |
| 目录 | kebab-case，按场景命名 | `components/post`、`assets/css` |
| 组件文件 | PascalCase，多词 | `BlogWidget.vue`、`ProsePre.vue` |
| 组件注册名 | 目录前缀 + 文件名；`partial` 加 `Z` | `ZButton`、`PostArticle`、`WidgetToc` |
| 页面 | kebab-case 或路由语法 | `[...slug].vue`、`archive.vue` |
| composable | `use` + 名词/动词 | `useArticle`、`usePagination`、`useAvoid` |
| store | `use` + 域 + `Store`，id 用域名 | `useLayoutStore` / `defineStore('layout', ...)` |
| 工具函数 | 动词开头 | `getDomain`、`isExtLink`、`formatBytes`、`toZonedTemporal`、`ensurePx`、`normalizeContentPath`、`queryArticleIndex` |
| 事件回调 | `on` + 事件 / 动词短语 | `onResultsUpdated`、`updateActiveIndex`、`focusInput` |
| 布尔变量 | 形容词/`is`/`has`/`should`/`can` | `isAscending`、`hasAside`、`shouldRender`、`canZoom` |
| 类型/接口 | PascalCase | `ArticleProps`、`UsePaginationOptions`、`MetaSlotsTree` |
| 泛型参数 | 单大写字母或语义名 | `T`、`S`、`RawWidgetName` |
| 模块级常量 | camelCase（与变量一致） | `typeMap`、`displayMap`、`timeIntervals`、`services` |
| 枚举 | PascalCase + PascalCase 成员 | `OicqAvatarSize.Size140` |
| CSS 类 | kebab-case，语义化 | `.article-card`、`.widget-header`、`.pagination-num` |
| CSS 状态类 | 简短形容词/过去分词 | `.active`、`.show`、`.collapsed`、`.is-empty`、`.has-cover` |
| CSS 变量 | 见 `05-style-system.md` | `--c-text-1`、`--ld-bg-card`、`--motion-duration` |
| `data-*` | kebab-case，表达契约 | `data-transition-key`、`data-list-key`、`data-native-entered` |
| 事件名 | kebab-case（模板中） | `@press`、`@update:sort-order` |

### 命名的三条硬约束

1. **不缩写**，除非是领域通用缩写（`toc`、`seo`、`api`、`url`、`img`）。
   `cfg`、`btn`、`evt`、`tmp` 一律禁止。
2. **同一概念只有一个词**。已经叫 `article` 就不要在别处叫 `post`；已经叫 `category` 就不要叫 `kind`。
   （历史遗留的 `post` 目录名保留，因为它对应「文章页」语义。）
3. **布尔不要用否定式**。`isNotEmpty` → `isEmpty` 的取反；`disabled` 而不是 `notEnabled`。

---

## 5. 导入

```ts
// 1. 类型导入（永远在最前）
import type { ArticleProps } from '~/types/article'
import type { TocLink } from '@nuxt/content'

// 2. 第三方
import { orderBy } from 'es-toolkit/array'
import { Temporal } from 'temporal-polyfill'

// 3. 项目别名
import blogConfig from '~~/blog.config'
import { UtilLink } from '#components'

// 4. 相对（仅同目录或父子目录，不跨两层）
import type { UtilImgProps } from '../util/Img.vue'
```

规则：

- 自动导入的 API（`computed`、`ref`、`useAppConfig`、`h`、`useTemplateRef`、`useEventListener`…）**不要手写 import**。
  `Key.vue` 里显式导入 `computed, ref` 是历史遗留，新代码不这样写。
- 组件优先用自动注册；只有在 `<component :is>` / `h()` 里才从 `#components` 显式导入，并且**用 `Lazy*` 变体**：

```ts
import { LazyPopoverLightbox } from '#components'
import { ContentRenderer, LazyBlogWidget } from '#components'
```

- 禁止 `../../` 跨两层相对导入，改用 `~/`。
- 不要为了「看起来整洁」把导入分类加空行——antfu 配置不要求，加了反而和全仓库不一致。

---

## 6. 注释

注释解释**为什么**，不复述**是什么**。

```ts
// ✓ 解释了反直觉的选择
// 页面异步数据完成后才会注册具名插槽；水合时必须保留原有 SSR 侧栏。
const layoutSlots = useLayoutSlotProvider()

// ✗ 复述代码
// 获取 layoutSlots
```

```css
/* ✓ 说明魔法数字的来源 */
/* 为底部悬浮面板的双按钮及底边距留出滚动空间。 */
padding-bottom: 9rem;

/* ✗ 无信息量 */
/* padding */
padding: 1rem;
```

规则：

- 注释语言：**中文**。标识符、缩写、第三方专有名词保留英文。
- 单行用 `//`，多行用 `/** */` 只在导出 API 上（JSDoc 会被编辑器提示）。
- `TODO:` 必须带可执行的动作和范围：`<!-- TODO: 点击后自主选择目标页面 -->`。
- `WARN:` / `BUG:` 用于标注已知陷阱，例如 `// WARN: 此处使用了非标准的 v-slot:default`。
- 删除代码时**连注释一起删**，不要留「已废弃」的注释块。
- 不要写「作者名 / 日期」这类会过期的信息，用 git。

### `@keep-sorted`

用于声明「这个对象/数组的键按字典序排列」，配合编辑器扩展自动维护：

```ts
// @keep-sorted
const rawWidgets = {
	LazyWidgetBlogLog,
	LazyWidgetBlogStats,
	LazyWidgetBlogTech,
	LazyWidgetCommGroup,
	LazyWidgetEmpty,
	LazyWidgetToc,
}
```

使用场景：配置对象、映射表、模块列表、ESLint 规则、优化依赖列表。
使用要求：**一旦加了这个注释，就必须真的有序**，否则下一个人排序时会产生大片无意义 diff。

---

## 7. 类型

### interface 还是 type

| 场景 | 选择 |
| --- | --- |
| 对象形状（props、options、返回值） | `interface` |
| 联合类型、映射类型、条件类型 | `type` |
| 需要被 `extends` / `implements` | `interface` |
| 需要 `satisfies` 校验的字面量 | 先定义 `type`，再用 `satisfies` |

```ts
export interface ButtonProps {
	variant?: 'button' | 'text'
	icon?: string
	text?: string
	to?: string
	desc?: string
	primary?: boolean
}

type TransformerOptions = Array<
	| 'ignoreColorizedBrackets'
	| 'ignoreRenderWhitespace'
	| 'ignoreRenderIndentGuides'
>
```

### 规则

- **不写 `any`**。确实无法建模时用 `unknown` + 类型守卫；不得不 `as any` 时，同行写注释说明原因。
- props 需要复用时**导出接口**，命名为 `<组件名>Props`：`UtilImgProps`、`ButtonProps`。
- 组件内私有类型不导出，就近定义在 `<script setup>` 顶部。
- 用 `satisfies` 校验配置，而不是 `as` 断言：

```ts
iconNav: [
	{ icon: 'tabler:home', text: '个人主页', url: blogConfig.author.homepage },
] satisfies NavItem[]
```

- 泛型组件用 `generic` 属性，不要用 `defineComponent`：

```vue
<script setup lang="ts" generic="T, S">
const props = defineProps<{ items: T[], state?: S }>()
</script>
```

- 全局类型扩展放在 `app/types/index.ts` 或插件文件里，用 `declare module`：

```ts
declare module 'vue' {
	interface GlobalComponents {
		Tooltip: typeof Tippy
	}
}
```

---

## 8. 函数与控制流

```ts
// ✓ 具名函数：便于堆栈定位与自引用
export function getPaginationIndicator(current: number, total: number, expand = 1) {
	// ...
}

// ✓ 回调、短小的局部变换用箭头
const listPaged = computed(() => toValue(list).slice(start, start + perPage))
```

规则：

- **早返回**，不要用 `else` 收尾：

```ts
// ✓
function getText() {
	if (typeof target === 'string')
		return target
	const el = unrefElement(target)
	if (el instanceof HTMLInputElement)
		return el.value
	return el?.textContent || ''
}

// ✗
function getText() {
	if (typeof target === 'string') {
		return target
	}
	else {
		// 缩进一路加深
	}
}
```

- 单函数 ≤ 40 行；嵌套 ≤ 3 层。超了就拆。
- 三元只在两个分支都很短时使用；嵌套三元禁止。
- 可选参数用默认值而不是 `if (x === undefined) x = ...`：

```ts
export function getWsrvGhAvatar(name = '', options: Record<string, any> = { size: 92 }) {
```

- `try/catch` 必须有兜底返回值，不允许空 catch：

```ts
try {
	return Temporal.ZonedDateTime.from(date)
}
catch {
	return Temporal.PlainDateTime.from(date).toZonedDateTime(blogConfig.timeZone)
}
```

- 不写 `async` 函数里没有 `await` 的情况（除非返回 Promise 透传）。

---

## 9. Vue 特有写法

| 需求 | 写法 | 不要用 |
| --- | --- | --- |
| 模板引用 | `useTemplateRef('name')` | `ref(null)` + 同名变量 |
| 双向绑定 | `defineModel<T>()` | `props.modelValue` + `emit('update:modelValue')` |
| 组件属性声明 | `defineProps<{...}>()` + `withDefaults` | 运行时 `props: {}` |
| 事件声明 | `defineEmits<{ press: [] }>()` | 字符串数组 |
| 插槽声明 | `defineSlots<{ caption: () => any }>()` | 无类型 |
| 暴露实例 | `defineExpose({ body })` | `expose()` |
| 关闭属性继承 | `defineOptions({ inheritAttrs: false })` | 模板里硬塞 `$attrs` |
| 计算属性 | `computed` | `watch` + 手动赋值 |
| 挂载检测 | `useMounted()` | `ref(false)` + `onMounted` |
| 窗口尺寸/滚动 | `useWindowScroll()`、`useElementSize()` | 手写 `addEventListener` |

**`defineProps` 的位置**：`<script setup>` 顶部，紧跟导入。props → emits/model → slots → 配置 → 状态 → computed → 方法 → 生命周期 → expose。这个顺序在 `content/ProsePre.vue`、`blog/BlogAside.vue` 里是标准范例。

---

## 10. 反面例子速查

```ts
// ✗ 组件里查数据
const { data } = await useAsyncData(() => queryCollection('content').all())

// ✗ 用 watch 同步两份状态
watch(() => props.value, v => local.value = v)

// ✗ 在模板里创建新对象（每次都触发更新）
<div :style="{ color: getColor() }">

// ✗ 数字魔法值
if (rows > 32) { /* 32 是什么？ */ }

// ✗ 把回调当 props 传
defineProps<{ onSave: () => void }>()

// ✗ 用 index 当 key 做可排序列表
<PostArticle v-for="(item, i) in list" :key="i" />
```

```css
/* ✗ 裸色 + 裸层级 */
color: #333;
z-index: 999;

/* ✗ 用 !important 打架 */
.title { color: var(--c-text) !important; }
```
