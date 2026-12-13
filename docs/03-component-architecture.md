# 03 · 组件架构

> 屎山的第一大来源不是代码丑，而是**边界错**：数据在组件里查、状态在两处存、样式跨三层覆盖。
> 本章定义「什么代码该住哪个组件」，以及组件之间如何说话。

---

## 1. 七个目录，七种角色

| 目录 | 角色 | 允许做 | 禁止做 | 典型组件 |
| --- | --- | --- | --- | --- |
| `partial/` | 原子件，无业务语义 | 受控交互、纯展示、通过封装好的 composable 参与布局（如 `useAvoidTarget`） | 直接读写 store、查数据、依赖路由 | `Button`、`Toggle`、`Slider`、`Pagination`、`Secret` |
| `content/` | Markdown 可用组件 | 展示、轻交互（含通过 `modalStore` 打开灯箱）、序列化 props | 依赖页面上下文、`await` 数据、读写业务 store | `Alert`、`CardList`、`Tab`、`Pic`、`Mermaid` |
| `blog/` | 站点骨架 | 布局、全局浮层、导航 | 承载文章业务逻辑 | `BlogSidebar`、`BlogAside`、`BlogPanel`、`BlogFooter` |
| `novel/` | 小说域 | 小说卡片、筛选、目录、阅读区 | 直接查内容库（由页面注入） | `NovelCard`、`NovelFilter`、`NovelWikiPanel`、`NovelReader` |
| `post/` | 文章域 | 文章列表/页头/归档/评论 | 通用能力（该下沉到 `util`） | `Article`、`PostHeader`、`Slide`、`Comment` |
| `util/` | 通用渲染件 | 渲染策略、协议适配 | 业务判断、`useAppConfig` 里的业务配置 | `Date`、`Img`、`Link`、`ListTransition` |
| `widget/` | 右栏卡片 | 组合展示、单次数据获取 | 布局定位（由 `BlogWidget` 负责） | `Toc`、`BlogStats`、`BlogTech`、`Empty` |
| `popover/` | 浮层 | 焦点管理、键鼠交互 | 常驻布局 | `Search`、`Lightbox`、`SearchItem` |

### 一条硬边界

```
page（装配数据 + 布局插槽）
  └─ 业务组件（post / widget）
       └─ 通用件（util / partial）
            └─ 原语（DOM + CSS）
```

**下层永远不知道上层的存在**。`partial/Button` 不认识 `useLayoutStore`；`util/Date` 不认识文章。

---

## 2. 命名映射

| 文件 | 注册名 | 根类名 | 说明 |
| --- | --- | --- | --- |
| `partial/Button.vue` | `ZButton` | `.z-button` | `prefix: 'Z'` 来自 `nuxt.config.ts` |
| `partial/Toggle.vue` | `ZToggle` | `.z-toggle` | 同上 |
| `content/ProsePre.vue` | `ProsePre` | `.z-codeblock` | 覆盖 Prose，类名沿用原语前缀 |
| `post/Article.vue` | `PostArticle` | `.article-card` | 业务语义类名 |
| `widget/Toc.vue` | `WidgetToc` | `.toc` | 由 `BlogWidget` 包裹 |
| `blog/BlogHeader.global.vue` | `BlogHeader` | `.blog-header` | `.global.vue` = 全局注册 |
| `util/Date.vue` | `UtilDate` | 无根类 | 纯渲染，不承担样式钩子 |
| `content/Alert.vue` | MDC `::alert` | `.alert` | Markdown 侧不带 `Content` 前缀 |

**类名规则**：

- `z-*` 表示「本仓库自有的原语」，需要独立命名空间避免与文章内联 HTML 冲突。`partial/` 下的组件默认如此（`ZButton` → `.z-button`），`ZPagination` 用 `.pagination` 是历史例外。
- 业务组件用语义名（`.article-card`、`.post-header`、`.blog-widget`），不用 `z-`。
- 状态类用形容词：`.active`、`.show`、`.collapsed`、`.is-empty`、`.has-cover`。
- 不写工具类（除 `reusable.css` 已登记的几个），不要在模板里堆 `mt-4 flex items-center` 这种风格。

---

## 3. 组件文件内部顺序

```vue
<script setup lang="ts">
// ① 类型导入
import type { ArticleProps } from '~/types/article'

// ② 依赖导入（含 Lazy 组件）
import { orderBy } from 'es-toolkit/array'

// ③ 编译期声明
defineOptions({ inheritAttrs: false })

// ④ 契约：props → emits → model → slots
const props = withDefaults(defineProps<ArticleProps & { useUpdated?: boolean }>(), {
	useUpdated: false,
})
const emit = defineEmits<{ select: [path: string] }>()
const open = defineModel<boolean>('open', { default: false })

// ⑤ 配置与映射表
const appConfig = useAppConfig()

// ⑥ 本地状态
const isOpen = ref(false)

// ⑦ 派生状态
const showAllDate = computed(() => isTimeDiffSignificant(props.date, props.updated))

// ⑧ 方法
function toggle() {
	isOpen.value = !isOpen.value
}

// ⑨ 生命周期 / 副作用
onMounted(() => { /* 增强，不是初始化数据 */ })

// ⑩ 暴露
defineExpose({ body })
</script>

<template>
<!-- ... -->
</template>

<style scoped>
/* ... */
</style>
```

顺序不是洁癖：它让「输入 → 状态 → 输出」在文件里物理对齐，review 时不用来回跳。

---

## 4. Props 设计

### 数量与形态

- **props 总数 ≤ 7**。现有上限是 `BlogWidget`（7 个）。超过 7 个，先问是不是该拆组件，或者该合并成配置对象。
- **布尔 props ≤ 5，且必须彼此正交**。互斥语义（`card` vs `flat`）一律合并成联合类型。

```ts
// ✗ 组合爆炸：flat + card + plain + compact
// ✓ 用联合类型收敛
defineProps<{ variant?: 'card' | 'flat' | 'plain' }>()
```

`BlogWidget` 是「可接受上限」的样本：`card` / `shrink` / `grayscale` / `dim` / `bgAside` 分别控制卡片底、滚动容器、灰度、透明度、背景图方位，彼此不互斥。**新增布尔前先确认它不和已有布尔构成无效组合**，否则改成 `variant`。

`content/Alert.vue` 用的是可接受的两布尔写法，因为它只有「卡片/扁平」一个维度，且第二个布尔是从配置派生的：

```ts
const props = withDefaults(defineProps<{
	type?: keyof typeof typeMap
	card?: boolean
	flat?: boolean
	// ...
}>(), { type: 'tip' })

const appConfig = useAppConfig()
const card = computed(() => appConfig.component.alert.defaultStyle === 'flat' ? props.card : !props.flat)
```

### 默认值

| 类型 | 写法 |
| --- | --- |
| 字符串/数字 | `withDefaults(..., { size: 10 })` |
| 布尔 | 默认 `false` 时**不写**；需要「未传」与 `false` 区分时用 `undefined` |
| 数组/对象 | `withDefaults(..., { list: () => [] })` |
| 函数 | `withDefaults(..., { tipTransform: String })`（默认恒等） |

三态布尔（`true` / `false` / 未传）是合法模式，但必须写注释：

```ts
withDefaults(defineProps<{
	/** 仅 macOS 默认显示图标 */
	icon?: boolean
}>(), {
	icon: undefined, // 未传 = 跟随平台；false = 强制不显示
})
```

### 可序列化

`content/` 下的组件 props 由 Markdown 传入（YAML / 行内 `{}`），**只能是 string / number / boolean / array / object**。
禁止函数、Symbol、组件实例作为 props：

```vue
<!-- ✗ MDC 无法序列化 -->
::chart{formatter=() => {}}

<!-- ✓ 传枚举，组件内部映射 -->
::chart{format="percent"}
```

### 不要透传地狱

props 经过 3 层还在往下传，说明该用 slot 或 provide/inject：

```vue
<!-- ✗ A → B → C 都在搬同一批 props -->
<PostCard v-bind="article" :show-category="showCategory" :use-updated="useUpdated" />

<!-- ✓ 让调用方直接塞内容 -->
<PostCard>
	<template #meta><UtilDate :date="article.date" /></template>
</PostCard>
```

---

## 5. v-model

统一用 `defineModel`，不要在 props/emits 里手写。

```ts
// 单值
const page = defineModel<number>({ required: true })

// 具名 + 默认值
const sortOrder = defineModel<ArticleOrderType>('sortOrder', { default: 'date' })

// 具名布尔
const show = defineModel<boolean>('show')
```

父组件写法必须与声明一致：

```vue
<ZPagination v-model="page" :total-pages="totalPages" />
<PostOrderToggle v-model:sort-order="sortOrder" v-model:is-ascending="isAscending" />
```

规则：

- 一个组件最多 3 个 model。超过说明它承担了多个表单职责，拆。
- 需要「本地草稿 + 提交时同步」时，不要用 model 双向绑定，改用 `:value` + `@change`。
- `defineModel` 的 `required: true` 只用于「没有它组件无法工作」的场景（分页页码、滑块值）。

---

## 6. Emits

```ts
const emit = defineEmits<{
	press: []
	select: [path: string]
}>()
```

- 用**元组类型**描述参数，不用对象（对象参数在模板里看不出顺序）。
- 事件名在模板里天然 kebab-case：`@press`、`@update:sort-order`。
- 不要把回调函数当 props 传（`onSave?: () => void`），Vue 的事件机制已经覆盖，且 props 回调会破坏 `v-on` 的类型推导。
- 事件只向上冒一层。孙子要通知爷爷，用「中间层透传 emit」或「状态上提到 store」，不要让爷爷监听 DOM。

---

## 7. Slots

```vue
<!-- 有默认内容 + 命名插槽 -->
<slot>{{ text }}</slot>
<slot name="action" />
```

规则：

- 命名插槽用短名词：`title`、`action`、`content`、`operation`、`caption`、`icon`。
- **插槽存在性判断**用 `$slots.x`，不要用 props 布尔：

```vue
<span v-if="$slots.action" class="seperator" />
<slot name="action" />
```

- 作用域插槽把「渲染权」交出去，同时保留数据控制权：

```vue
<!-- util/ListTransition.vue -->
<slot :items :state />
```

```vue
<UtilListTransition v-slot="{ items, state }" :items="listPaged" :state="sortOrder">
	<PostArticle v-for="article in items" :key="article.path" v-bind="article" />
</UtilListTransition>
```

- 需要类型或需要读取插槽内容的，用 `defineSlots`：

```ts
const slots = defineSlots<{ caption: () => any }>()
// 读取：作为 Lightbox 的兜底标题
caption: props.alt || props.caption || slots.caption
```

- 插槽内容为空时不要留空壳：`.badge-text:empty { display: none }`、`.widget-header:empty { display: none }`。

---

## 8. `defineExpose`

只在父组件**必须操作子组件 DOM 或测量值**时暴露，且只暴露一个句柄。

```ts
// widget/BlogWidget.vue
const body = useTemplateRef('widget-body')
defineExpose({ body })

// widget/Toc.vue 消费
const scrollableEl = useTemplateRef('toc')
useToc(toc, computed(() => scrollableEl.value?.body))
```

不要暴露方法让父组件「遥控」子组件内部状态——那是状态该上提的信号。

---

## 9. 属性继承与多根

单根组件默认继承 `$attrs`（`class`、`style`、`id`、事件监听），**不要关掉**。

多根组件必须显式关闭并手动分发，否则 `class` 会落到错误节点、事件监听会丢失：

```ts
defineOptions({ inheritAttrs: false })
```

```vue
<!-- post/PostHeader.vue：根节点已消费 class，属性往下发 -->
<div class="post-header" :class="{ 'has-cover': image }">
```

判断标准：

- 根节点就是「组件本体」→ 保持默认继承。
- 根节点是布局壳（外层定位容器）→ 关闭继承，把 `$attrs` 显式 `v-bind` 到内层。
- 多根（fragment）→ 必须关闭继承，否则 Vue 会警告。

---

## 10. 复用：四种手段，选最轻的

| 需求 | 手段 | 例子 |
| --- | --- | --- |
| 复用一段**逻辑**（无 UI） | composable | `usePagination`、`useCopy`、`useToc` |
| 复用一段**结构**（有 UI、无业务） | 子组件 | `partial/Button`、`util/Date` |
| 复用**渲染策略**（同一份数据多种呈现） | 作用域插槽 / `component :is` | `BlogHeader` 的 `tag`、`useWidgets` 的 `h()` |
| 复用**跨页面状态** | store | `useLayoutStore` |

### 不要过早抽象

同一段 JSX 出现 **3 次**再抽。2 次可能是巧合，抽早了会得到一个参数越来越多的怪物。
判断信号：抽出来的组件 props 里出现 `mode`、`type`、`variant` 三个以上分支，说明还没想清楚共同点。

### 组合优于继承

没有 `extends`、没有 mixin。需要共享行为就用 composable 组合：

```ts
const { copy, copied } = useCopy(codeInput)
const shiki = useShiki()
```

---

## 11. 动态组件与懒加载

### `component :is`

用于「同一位置渲染不同组件」，必须有兜底：

```vue
<component
	:is="to ? UtilLink : 'button'"
	:to
	class="z-button"
>
```

```vue
<!-- 页面 aside：按名装配 widget，缺失时渲染占位 -->
<component :is="widget.comp" v-for="widget in widgets" :key="widget.name" />
```

### `h()` 渲染函数

只在「组件本身是数据」时使用（widget 注册表）：

```ts
import { ContentRenderer, LazyBlogWidget } from '#components'

function renderMetaSlots(widgetName: WidgetName) {
	const slotsTree = metaSlots.value?.[widgetName.slice('meta-'.length)]
	return h(
		LazyBlogWidget,
		{ card: !slotsTree, ...slotsTree?.props },
		() => slotsTree ? h(ContentRenderer, { value: slotsTree }) : `${widgetName} 不存在`,
	)
}
```

### 懒加载三原则

1. **浮层一律 `Lazy*`**：`LazyPopoverSearch`、`LazyPopoverLightbox`，通过 `modalStore.use()` 打开。
2. **重库动态 `import()`**：`mermaid`、`plain-shiki`，并且先判断可见性（`useElementVisibility`）再加载。
3. **图标预载用 `v-show="false"`**：`<Icon v-show="false" name="tabler:check" />`，让切换时不闪。

---

## 12. provide / inject

只在「跨多层、且不适合放 store」时使用。必须用 `Symbol` 作 key，并提供默认值或空值兜底。

```ts
// composables/useLayoutSlotProvider.ts
const layoutSlotsKey = Symbol.for('dxup:layout-slots')

export function useLayoutSlotProvider() {
	return inject<LayoutSlotsProvider>(layoutSlotsKey)
}
```

规则：

- key 用 `Symbol.for('域:名称')`，避免字符串冲突。
- `inject` 返回值可能是 `undefined`，消费方必须处理（`if (layoutSlots) ...`）。
- 注入的是「能力」不是「状态快照」，不要 inject 一个会被替换的原始值。
- 已有 store 能解决时不要用 provide/inject，两套机制并存会导致状态来源不明。

---

## 13. 通信优先级

从高到低，能用上面的就不看下面的：

1. **props / emit** — 父子直连
2. **v-model** — 双向绑定
3. **slot** — 内容与渲染权下放
4. **provide / inject** — 跨层能力注入
5. **store** — 跨页面 UI 状态
6. **eventBus** — 仅用于「跨组件的时序协调」

`useEventBus('page-transition')` 是唯一合法的总线用法：页面转场需要在 `capture` / `finish` 两个时刻通知互不认识的组件（分页条、Panel）。**不要用它传业务数据**。

---

## 14. 浮层与层级的归属

| 浮层 | 打开方式 | 状态存放 |
| --- | --- | --- |
| 侧栏 / 右栏 / 搜索 / 灯箱 | `layoutStore.toggle('sidebar')` | `useLayoutStore.state` |
| 搜索 / 灯箱实体 | `modalStore.use(() => h(Lazy...))` | `@bikariya/modals` |
| 遮罩 | `<BlogMask v-model:show="..." />` | 由父级传入 |
| 悬浮按钮面板 | `<BlogPanel :has-aside="..." />` | `layoutStore` + `useAvoidTransform` |

规则：

- **不要在组件里写 `z-index` 数字**，统一用 `var(--z-index-popover)`；需要更高层用 `calc(var(--z-index-popover) + 1)`。
- 新浮层必须：`Escape` 可关闭（`layoutStore` 已统一处理）、点击遮罩关闭、打开时焦点进入、关闭后焦点归还。
- 浮层组件放在 `popover/`，不要在 `post/` 里内联一个 `position: fixed` 的大块。

---

## 15. 组件审查十问

新建或重构组件后，逐条自问：

1. 它能被放到另一个页面而不改一行代码吗？
2. 它的 props 里有几个是「为了兼容上一个调用方」而存在的？
3. 删掉它的 `<style>`，结构还说得通吗？（语义是否只靠 class 表达）
4. 它在 SSR 首屏和客户端挂载后渲染结果一致吗？
5. 它被快速切换 10 次，会留下未清理的监听/定时器/动画吗？
6. 它在 375px 宽度下会溢出吗？
7. 它在暗色下每个颜色都来自令牌吗？
8. 键盘用户能完成同样的操作吗？
9. `prefers-reduced-motion: reduce` 下它还动吗？
10. 如果明天要加一个 `size` 变体，需要改几个文件？

第 10 题答案 > 2，说明抽象层次不对。
