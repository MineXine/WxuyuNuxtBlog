# 08 · 重构手册

> 重构不是「重写一遍」，是**在不改变外部行为的前提下，让下一次改动更容易**。
> 没有验收手段的改动叫赌博，不叫重构。

---

## 1. 什么时候该重构

出现任意两条，就进入重构队列：

| # | 信号 | 判定阈值 |
| --- | --- | --- |
| 1 | 文件过大 | `.vue` > 300 行，或 `<script setup>` > 150 行 |
| 2 | 职责过多 | 同一组件里同时有：取数、交互状态、布局、动画 |
| 3 | props 膨胀 | > 6 个 props，或 > 3 个布尔开关 |
| 4 | 模板过深 | 嵌套 > 5 层 |
| 5 | 穿透失控 | `:deep()` > 3 处，或出现 `:deep(:deep(...))` |
| 6 | 数据越界 | 组件里出现 `queryCollection` / `useFetch` |
| 7 | 状态双份 | store 与组件各存一份同一状态 |
| 8 | 样式重复 | 同一组 5 行以上 CSS 在 3 个文件出现 |
| 9 | 类型失守 | 新增了 `as any` / `@ts-expect-error` |
| 10 | 硬编码 | 新增裸色、裸 `z-index`、非标准断点 |
| 11 | 特殊分支 | 出现 `if (route.path === '/xxx')` 这类页面特判 |
| 12 | 命名失真 | 组件名与职责不符（`Util*` 里塞业务） |

## 2. 什么时候不该重构

- 没有可复现的验收手段（不能 `generate`、没人看页面）。
- 纯粹是「我不喜欢这个写法」，但现有写法符合本规范。
- 想顺便升级依赖 / 换设计 / 改文案。**一次只做一件事。**
- 上游即将大改的区域（先看 `MIGRATION.md` 和水印注释）。
- 只剩 1 处调用的「通用组件」。直接用，别抽象。

---

## 3. 坏味道图谱

### 组件层

```
一个组件同时做这些事 → 必须拆
├─ 取数（useAsyncData / queryCollection）
├─ 业务状态（筛选、分页）
├─ 视图状态（展开、悬停、键盘选中）
├─ 布局（栅格、sticky、栅格断点）
└─ 动画（WAAPI / View Transition 标记）
```

正确的切法：

| 职责 | 去处 |
| --- | --- |
| 取数 | 页面（`useAsyncData`） |
| 业务状态 | composable（`usePagination`、`useArticleSort`） |
| 视图状态 | 组件内 `ref` |
| 布局 | 父级容器 / `layouts` |
| 动画 | 独立 composable + 全局 CSS |

### 样式层

| 症状 | 说明 |
| --- | --- |
| 同一个类名在 3 个组件里定义 | 该提到 `reusable.css` |
| 用 `!important` 压第三方 | 选择器策略错了 |
| 组件里写 `:root { --c-primary: ... }` | 污染全局令牌 |
| 断点写成 `900px` | 非标准值，后续无法统一调整 |
| `transition: all 0.5s` | 会连带布局属性，卡顿 |

### 数据层

| 症状 | 说明 |
| --- | --- |
| `watch` 把 props 复制到本地 ref | 单一数据源被破坏 |
| `watch(route.query...)` 手写同步 | 应该用 `useHydratedQuery` |
| store 里 `ref<Article[]>([])` | 服务端数据不该进 store |
| 缓存键重复或随参数漂移 | 会导致重复请求或缓存穿透 |

---

## 4. 决策树

```
要改的这块逻辑，能独立描述成一个名词吗？
├─ 能，且无 UI            → 抽 composable（app/composables/useXxx.ts）
├─ 能，且是纯计算          → 抽纯函数（shared/utils 或 app/utils）
├─ 能，且有 UI 但无业务    → 抽组件（partial 或 util）
├─ 能，且有业务语义        → 抽业务组件（post / widget）
├─ 不能，只是太长了        → 先拆模板段落为局部子组件，再重新判断
└─ 不能，且只有这一个页面用 → 留在原地，只做命名与格式整理
```

补充判断：

- 需要跨页面共享**状态** → store。
- 需要跨层传递**能力** → provide/inject。
- 需要被 Markdown 使用 → `content/` + MDC 契约。
- 需要参与页面转场 → 先读第 6 节，再动手。

---

## 5. 七步流程

### 第 1 步：锁定行为

在改之前，把「现在的样子」记录下来：

- [ ] 截图：首页、归档、文章页、友链页（浅色 + 深色）
- [ ] 录屏：列表排序、分类切换、分页、搜索打开/关闭、文章往返
- [ ] 记录 URL 状态：`/?page=2&sort=updated&category=技术`
- [ ] 记录控制台：应无警告、无水合错误

### 第 2 步：划边界

在纸上（或注释里）写出三列：

```
数据（从哪来） | 视图（长什么样） | 行为（点了会怎样）
```

三列都写完，组件的边界自然出现。写不出来，说明还没理解。

### 第 3 步：先立护栏

```bash
pnpm lint
pnpm test          # 改了 utils 才需要
pnpm generate      # 改了路由/布局/内容查询才需要
```

重构前跑一遍，确认「本来就有哪些警告」，避免把旧问题算到自己头上。

### 第 4 步：小步搬运

一次提交只做一件事，顺序建议：

1. 移动文件 / 改目录（不改内容）
2. 重命名（不改逻辑）
3. 提取 composable（不改模板）
4. 提取子组件（不改样式）
5. 调整数据源（不改 DOM）

任何一步做完都跑一次 `pnpm lint` + 刷新页面。

### 第 5 步：保住 DOM 契约

**这是最容易翻车的一步。** 以下名字被外部引用，改名等于删功能：

| 契约 | 消费者 |
| --- | --- |
| `#blog-root`、`#blog-sidebar`、`#blog-aside`、`#blog-panel`、`#main-content`、`#twikoo` | `layouts/default.vue`、`animation.css`、`BlogPanel`、`Comment` |
| `.article-card`、`.article-item`、`.blog-widget`、`.bg-mask`、`.bikariya-overlay`、`.feed-card`、`.search-item`、`.search-results` | `animation.css`、`ListTransition`、转场插件 |
| `.is-empty`、`.show`、`.has-active`、`.has-cover` | 布局与动画状态 |
| `data-transition-key`、`data-transition-enter`、`data-article-source`、`data-native-entered`、`data-list-key`、`data-changing` | `article-transition.client.ts`、`ListTransition` |
| `view-transition-name: article-*` | `animation.css` 的 `::view-transition-*` 规则 |
| `--article-radius-from` / `--article-radius-to` | 转场圆角动画 |

改名前先全局搜索：

```bash
rg -n "blog-aside|data-transition-key|article-radius" app
```

### 第 6 步：验收

**命令**

```bash
pnpm lint
pnpm test
pnpm generate
```

**手工矩阵（桌面 + 手机各一遍）**

| 场景 | 检查点 |
| --- | --- |
| 首屏 | 无布局跳动，字体不闪 |
| 文章往返 | 卡片 → 文章 → 返回，快照连贯，滚动位置正确 |
| 列表排序/分类/分页 | URL 同步，刷新后状态保留，无空白页 |
| 搜索 | 打开聚焦，方向键切换，Esc 关闭，焦点归还 |
| 侧栏/右栏抽屉 | 遮罩、`inert`、Esc、点击外部关闭 |
| 暗色 | 所有文本可读，无白块 |
| 窄屏 375px | 无横向滚动，悬浮面板不遮挡内容 |
| 减少动效 | 系统开启后无动画，功能仍可用 |
| RTL（DevTools 设 `dir="rtl"`） | 抽屉方向、渐变方向正确 |

### 第 7 步：清理

- 删除死代码、旧 CSS、旧注释、未使用的导入。
- 删除 `console.log`。
- 更新受影响的文档章节（尤其新增目录、令牌、契约）。
- 提交信息写清「行为不变」+「改了什么结构」。

---

## 6. 四种拆分模式

### 模式 A：从页面拆出展示组件

```vue
<!-- 之前：pages/index.vue 里内联卡片 -->
<NuxtLink v-for="a in list" :key="a.path" :to="a.path" class="article-card">
	<NuxtImg v-if="a.image" :src="a.image" :alt="a.title" />
	<h2>{{ a.title }}</h2>
	<p>{{ a.description }}</p>
	<UtilDate :date="a.date" />
</NuxtLink>
```

```vue
<!-- 之后：components/post/Article.vue -->
<PostArticle v-for="a in list" :key="a.path" v-bind="a" :to="a.path" />
```

判断：**页面只负责装配数据与顺序，不负责单个条目的长相。**

### 模式 B：从组件抽出 composable

```ts
// 之前：组件里 60 行分页逻辑
const page = ref(1)
const totalPages = computed(() => ...)
watch(() => route.query.page, ...)

// 之后：composables/usePagination.ts
const { page, totalPages, listPaged } = usePagination(listCategorized, { bindQuery: 'page' })
```

判断：**逻辑能脱离模板独立描述**，就该抽。抽出来的 composable 不引用组件的任何 ref。

### 模式 C：抽出原语

```vue
<!-- 之前：每处都写一遍按钮结构 -->
<button class="my-btn"><Icon :name="icon" />{{ text }}</button>

<!-- 之后：partial/Button.vue → <ZButton icon="tabler:share" text="文字分享" /> -->
```

判断：**结构 + 样式成套出现 ≥ 3 次**，且没有业务语义。

### 模式 D：抽出配置

```ts
// 之前：散落在组件里的映射
const icons = { github: 'ri:github-fill', ... }

// 之后：shared/utils/icon.ts 统一维护，加 // @keep-sorted
export function getArchIcon(arch: Arch) { return archIcons[arch] ?? '' }
```

判断：**数据表 + 查询函数**的组合，且被多处引用。

---

## 7. 事故案例

### 案例 1：改了类名，页面转场崩了

**现象**：文章卡片点进去没有共享元素动画，直接白屏切换。
**原因**：`data-transition-key` 被改成 `data-key`，`article-transition.client.ts` 的 `findShared()` 找不到源元素。
**正确做法**：契约名只能加不能改；确需重命名，同时改 `plugins/article-transition.client.ts` 与 `animation.css`，并跑一遍往返。

### 案例 2：加了 `v-if`，过渡失效

**现象**：抽屉关闭时瞬间消失，没有滑出动画。
**原因**：`<Transition>` 包裹的元素被外层 `v-if` 直接移除，Vue 来不及播放 leave。
**正确做法**：`v-if` 放在 `<Transition>` 的**子元素**上，让 Transition 自己控制挂载/卸载（`BlogAside` 就是这个结构）。

### 案例 3：水合后列表重建

**现象**：刷新 `/?page=2` 时列表闪一下，滚动位置丢失。
**原因**：页面直接 `useRouteQuery('page')` 而没有 `useHydratedQuery`，首帧用 URL 参数重建了列表。
**正确做法**：`useHydratedQuery('page', useRouteQuery('page', ...))`，让水合阶段沿用服务端结果。

### 案例 4：`useEventListener` 换成 `addEventListener`

**现象**：切换页面几次后，滚轮事件触发多次，Panel 抖动。
**原因**：裸 `addEventListener` 没有随组件销毁移除。
**正确做法**：一律 `useEventListener`（自动绑定作用域），或在 `onScopeDispose` 里 `removeEventListener`。

### 案例 5：`:deep` 覆盖第三方，升级后全乱

**现象**：Twikoo 评论样式在库升级后错位。
**原因**：组件里写了 4 层 `:deep(.tk-xxx .yyy > .zzz)`，依赖内部 DOM 结构。
**正确做法**：只覆盖稳定的顶层类（`.tk-content`、`.tk-time`），用 `:where()` 降权，并在注释里写明「覆盖的是哪个版本的行为」。

### 案例 6：把「看起来一样」的两段 CSS 合并

**现象**：合并后文章页正常，归档页错位。
**原因**：两处 `.article-card` 依赖不同的父级字号（`em` 基准不同）。
**正确做法**：合并前确认**继承上下文一致**；不一致就保留两份，或把差异提成局部变量（`--archive-item-gap`）。

---

## 8. 重构提交纪律

| 规则 | 原因 |
| --- | --- |
| 一次提交只做一类改动 | 出问题能精准回滚 |
| 移动/重命名单独提交 | Git 才能识别 rename，diff 才可读 |
| 不混入格式化 | 全文件重排会淹没有效 diff |
| 不混入依赖升级 | 升级失败时无法判断是代码问题还是版本问题 |
| 每个提交都能 `pnpm lint` 通过 | 避免 bisect 时踩到中间态 |
| 提交信息写「为什么」 | 「重构 Article 组件」没有信息量 |

推荐格式：

```
refactor(post): 把列表项的数据派生移入 useArticleSort

- 行为不变：排序、分类、分页 URL 与视觉一致
- 移除 PostArticle 内的 date/updated 计算
- 同步 docs/06-state-and-data.md 的管道顺序说明
```

---

## 9. 重构完成定义（DoD）

- [ ] 外部行为与重构前一致（截图/录屏对比）
- [ ] `pnpm lint`、`pnpm test`、`pnpm generate` 全绿
- [ ] 无新增控制台警告（尤其水合）
- [ ] DOM 契约名未变（或已同步所有消费者）
- [ ] 新增/修改的动画已纳入 `prefers-reduced-motion`
- [ ] 新代码符合 `02`–`07` 章规则
- [ ] 文档已同步（目录、令牌、契约、已知坑）
- [ ] 删除了被替换的旧代码，没有「保留备用」的注释块
