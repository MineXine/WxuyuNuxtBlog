# 01 · 工程基线

> 本章只记录「事实」与「入口」，不做风格判断。所有后续章节的前提都在这里。

---

## 1. 技术栈事实

| 层 | 选型 | 版本约束来源 | 备注 |
| --- | --- | --- | --- |
| 框架 | Nuxt 4 | `pnpm-workspace.yaml` → `catalog:framework` | SSG 输出，`nuxt generate` |
| 视图 | Vue 3.5+ | 同上 | 全面使用 `<script setup>`、`defineModel`、`useTemplateRef` |
| 语言 | TypeScript 6.0.3 | 同上（固定版本，`bump` 脚本排除） | 严格模式，路径别名 `~/`、`~~/`、`@/`、`#components` |
| 内容 | Nuxt Content 3 | `catalog:content` | SQLite 连接器 `native`，查询走 `queryCollection` |
| 状态 | Pinia 4（setup store） | `catalog:framework` | 仅两个 store：`layout`、`search` |
| 样式 | 原生 CSS + Lightning CSS 嵌套 | `vite.css.transformer: 'lightningcss'` | **不使用 Sass、不使用 Tailwind** |
| 图标 | `@nuxt/icon` + Iconify | `catalog:ui` | 自定义集合 `zi` 与 `solar` |
| 工具库 | `@vueuse/core`、`es-toolkit` | `catalog:util` | 优先用它们，不自己造轮子 |
| 代码质量 | ESLint（antfu）+ `@zinkawaii/eslint-config-css` | `catalog:quality` | 无 Prettier、无 Stylelint |
| 包管理 | pnpm 10+，全量 catalog | `pnpm-workspace.yaml` | `shamefullyHoist: true` |
| 测试 | `node:test` + `node:assert/strict` | 无额外框架 | `unrun tests/index.ts` |

**不要引入**：Tailwind、UnoCSS、CSS-in-JS、组件库（Naive/Element）、`lodash`、`dayjs`、`axios`。
理由不是教条，而是现有令牌体系、`Temporal` 时间模型、`$fetch` 封装已经覆盖了这些能力，双轨会立刻长出屎山。

---

## 2. 目录职责

```
app/
├─ components/          视图层，按「使用场景」而非「技术类型」分目录
│  ├─ blog/             布局骨架：侧栏、右栏、页脚、悬浮面板、遮罩
│  ├─ content/          Markdown 可用组件（MDC）+ Prose 覆盖
│  ├─ novel/            小说：卡片、筛选条、wiki、篇目列表、阅读区
│  ├─ partial/          原子组件，注册名带 Z 前缀
│  ├─ popover/          浮层：搜索、灯箱
│  ├─ post/             文章域：列表项、页头页脚、归档、轮播、评论
│  ├─ util/             通用渲染件：日期、图片、链接、列表过渡
│  └─ widget/           右栏卡片，按名装配
├─ composables/         有状态的复用逻辑（useXxx）
├─ stores/              跨组件 UI 状态（Pinia）
├─ utils/               应用侧纯函数（可依赖 Nuxt 上下文）
├─ types/               领域类型
├─ plugins/             Nuxt 插件：全局指令、页面转场、初始化
├─ layouts/             布局与栅格
├─ pages/               路由与数据装配
├─ assets/css/          全局样式：令牌、重置、正文排版、复用类、动画
├─ app.config.ts        运行期可变配置（主题、导航、组件开关）
├─ error.vue            全局错误页
└─ feeds.ts             订阅源数据装配

shared/utils/           同构纯函数（app + server 共用，禁止 Nuxt 上下文）
server/                 API 路由与订阅源输出
modules/                本地 Nuxt 模块（anti-mirror）
remark-plugins/         构建期 Markdown 转换
scripts/                项目脚手架与订阅源校验
tests/                  Node 原生测试
content/                文章、页面与小说（Nuxt Content 数据源）
patches/                pnpm patch，修改上游行为
docs/                   本规范
```

**判断归属的三问**：

1. 它会被 Markdown 直接调用吗？→ `components/content`
2. 它需要跨页面共享 UI 状态吗？→ `stores`
3. 它只在服务端/构建期跑吗？→ `shared` / `server` / `remark-plugins`

---

## 3. 配置入口分工

| 文件 | 生效时机 | 放什么 | 不放什么 |
| --- | --- | --- | --- |
| `blog.config.ts` | 构建期 + 启动期，被 `nuxt.config` 与 `app.config` 共同引用 | 站点身份、分类、文章版式、订阅源、统计范围、评论服务地址 | 运行期需要改的 UI 开关 |
| `app/app.config.ts` | 运行期，`useAppConfig()` 读取 | 导航、页脚、主题列表、组件默认风格、分页条数、摘要动画 | 密钥、构建期路径 |
| `nuxt.config.ts` | 构建期 | 模块、CSS 顺序、组件前缀、remark/rehype、路由规则、图片与图标 | 业务文案 |
| `content.config.ts` | 构建期 | 内容集合与 zod schema（`ArticleSchema`） | UI 配置 |
| `eslint.config.mjs` | 开发期 | 缩进、块语言、CSS 规则、`content/**` 放宽 | 业务约定（写进文档） |
| `pnpm-workspace.yaml` | 安装期 | catalog 版本、patch 声明、允许的构建脚本 | — |

**改配置前先问**：这个值需要用户改吗？需要 → `app.config`；只需站长改 → `blog.config`；只影响构建 → `nuxt.config`。

### 组件注册规则（`nuxt.config.ts`）

```ts
components: [
	{ path: '~/components/partial', prefix: 'Z' },
	'~/components',
],
```

- `partial/Button.vue` → `<ZButton>`，类名 `z-button`
- `post/Article.vue` → `<PostArticle>`（目录名自动成为前缀）
- `blog/BlogHeader.global.vue` → 全局可用的 `<BlogHeader>`，无需导入
- `content/Alert.vue` → Markdown 里写 `::alert`（MDC 去掉 `Content` 前缀）

---

## 4. 命令

| 命令 | 用途 | 何时必须跑 |
| --- | --- | --- |
| `pnpm dev` | 开发服务器 | — |
| `pnpm lint` / `pnpm lint:fix` | ESLint（含 CSS） | 每次提交前 |
| `pnpm test` | Node 原生测试 | 改 `shared/utils`、`app/utils`、remark 插件时 |
| `pnpm generate` | SSG 构建 | 改路由、布局、内容查询、动画标记时 |
| `pnpm new` | 新建文章脚手架 | — |
| `pnpm init-project` | 初始化站点配置 | — |
| `pnpm clean:cache` | 清 `.data` 与 Vite 缓存 | 内容查询异常、类型不更新时 |
| `pnpm check:feed` / `check:feed/all` | 校验友链订阅源 | 改友链数据时 |

---

## 5. 代码检查约束（摘要）

来自 `eslint.config.mjs`，**不是建议，是 CI 门槛**：

| 规则 | 值 | 后果 |
| --- | --- | --- |
| `stylistic.indent` | `tab` | 空格缩进报错 |
| `vue/html-indent` | `tab`, `baseIndent: 0` | 模板根节点必须顶格 |
| `vue/block-lang` | `script: ts/tsx`，`style: css` 或省略 | `<style lang="scss">` 报错 |
| `vue/enforce-style-attribute` | 只允许 `scoped` | 全局样式必须显式 `eslint-disable` 并说明理由 |
| `css-stylistic/indentation` | `tab` | CSS 也用 tab |
| `jsonc/indent` | 2 空格 | JSON 例外 |
| `yaml/indent` | 2 空格 | YAML 例外 |
| `app/pages/**` | 关闭 `vue/valid-v-slot` | 允许 `<template #aside>` 布局插槽写法 |
| `content/**` | 大量放宽（引号、缩进、标题层级等） | 文章不参与代码风格检查 |

`app/layouts/default.vue` 的全局 `<style>` 是唯一合法的非 scoped 组件样式，写法固定：

```vue
<!-- eslint-disable-next-line vue/enforce-style-attribute -->
<style>
/* 布局级栅格，必须挂在 #blog-root 下 */
</style>
```

---

## 6. 依赖管理

### 新增依赖的流程

1. 先确认现有依赖能否覆盖（`es-toolkit`、`@vueuse/core`、`ufo`、`Temporal`、`zod`）。
2. 能覆盖 → 不装。装了就是两套实现。
3. 必须装 → 在 `pnpm-workspace.yaml` 对应 catalog 加版本，`package.json` 写 `"catalog:xxx"`。
4. 需要改上游行为 → 用 `patches/`，并在 `patchedDependencies` 写一行注释说明「为什么」。

### 现有 patch 的含义（改动前必读）

| 包 | 原因 |
| --- | --- |
| `@nuxt/image` | 支持 1.5x 像素密度 |
| `@nuxtjs/mdc` | 代码块不把 tab 转空格；行内代码保留原文 |
| `ipx` | Sharp 无法处理 ICO |
| `nitropack` | 重定向响应头的非 ASCII 需要编码 |
| `plain-shiki` | `adoptedStyleSheet` 的 `::highlight` 选择器 |

**不要在业务代码里绕过 patch 打补丁**（例如自己再写一遍 tab 处理），否则升级时会出现两份逻辑。

---

## 7. 测试

- 位置：`tests/*.test.ts`，由 `tests/index.ts` 逐个 `import` 汇总。
- 运行器：`node:test`，断言用 `node:assert/strict`，不引入 Vitest/Jest。
- 命名：一个文件内按模块分组，测试标题用英文描述行为（`'shared/utils/link normalizes paths...'`）。
- 覆盖优先级：`shared/utils` > `app/utils` > remark 插件 > 数据装配。
- 组件不写单测。组件的验收靠 `pnpm generate` + 手工清单（见 `08-refactoring-playbook.md`）。

文件头固定写法：

```ts
/* eslint-disable test/no-import-node-test -- Use Node's built-in runner without adding a test framework. */
import assert from 'node:assert/strict'
import test from 'node:test'
```

新增测试文件后，必须追加到 `tests/index.ts`，否则不会执行。

---

## 8. 构建与部署约束

| 约束 | 影响 |
| --- | --- |
| SSG（`nuxt generate`） | 所有数据必须在构建期可解析；`useFetch('/api/stats')` 依赖 `routeRules` 预渲染 |
| `routeRules` 预渲染 `/api/stats`、`/api/recent-comments`、`/atom.xml`、`/subscriptions.opml` | 新增同类端点必须登记，否则线上 404 |
| `autoSubfolderIndex` 在部分平台关闭 | 路径末尾斜杠被 `normalizeContentPath` 归一化，**不要自己再写一套去斜杠逻辑** |
| `experimental.extractAsyncDataHandlers` | `useAsyncData` 的 handler 应写成自包含表达式，不依赖 setup 作用域的可变状态 |
| `app.baseURL` 可能非 `/` | 站内绝对路径必须经 `UtilImg` 或 `joinURL` 处理 |
| 图片走构建期 `ipxStatic` | 部署必须保留 `dist/_ipx`；外链/镜像图绕过 IPX 直出，不要假设所有图都有变体 |

---

## 9. 一句话总结

**新增任何东西之前，先找到它在这张表里的位置；找不到位置，说明设计还没想清楚。**
