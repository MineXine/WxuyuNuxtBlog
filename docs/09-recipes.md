# 09 · 模板代码

> 复制、改名、填逻辑。不要从零开始写结构——结构由规范决定，不由当下心情决定。

---

## 1. 原子组件（`partial/`）

文件名 `partial/Chip.vue` → 注册名 `<ZChip>` → 根类 `.z-chip`。

```vue
<script setup lang="ts">
export interface ChipProps {
	text?: string
	icon?: string
	active?: boolean
	size?: 'small' | 'medium'
}

withDefaults(defineProps<ChipProps>(), {
	size: 'medium',
})

const active = defineModel<boolean>('active', { default: false })
</script>

<template>
<button
	type="button"
	class="z-chip"
	:class="[size, { active }]"
	@click="active = !active"
>
	<Icon v-if="icon" :name="icon" />
	<slot>{{ text }}</slot>
</button>
</template>

<style scoped>
.z-chip {
	display: inline-flex;
	align-items: center;
	gap: 0.3em;
	padding: 0.2em 0.6em;
	border: 1px solid var(--c-border);
	border-radius: 1em;
	background-color: var(--c-bg-2);
	font-size: 0.9em;
	line-height: 1.4;
	color: var(--c-text-2);
	transition: color 0.2s, background-color 0.2s, border-color 0.2s;

	&:hover {
		border-color: var(--c-primary);
		color: var(--c-text);
	}

	&.active {
		border-color: transparent;
		background-color: var(--c-primary-soft);
		color: var(--c-primary);
	}

	&.small {
		padding: 0.1em 0.4em;
		font-size: 0.8em;
	}
}
</style>
```

要点：`export interface` 便于复用；`defineModel` 具名布尔；状态类 `.active`；颜色全走令牌。

---

## 2. 内容组件（`content/`）

文件名 `content/Steps.vue` → Markdown 写 `::steps`。

```vue
<script setup lang="ts">
const props = withDefaults(defineProps<{
	start?: number
	compact?: boolean
}>(), {
	start: 1,
})

const start = computed(() => Math.max(1, props.start))
</script>

<template>
<ol class="steps" :class="{ compact }" :start="start">
	<slot />
</ol>
</template>

<style scoped>
.steps {
	display: grid;
	gap: 0.6em;
	margin: 1em 0;
	padding-inline-start: 1.6em;
	list-style: decimal;
	font-size: 0.9em;

	&.compact {
		gap: 0.2em;
	}

	:deep(> li) {
		padding-inline-start: 0.2em;

		&::marker {
			color: var(--c-primary);
			font-weight: bold;
		}
	}
}
</style>
```

Markdown 用法：

```md
::steps{start=2}
1. 安装依赖
2. 执行 `pnpm generate`
::
```

要求：props 可序列化、无异步、无路由依赖、首屏可读。

---

## 3. 右栏 widget（`widget/`）

文件名 `widget/Recent.vue` → `<WidgetRecent>`，在 `aside` 里用 `recent` 引用。

```vue
<script setup lang="ts">
const { data: posts } = useAsyncData('posts:recent', () => queryArticleIndex(), { default: () => [] })

const recent = computed(() => posts.value.slice(0, 5))
</script>

<template>
<BlogWidget title="最近更新">
	<menu class="recent-list">
		<li v-for="post in recent" :key="post.path">
			<UtilLink :to="post.path" class="recent-item">
				<span class="recent-title">{{ post.title }}</span>
				<UtilDate :date="post.updated || post.date" />
			</UtilLink>
		</li>
	</menu>
</BlogWidget>
</template>

<style scoped>
.recent-list {
	display: grid;
	gap: 0.2em;
}

.recent-item {
	display: flex;
	justify-content: space-between;
	gap: 0.5em;
	padding: 0.3em 0.4em;
	border-radius: 0.4em;
	font-size: 0.9em;
	color: var(--c-text-2);
	transition: background-color 0.2s, color 0.2s;

	&:hover {
		background-color: var(--c-bg-soft);
		color: var(--c-text);
	}

	> .recent-title {
		overflow: hidden;
		white-space: nowrap;
		text-overflow: ellipsis;
	}
}
</style>
```

要点：widget 自己取数（这是唯一允许在组件里 `useAsyncData` 的目录），但必须用**唯一缓存键**；外层由 `BlogWidget` 提供标题与卡片样式。

---

## 4. 页面（`pages/`）

```vue
<script setup lang="ts">
const appConfig = useAppConfig()
useSeoMeta({
	title: '标签',
	description: `${appConfig.title}的全部标签。`,
})

const { data: listRaw } = await useAsyncData('posts:index', () => queryArticleIndex(), { default: () => [] })
const { listSorted, sortOrder } = useArticleSort(listRaw)
const { page, totalPages, listPaged } = usePagination(listSorted, { bindQuery: 'page' })
</script>

<template>
<template #aside>
	<WidgetBlogStats />
</template>

<div class="tag-page proper-height">
	<UtilListTransition v-slot="{ items }" :items="listPaged" :state="sortOrder">
		<menu>
			<PostArticle
				v-for="article, index in items"
				:key="article.path"
				:data-list-key="article.path"
				v-bind="article"
				:to="article.path"
				:style="getFixedDelay(index * 0.05)"
			/>
		</menu>
	</UtilListTransition>

	<ZPagination v-model="page" sticky avoid :total-pages="totalPages" />
</div>
</template>

<style scoped>
.tag-page {
	margin: 1rem;
}
</style>
```

要点：

- `<template #aside>` 直接写在根级，不需要外层 `<template>` 包裹（`vue/valid-v-slot` 已对该目录关闭）。
- 数据管道顺序：`useAsyncData` → `useArticleSort` → `useArticleCategory` → `usePagination`。
- 列表项必须带 `:key`、`data-list-key`、`getFixedDelay`。

---

## 5. composable（`composables/`）

```ts
interface UseScrollProgressOptions {
	/** 小于该值时视为 0 */
	threshold?: number
}

/** 计算元素在视口内的滚动进度（0–1）。 */
export function useScrollProgress(target: MaybeComputedElementRef, options?: UseScrollProgressOptions) {
	const { threshold = 0.01 } = options || {}
	const { y } = useWindowScroll()
	const el = computed(() => unrefElement(target))

	const progress = computed(() => {
		const element = el.value
		if (!element)
			return 0
		const rect = element.getBoundingClientRect()
		const total = rect.height + window.innerHeight
		if (total <= 0)
			return 0
		const value = (window.innerHeight - rect.top) / total
		return value < threshold ? 0 : Math.min(1, Math.max(0, value))
	})

	return { progress }
}
```

要点：

- `MaybeRefOrGetter` / `MaybeComputedElementRef` 作为入参。
- options 对象 + 解构默认值。
- 返回对象；只返回 ref/computed。
- 不返回 DOM，不写样式。
- 有副作用时用 `useEventListener` / `onScopeDispose`。

---

## 6. store（`stores/`）

```ts
export type ReadingState = 'idle' | 'reading' | 'paused'

export const useReadingStore = defineStore('reading', () => {
	const state = ref<ReadingState>('idle')
	const progress = ref(0)

	function start() {
		state.value = 'reading'
	}

	function pause() {
		state.value = 'paused'
	}

	function reset() {
		state.value = 'idle'
		progress.value = 0
	}

	return { state, progress, start, pause, reset }
})
```

要点：id 与目录同名；setup 写法；state/派生/动作三段；只存跨组件需要的东西。

> 当前项目只有 `layout`、`search` 两个 store。新增 store 前先确认：这份状态**真的**需要跨页面存活吗？如果只是父子/兄弟组件共享，用 props 或 provide/inject。

---

## 7. 纯函数 + 测试

`shared/utils/math.ts`：

```ts
/** 把数值限制在 [min, max] 区间。 */
export function clamp(value: number, min: number, max: number) {
	return Math.min(max, Math.max(min, value))
}
```

`tests/utils.test.ts`（追加到已有文件或新建并登记）：

```ts
/* eslint-disable test/no-import-node-test -- Use Node's built-in runner without adding a test framework. */
import assert from 'node:assert/strict'
import test from 'node:test'
import { clamp } from '../shared/utils/math'

test('shared/utils/math clamps values into range', () => {
	assert.equal(clamp(5, 0, 10), 5)
	assert.equal(clamp(-1, 0, 10), 0)
	assert.equal(clamp(11, 0, 10), 10)
})
```

新建测试文件时，记得在 `tests/index.ts` 里 `import './utils.test'` 追加。

---

## 8. 样式块模板

```css
.component-name {
	/* 1. 局部变量 */
	--local-gap: 0.5em;

	/* 2. 布局 */
	display: flex;
	gap: var(--local-gap);
	position: relative;

	/* 3. 盒模型 */
	margin: 1em 0;
	padding: 0.5em 0.8em;
	border: 1px solid var(--c-border);
	border-radius: 0.5em;

	/* 4. 外观 */
	background-color: var(--ld-bg-card);
	box-shadow: var(--box-shadow-1);
	font-size: 0.9em;
	color: var(--c-text-1);

	/* 5. 交互 */
	transition: background-color 0.2s, box-shadow 0.2s;

	&:hover {
		box-shadow: var(--box-shadow-2);
	}

	&:focus-visible {
		outline: 2px solid var(--c-primary);
		outline-offset: 2px;
	}

	/* 6. 子结构 */
	> .component-body {
		min-width: 0;
	}

	/* 7. 状态 */
	&.active {
		background-color: var(--c-primary-soft);
		color: var(--c-primary);
	}

	/* 8. 响应式（只用三档） */
	@media (max-width: 528px) {
		--local-gap: 0.2em;
		padding: 0.4em;
	}
}
```

新动画加进 `animation.css` 的减少动效清单：

```css
@media (prefers-reduced-motion: reduce) {
	.component-name {
		transition: none !important;
		animation: none !important;
	}
}
```

---

## 9. 重构 diff 示例

### 反例：数据与视图糊在一起

```vue
<script setup lang="ts">
const route = useRoute()
const list = ref([])
const page = ref(Number(route.query.page) || 1)
const total = ref(0)

onMounted(async () => {
	const all = await queryCollection('content').all()
	total.value = Math.ceil(all.length / 10)
	list.value = all.slice((page.value - 1) * 10, page.value * 10)
})

watch(page, () => {
	router.replace({ query: { page: page.value } })
})
</script>
```

问题：组件查库、URL 与状态双份、无 SSG、`total` 计算错误（按全部内容而非文章）、切换时列表闪。

### 正例：管道化

```ts
// pages/index.vue
const { data: listRaw } = await useAsyncData('posts:index', () => queryArticleIndex(), { default: () => [] })
const { listSorted, sortOrder } = useArticleSort(listRaw, { bindOrderQuery: 'sort' })
const { category, categories, listCategorized } = useArticleCategory(listSorted, { bindQuery: 'category' })
const { page, totalPages, listPaged } = usePagination(listCategorized, { bindQuery: 'page' })
```

```vue
<template>
<UtilListTransition v-slot="{ items, state }" :items="listPaged" :state="sortOrder">
	<menu class="proper-height">
		<PostArticle
			v-for="article, index in items"
			:key="article.path"
			:data-list-key="article.path"
			v-bind="article"
			:to="article.path"
			:use-updated="state === 'updated'"
			:style="getFixedDelay(index * 0.05)"
		/>
	</menu>
</UtilListTransition>

<ZPagination v-model="page" sticky avoid :total-pages="totalPages" />
</template>
```

改动的本质：**把「取数 → 派生 → 分页 → 渲染」拆成四段，每段只做一件事。**

---

## 10. 提交信息模板

```
feat(component): 新增 ZChip 原子组件

- 支持 icon / text / active / size
- 颜色与间距全部使用设计令牌
- 已在 docs/03-component-architecture.md 登记

refactor(post): 列表项改为受控排序

- 行为不变：排序、分类、分页 URL 与视觉一致
- 移除 PostArticle 内部的日期派生，改由 useArticleSort 提供
- 同步 docs/06-state-and-data.md
```

范围词建议：`component`、`post`、`widget`、`style`、`content`、`config`、`docs`、`test`、`fix`。
