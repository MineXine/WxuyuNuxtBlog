# Clarity 组件工程规范

> 目标：让**新写的组件**和**重构过的组件**长得像同一个作者写的。
> 判断标准不是「能跑」，而是「半年后改需求时，改动只落在一个地方」。

本目录是 Clarity 博客（Nuxt 4 + Nuxt Content 3 + 原生 CSS）的**唯一组件写法依据**。
代码与文档冲突时：**文档是目标态，代码是迁移起点**。新增代码一律按文档写；旧代码在被改动时顺手对齐，不做无收益的批量翻新。

---

## 1. 适用范围

| 目录 | 是否受本规范约束 |
| --- | --- |
| `app/components/**` | 是，核心 |
| `app/pages/**`、`app/layouts/**`、`app/error.vue` | 是 |
| `app/composables/**`、`app/stores/**`、`app/utils/**` | 是 |
| `app/assets/css/**` | 是（令牌与全局类） |
| `shared/utils/**`、`server/**`、`remark-plugins/**` | 是（同名规则，SSR 侧加约束） |
| `content/**` | 部分：MDC 用法见 `07-content-mdc.md` |
| `scripts/**`、`tests/**` | 仅命名与注释规则 |

---

## 2. 文档地图

| 文档 | 解决的问题 | 什么时候读 |
| --- | --- | --- |
| [`01-engineering-baseline.md`](./01-engineering-baseline.md) | 技术栈事实、目录职责、配置入口、命令、依赖与测试 | 接手项目、加依赖、改构建 |
| [`02-code-style.md`](./02-code-style.md) | 缩进、引号、命名、导入、注释、类型与函数写法 | 每次落笔前 |
| [`03-component-architecture.md`](./03-component-architecture.md) | 组件分层、命名映射、props/emits/slots 契约、复用决策 | 新建或拆分组件 |
| [`04-templates-and-a11y.md`](./04-templates-and-a11y.md) | 模板结构、属性顺序、图标、链接、可访问性 | 写 `<template>` |
| [`05-style-system.md`](./05-style-system.md) | 设计令牌、scoped 与穿透、断点、动效、暗色、RTL | 写 `<style>` |
| [`06-state-and-data.md`](./06-state-and-data.md) | composable / store / utils 边界、数据获取、URL 状态、SSR 水合 | 涉及状态或数据 |
| [`07-content-mdc.md`](./07-content-mdc.md) | MDC 组件、Prose 覆盖、`meta-*` 插槽、demo 代码块 | 写文章组件 |
| [`08-refactoring-playbook.md`](./08-refactoring-playbook.md) | 坏味道识别、拆分决策树、七步流程、回归清单 | 动别人的组件之前 |
| [`09-recipes.md`](./09-recipes.md) | 可直接复制的文件骨架 | 开工第一分钟 |
| [`10-images.md`](./10-images.md) | 构建期 IPX 图片管线、`UtilImg` API、各组件显示尺寸、静态部署 | 加图片或改图片布局 |
| [`11-novel-system.md`](./11-novel-system.md) | 小说目录结构、集合 schema、筛选与预渲染、部署 | 维护小说内容 |
| [`12-git-commit-conventions.md`](./12-git-commit-conventions.md) | 主干提交类型、scope、正文、破坏性变更与发布规范 | 写 commit / 建 PR |

**最短路径**：写新组件 → 读 `03` + `04` + `05`，从 `09` 复制骨架；改旧组件 → 先读 `08`，再按需回查；动图片 → `10`；动小说 → `11`；写提交 → `12`。

---

## 3. 五条铁律

违反任意一条，代码审查直接打回，不讨论风格偏好。

### 铁律一：职责单点

展示、状态、数据、样式各有归属，不越界。

- 组件**不查内容库**（不出现 `queryCollection`），数据由页面注入。
- composable **不写 DOM**（不出现 `element.style.x = ...`），只产出状态与测量值。
- `shared/utils` **无副作用、无 Nuxt 上下文**；需要 `useAppConfig()` 的一律放 `app/utils`。
- 一段状态只存一份。store 里存了，组件里就只读。

### 铁律二：只消费设计令牌

颜色、字体、阴影、动效时长、层级、方向，一律走 CSS 变量。

```css
/* ✗ 裸值：换主题就瞎 */
color: #33aaff;

/* ✓ 令牌 */
color: var(--c-primary);
```

唯一允许的字面颜色是**遮罩与蒙版**（`#0003`、`#FFF`），且必须出现在渐变/滤镜语境里。

### 铁律三：契约显式

props / emits / slots / expose 必须有类型；默认值走 `withDefaults`；不隐式读取全局单例。

```ts
// ✓ 类型即文档
const props = withDefaults(defineProps<{
	type?: keyof typeof typeMap
	card?: boolean
}>(), {
	type: 'tip',
})
```

### 铁律四：DOM 契约优先于实现

`class`、`data-*`、`id` 是样式、动画、View Transition 的公共 API。重构可以换实现，**不能换这些名字**。

```html
<!-- 这些属性被 animation.css / article-transition.client.ts 引用，改名等于删功能 -->
<div class="article-card card upraise" data-transition-key="..." data-transition-enter>
<aside id="blog-aside" :class="{ show, 'is-empty': !hasAside }">
```

### 铁律五：尊重渲染环境

每个组件都要同时满足：SSR 首屏一致、暗色可读、键盘可达、`prefers-reduced-motion` 下不晕、窄屏不溢出、RTL 不镜像错位。

---

## 4. 十二条「不要做」

| # | 反模式 | 正确做法 |
| --- | --- | --- |
| 1 | 组件里 `await useAsyncData` 查文章 | 页面查，props 传入；或封装为 widget |
| 2 | 用 `window` / `document` 不加守卫 | `import.meta.client`、`useMounted()`、`onMounted` |
| 3 | 模板里写多行表达式或链式 `?.` 长串 | 提到 `computed` |
| 4 | 布尔 props 超过 3 个 | 合并成 `variant` / `size` 联合类型 |
| 5 | 为了改第三方样式写 5 层 `:deep` | 收敛到一层容器类 + `:where()` |
| 6 | `style="color: red"` 内联覆盖 | 用状态类 + 令牌 |
| 7 | 新增 `!important` | 提高一层选择器或调整 DOM 顺序 |
| 8 | 复制粘贴一段 20 行的 CSS | 提到 `reusable.css` 或抽子组件 |
| 9 | 用 `any` 让报错消失 | `unknown` + 窄化；确实需要则写注释说明 |
| 10 | 顺手升级依赖 / 改文案 / 改设计 | 一次提交只做一件事 |
| 11 | 多根组件不写 `inheritAttrs: false` | 显式声明并手动分发 `$attrs` |
| 12 | 新旧两套状态并存（store 一份、局部一份） | 单一数据源 + `storeToRefs` |

---

## 5. 提交前自检清单

复制到 PR 描述里逐项确认。

**结构与命名**

- [ ] 文件放在正确目录（`partial` / `content` / `blog` / `post` / `util` / `widget` / `popover`）
- [ ] 组件名 = 目录前缀 + 语义名；`partial` 组件以 `Z` 前缀使用，自有原语根类用 `z-*`
- [ ] `<script setup lang="ts">` → `<template>` → `<style scoped>` 顺序
- [ ] 没有新增无前缀的全局组件

**契约**

- [ ] props 有类型、有默认值策略、数量 ≤ 7
- [ ] 布尔 props 彼此正交且 ≤ 5；出现互斥语义（`flat` vs `card`）改为联合类型
- [ ] `v-model` 用 `defineModel`，命名与父组件一致
- [ ] 命名插槽在无内容时不产生空壳（`v-if="$slots.x"` 或 `:empty` 兜底）
- [ ] 多根组件声明 `inheritAttrs: false` 并手动 `v-bind="$attrs"`

**模板与可访问性**

- [ ] 图标按钮有 `aria-label`；装饰图 `alt=""`
- [ ] 隐藏的可交互层加 `inert`，不用 `display:none` 蒙混
- [ ] 锚点用 `<a href="#id">`，不是 `<button @click>`
- [ ] 标题层级连续，不跳级
- [ ] 模板缩进：根节点顶格，子级一个 tab

**样式**

- [ ] 无裸颜色、无裸 `z-index`、无新增 `!important`
- [ ] 颜色/阴影/动效全部走令牌
- [ ] 断点只用 528 / 768 / 1080
- [ ] 新动画已加入 `animation.css` 的 `prefers-reduced-motion` 清单
- [ ] 使用了 `contain: paint` 的地方有注释说明作用
- [ ] 窄屏（375px）、平板（768px）、宽屏（1440px）三档无溢出

**环境**

- [ ] 刷新页面无水合警告（控制台干净）
- [ ] 暗色模式可读，对比度不低于正文
- [ ] `pnpm lint` 通过；涉及工具函数时 `pnpm test` 通过
- [ ] 涉及路由/布局时 `pnpm generate` 通过

---

## 6. 术语表

| 术语 | 在本项目中的含义 |
| --- | --- |
| **partial** | `app/components/partial` 下的原子组件，注册名带 `Z` 前缀（`ZButton`、`ZToggle`），根类通常为 `z-*` |
| **content 组件** | `app/components/content` 下可被 Markdown 调用的组件，MDC 名去掉 `Content` 前缀（`Alert.vue` → `::alert`） |
| **Prose 组件** | 文件名以 `Prose` 开头，覆盖 Nuxt Content 默认渲染（`ProseA`、`ProseCode`、`ProsePre`、`ProseTable`） |
| **widget** | 右栏卡片，注册名 `Widget*`，通过 `aside` 配置按名装配 |
| **meta 插槽** | 文章里用 `::meta-aside-xxx` 声明、由 `rehype-meta-slots` 抽取到 `meta.slots` 的片段，运行时渲染为 widget |
| **令牌** | `:root` 上定义的 CSS 自定义属性，分调色板层 `--c-*` 与语义层 `--ld-*` |
| **DOM 契约** | 被全局 CSS、动画插件、View Transition 依赖的 class / data 属性 / id |
| **水合** | 服务端 HTML 与客户端 VNode 对齐；不一致会重建 DOM，导致动画闪跳 |
| **过渡标记** | `data-transition-enter`、`data-transition-key`、`data-article-transition` 等驱动页面转场的钩子 |
| **IPX 图片管线** | `UtilImg` 按 `display-width` 在构建期生成 `dist/_ipx` 的 1x / 1.5x / 2x 变体，运行时直接复用，见 `10-images.md` |
| **小说集合** | `content/novel` 下的独立 `novel` collection：英文文件夹做 slug，`index.md` 的 `title` 做中文展示名 |

---

## 7. 已知历史例外

这些是现状，不是范例。**不要扩大**；改到相关文件时顺手修正，并在提交信息里注明。

| 位置 | 例外 | 处理原则 |
| --- | --- | --- |
| `partial/Pagination.vue` | 双根节点（`nav` + 锚点 `div`），未声明 `inheritAttrs: false` | 下次改动时加声明并注释双根原因 |
| `composables/useCopy.ts`、`useShiki.ts`、`useWidgets.ts` | `export default`，其余 composable 用具名导出 | 新代码统一具名导出；旧文件不动 |
| `content/Copy.vue` | `transition: color, 0.2s;` 逗号误写，过渡失效 | 修正为 `color 0.2s` |
| `shared/utils/time.ts` | 类型 `dateTimeFormatOptions` 小写开头 | 新类型一律 PascalCase |
| `content/Alert.vue` | 组件内覆盖 `--c-bg-2`、`--c-primary-soft` 局部令牌 | 允许的局部变量重定义，但必须限定在组件根选择器内 |

---

## 8. 维护方式

- 规范变更与代码变更同批次提交，**不允许只改代码不改文档**。
- 新增一类组件目录（例如 `app/components/chart`）时，必须在本文件第 1、2 节和 `03-component-architecture.md` 的分层表中登记。
- 每季度回看一次「已知历史例外」，能删的删掉。
