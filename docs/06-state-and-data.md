# 06 · 状态与数据

> 组件变屎山，80% 是数据流烂了：同一份数据三个来源、URL 状态和组件状态各存一份、SSR 和客户端渲染结果不一致。
> 本章定义「谁可以拿数据、谁可以存状态、什么时候同步」。

---

## 1. 五层职责

| 层 | 位置 | 可以 | 不可以 |
| --- | --- | --- | --- |
| **页面 page** | `app/pages/*.vue` | `await useAsyncData`、组合 composable、声明布局插槽、SEO | 复杂 DOM 操作、直接写样式细节 |
| **业务组件** | `components/post`、`components/widget` | 消费 props、局部交互状态、调用 composable | 直接查内容库（`queryCollection`）、定义路由级缓存键 |
| **composable** | `app/composables` | 组合 VueUse、派生状态、封装副作用 | 写 DOM 样式、返回组件实例、隐式 watch 全局 |
| **store** | `app/stores` | 跨页面 UI 状态、动作 | 存服务端数据副本、存 DOM 引用 |
| **纯函数** | `app/utils`、`shared/utils` | 计算、格式化、协议适配 | 读写响应式状态、访问 `window`（`app/utils` 也尽量避免） |

数据流向永远是**单向**：

```
Content / API → page（useAsyncData）→ props → 组件 → 事件 → 状态变更
```

---

## 2. composable 规范

### 签名

```ts
export function useArticle(path?: MaybeRefOrGetter<string | undefined>) {
	const contentPath = useContentPath(path)
	const dataKey = computed(() => `content:${contentPath.value}`)
	const post = computed(() => useNuxtData<ContentCollectionItem | null | undefined>(dataKey.value).data.value)

	return { dataKey, post, toc: computed(() => post.value?.body.toc) }
}
```

规则：

- 函数名 `useXxx`，**具名导出**（`export function`）。`export default` 是历史写法，新代码不要用。
- 响应式入参统一用 `MaybeRefOrGetter<T>`，内部第一件事 `toValue()`。
- 返回**对象**，不要返回数组（解构顺序易错）。
- 返回值里允许 `ref` / `computed` / 函数，不允许 DOM 节点、组件实例、CSS 值。
- 可选参数用 options 对象：`usePagination(list, { perPage: 20 })`。
- 副作用必须绑定作用域（`useEventListener`、`watch`、`onScopeDispose`），禁止裸 `addEventListener`。

### 纯函数可以同文件导出

```ts
// composables/usePagination.ts
export function usePagination(...) { ... }

/** 分页指示器：NEGATIVE_INFINITY / POSITIVE_INFINITY 表示省略号位置 */
export function getPaginationIndicator(current: number, total: number, expand = 1) { ... }
```

只要它和 composable 强相关、且无状态，就可以放一起；否则移到 `utils`。

### 组合，不要重写

已有能力优先复用：

| 需求 | 用什么 |
| --- | --- |
| 元素尺寸/位置 | `useElementSize`、`useElementBounding`、`useResizeObserver` |
| 窗口滚动 | `useWindowScroll` |
| 媒体查询 | `useMediaQuery('not (max-width: 1080px)')` |
| 元素可见性 | `useElementVisibility` |
| 防抖/节流 | `refDebounced`、`refThrottled`、`watchDebounced` |
| 剪贴板 | `useClipboard`（封装为 `useCopy`） |
| 切换 | `useToggle` |
| 挂载 | `useMounted` |
| 事件 | `useEventListener` |
| 按键 | `onKeyStroke`、`useKeyModifier` |
| 路由 query | `useRouteQuery`（`@vueuse/router`） |

---

## 3. store 规范

项目只有两个 store：`layout`（界面状态）与 `search`（搜索词）。**没有业务数据 store**。

```ts
export const useLayoutStore = defineStore('layout', () => {
	const state = ref<LayoutState>('none')
	const avoidTargets = ref<AvoidTarget[]>([])

	function close() {
		state.value = 'none'
	}

	const toggle = (key: LayoutState) => {
		if (state.value === key)
			return close()
		state.value = key
	}

	onKeyStroke('Escape', (e) => {
		if (state.value !== 'none') {
			e.preventDefault()
			close()
		}
	})

	onScopeDispose(router.beforeEach(close))

	return { state, avoidTargets, close, toggle }
})
```

规则：

- **setup store**（函数式），不用 options 写法。
- id 用域名：`defineStore('layout', ...)`，不要 `'layoutStore'`。
- state 用 `ref`，派生用 `computed`，动作用 `function`。
- 只存「离开组件还需要存在」的状态。抽屉开合、搜索词、避让目标 ✅；文章列表 ❌。
- 跨 store 调用只允许**在 store 顶层**（`useSearchStore` 里 `useLayoutStore()`），不要在 action 里动态 `useXxxStore()`。
- 组件里读 state 必须 `storeToRefs`，否则失去响应性：

```ts
const layoutStore = useLayoutStore()
const { avoidTargets } = storeToRefs(layoutStore)
```

- 全局副作用（`Escape`、路由守卫）注册在 store 创建时，配 `onScopeDispose` 清理。
- **不要**在 store 里 `await` 数据、持有 `HTMLElement`、调用 `useAsyncData`。

---

## 4. 数据获取

### 只在页面和 widget 里拿数据

```ts
// pages/index.vue
const { data: listRaw } = await useAsyncData('posts:index', () => queryArticleIndex(), { default: () => [] })
```

```ts
// components/widget/BlogStats.vue
const { data: stats } = useFetch('/api/stats')
```

### 缓存键命名

格式：`域:子域[:参数]`，冒号分隔，全小写。

| 键 | 出处 | 说明 |
| --- | --- | --- |
| `posts:index` | 首页、归档页 | 两页共用同一份列表数据 |
| `` `content:${contentPath}` `` | 文章页、`useArticle` | 必须以 `content:` 开头，`useArticle` 靠它取 `useNuxtData` |
| `previews:count` | 首页 | 预览文章数量 |
| `search` | 搜索浮层 | 全站搜索索引 |

规则：

- 键必须在**整个应用内唯一**，且能看出数据源。
- 同一份数据在多个页面使用时，**键必须完全一致**，否则会重复请求。
- 需要按参数区分时用模板字符串，不要拼接随机数。

### `await` 还是 `useLazyAsyncData`

| 场景 | 选择 |
| --- | --- |
| 首屏必须有的内容（文章、列表） | `await useAsyncData` |
| 首屏可后置（搜索索引、统计） | `useLazyAsyncData` |
| 客户端交互后才需要 | `useLazyAsyncData` + 触发条件 |

`Search.vue` 的注释写明了原因：

```ts
// await useAsyncData() 会阻塞渲染
const { data, status } = await useLazyAsyncData('search', () => queryCollectionSearchSections(...))
```

### `extractAsyncDataHandlers` 的约束

`nuxt.config.ts` 开启了 `experimental.extractAsyncDataHandlers`，handler 会被提升为独立函数。

- handler 必须**自包含**：只依赖入参、props 的稳定值、模块级函数。
- 不要依赖 setup 作用域里的可变状态（`ref`、`computed`），否则提取后行为会漂移。
- 需要动态参数时，把参数作为 `useAsyncData` 的依赖传入，或在 handler 内直接读 `props`。

---

## 5. 内容查询

所有 `queryCollection` 调用**收敛在 `app/utils/article.ts`**：

```ts
/** 查询列表需要的轻量文章字段；useAsyncData 的缓存键由页面持有。 */
export function queryArticleIndex(path = 'posts/%') {
	return queryCollection('content')
		.where('stem', 'LIKE', path)
		.select('categories', 'date', 'description', 'image', 'path', 'readingTime', 'recommend', 'tags', 'title', 'type', 'updated')
		.all()
}
```

规则：

- 组件里出现 `queryCollection` = 违规。需要新查询就加一个 `queryXxx()` 函数。
- 列表查询必须 `.select()`，不要 `SELECT *` 把正文拉进列表。
- 单篇查询用 `.path(contentPath).first()`，路径统一走 `useContentPath()`（已处理尾斜杠与预览路径）。
- 统计类查询用 `.count()`，别把全量数据拉到前端再 `length`。
- 服务端查询传 `event`：`queryCollection(event, 'content')`（见 `server/api/stats.get.ts`）。

---

## 6. URL 状态

列表页的排序、分类、分页都在 URL 里，且必须支持 SSG 深链接。

```ts
// pages/index.vue —— 数据管道
const { data: listRaw } = await useAsyncData('posts:index', () => queryArticleIndex(), { default: () => [] })
const { listSorted, isAscending, sortOrder } = useArticleSort(listRaw, { bindDirectionQuery: 'asc', bindOrderQuery: 'sort' })
const { category, categories, listCategorized } = useArticleCategory(listSorted, { bindQuery: 'category' })
const { page, totalPages, listPaged } = usePagination(listCategorized, { bindQuery: 'page' })
```

顺序固定：**排序 → 分类 → 分页**。反过来会导致「先分页再筛选」的空页 bug。

### `useHydratedQuery`

直接透传，不要绕过：

```ts
/** 水合时沿用服务端查询结果，挂载后再应用 URL 参数，避免 SSG 深链接重建列表。 */
export function useHydratedQuery<T>(name: string, source: Ref<T>): Ref<T> {
	// ...
}
```

它解决的问题：SSG 生成的是「无查询参数」的静态页，用户直接访问 `/?page=3` 时，如果立即应用 URL 参数，列表会在水合瞬间重建，动画和滚动位置全乱。

规则：

- 新增 URL 状态一律 `useHydratedQuery(name, useRouteQuery(...))`。
- 修改 query 时用 `mode` 控制 push/replace，不要连续 `router.push`。

```ts
// 仅从无查询参数增加 query 时 push 一次
const mode = computed({
	get: () => bindQuery && route.query[bindQuery] ? 'replace' : 'push',
	set() { },
})
```

- 分页切页要重置：`@update:category="page = 1"`。
- 不要在组件里手写 `router.push({ query })`。

---

## 7. SSR 与水合

| 风险 | 症状 | 正确做法 |
| --- | --- | --- |
| 服务端/客户端分支不一致 | 控制台 hydration mismatch，DOM 重建、动画闪跳 | 用 `useMounted()` 或 `import.meta.client`，且**首屏渲染结果必须一致** |
| 在 `setup` 直接读 `window` | 构建期报错 / 客户端首帧空白 | 移到 `onMounted`，或包在 `if (import.meta.client)` |
| 用 `Date.now()` / 随机数渲染 | 两端不一致 | `useState` 固定值，或挂载后再算 |
| 在 `setup` 同步测量 DOM | 拿到 0 | `onMounted` + `nextTick`，或用 `useElementBounding` |
| 客户端增强破坏结构 | 高亮/图表插入后布局跳动 | 先渲染纯文本，`onMounted` 后替换（`ProseCode`、`ProsePre`） |

标准范式：

```ts
const mounted = useMounted()
const tooltip = computed(() => mounted.value && zdt.value
	? props.tipTransform(toZdtLocaleString(zdt.value, props.tipFormat))
	: props.date as string,
)
```

```ts
onMounted(async () => {
	if (!props.language)
		return
	await shiki.mountInline(codeElement.value!, props.code, { language: props.language })
	highlighted.value = true
})
```

**跨组件共享的 SSR 安全状态**用 `useState`，不要用模块级变量：

```ts
const initial = useState<{ value: T }>(`query:${useContentPath().value}:${name}`, () => ({ value: source.value }))
```

---

## 8. 类型

| 类型 | 位置 | 例子 |
| --- | --- | --- |
| 内容 schema | `content.config.ts` | `ArticleSchema`、`articleSchema` |
| 领域类型 | `app/types/*.ts` | `ArticleProps`、`Nav`、`FeedEntry` |
| 组件 props | 组件内导出 | `UtilImgProps`、`ButtonProps` |
| 生成类型 | `#components`、`.nuxt/*` | `WidgetName`（由 `useWidgets` 推导） |
| 全局扩展 | `app/types/index.ts`、插件 | `Window.twikoo`、`GlobalComponents` |

规则：

- 类型推导优先于手写。能从 `defineProps` 推出的一律推导。
- 类型守卫优先于断言。`as` 只用于「已确认但 TS 无法证明」的场景，并写注释。
- schema 与 interface 必须同步：`articleSchema` 用 `satisfies z.ZodType<ArticleSchema>` 绑定。

---

## 9. 错误处理

| 层 | 做法 |
| --- | --- |
| 纯函数 | `try/catch` + 兜底返回值（`null`、`''`、`false`） |
| 页面 404 | `setResponseStatus(event, 404)` + `route.meta.title = '404'` + `<ZError>` |
| 构建期 | `console.warn`（如重复路径、日期格式错误），不中断构建 |
| 组件渲染失败 | 渲染降级 UI（`Mermaid` 的 `<details>` 错误详情） |
| 全局 | `app/error.vue` + `clearError()` |

```ts
catch {
	return null
}
```

不要 `catch (e) {}` 静默吞掉；至少 `console.warn`，或者返回可展示的错误状态。

---

## 10. 事件总线

只有一条总线，只做时序协调：

```ts
const { emit } = useEventBus<'capture' | 'finish'>('page-transition')
```

| 事件 | 时机 | 消费者 |
| --- | --- | --- |
| `capture` | 转场快照捕获前后 | `Pagination`（记录位置） |
| `finish` | 转场结束 | `Pagination`（清理快照标记） |

规则：

- 不传业务数据；需要数据就用 store。
- 事件名用 `域:动作` 或单词（`page-transition`）。
- 发送方与接收方都不持有对方引用。

---

## 11. 性能工具

| 场景 | 工具 |
| --- | --- |
| 计算昂贵 + 依赖多 | `computedWithControl([deps], fn)` + 手动 `trigger()`（`useToc`） |
| 滚动驱动 | `refThrottled(scrollY, undefined, true)` |
| 输入搜索 | `refDebounced(word, 100)` |
| 只读大对象 | `shallowRef` |
| 动态创建一组监听 | `effectScope()` + `scope.stop()`（`useAvoidTransform`） |
| 离屏不渲染 | `useElementVisibility` + `whenever`（`Mermaid`） |

```ts
// 先读全部坐标，再统一写入，避免布局抖动
const before = new Map(elements().map(element => [element.dataset.listKey!, element.getBoundingClientRect()]))
```

---

## 12. 数据层反模式

```ts
// ✗ 组件里查数据
const posts = await queryCollection('content').all()

// ✗ store 存服务端列表
const posts = ref<ArticleProps[]>([])

// ✗ URL 状态和局部状态各一份
const page = ref(1)
watch(() => route.query.page, v => page.value = Number(v))

// ✗ 在 handler 内引用局部变量（extractAsyncDataHandlers 会失败）
const id = ref('a')
await useAsyncData('x', () => fetchById(id.value))

// ✗ 手写 window 监听
window.addEventListener('resize', update)

// ✗ 用 eventBus 传文章数据
bus.emit('article', post)
```
