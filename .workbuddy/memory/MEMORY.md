# 项目长期记忆（Clarity 博客 / 闻絮语）

## 技术栈与产物

- Nuxt 4.4.2（Nitro 2.13.1 / Vite 7.3.1 / Vue 3.5.30）+ TypeScript + 原生 SCSS（无 Tailwind）。
- 包管理 pnpm 10 + workspace catalogs（`pnpm-workspace.yaml`），Node 22.11~24。
- `pnpm generate` → Nitro `static` 预渲染（`preset: nitro-prerender`），产物 `.output/public` 直接上 EdgeOne Pages；`vercel.json` / `edgeone.json` 只管 header 与 301。
- 站点配置分两层：`blog.config.ts`（构建期/nuxt.config 与 appConfig 共享）+ `app/app.config.ts`（运行时可变，含导航、页脚、组件参数）。

## 内容与路由

- `@nuxt/content` v3，单集合 `content`（`source: '**'`, type page），schema 见 `content.config.ts`（与 `ArticleSchema` 对应）。
- 文章路径由 `content:file:afterParse` 钩子改写：`permalink` 优先；`hidePostPrefix` 去掉 `/posts`；`novel/**` 按文件路径重建以保留中文。
- 路由：`app/pages` 顶层页 + `[...slug].vue` 承接所有内容页 + `novel/[...]`、`wiki/[...]`、`spine/*`。
- `/api/stats`、`/atom.xml`、`/zhilu.opml`、`/spine/**` 显式 `prerender: true`；`/raw/**` 在 `nitro.prerender.ignore` 里跳过。

## 结构约定

- 组件前缀即目录：`Post*`（post）、`Widget*`（widget）、`Util*`（util）、`Z*`（partial）、`Feed*`/`Showcase*`（showcase）。
- 右侧栏靠 `useLayoutStore().setAside(['blog-stats','blog-tech','blog-log'])` 按页面声明；`useWidgets` 把 kebab 名映射到 `Widget*` 组件；`meta-aside-*` 走 rehype-meta-slots 的 MDC 片段。
- 全局 SCSS 由 `nuxt.config.css` 注册，`_variable.scss` 通过 Vite `additionalData` 自动注入，断点变量 `$breakpoint-phone/mobile/widescreen`。
- 补丁用 pnpm `patchedDependencies`（`patches/*.patch`），**改完必须同步 `pnpm-lock.yaml`**（EdgeOne 走 frozen-lockfile）。

## 已知坑

- `@nuxt/content` LLMS 特性会把 `/raw/*.md` 塞进 `x-nitro-prerender` 头；中文路径会导致首页预渲染 500 —— 已用 `patches/@nuxt__content.patch` 做 `encodeURI` 修复。
- 生产环境 `@nuxt/image` provider 是 `ipxStatic`（构建期出图），dev 是 `ipx`，两者行为有差异，图片问题要按生产构建验证。
- 本地沙箱构建若报 `SAFE_DELETE_BULK_CONFIRM_REQUIRED`，先把 `node_modules/.cache/nuxt/.nuxt` 与 `.output` 改名再跑。
