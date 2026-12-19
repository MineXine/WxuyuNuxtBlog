# 11 · 小说系统

> 内容结构即路由结构：**文件夹用英文做 slug，`index.md` 的 `title` 用中文做展示名。**
> 二级页只有一个路由，筛选状态放在 query 里，因此每本小说只需要预渲染一次。

---

## 1. 目录结构

```
content/novel/
├── starlit-odyssey/                 # 小说 slug（英文）
│   ├── index.md                     # 小说信息：title 星海拾遗
│   ├── chapter-01-drift/            # 大章节 slug（英文）
│   │   ├── index.md                 # title 第一章 漂流
│   │   ├── 001.md                   # 篇目：title 失联的三百年
│   │   └── 002.md
│   ├── chapter-02-lighthouse/
│   │   ├── index.md
│   │   └── 001.md
│   └── wiki/                        # 固定存在，按大章节分区
│       ├── chapter-01-drift/        # 建议与章节目录同名
│       │   ├── index.md             # title 第一章 漂流
│       │   ├── 001.md               # title 世代飞船「拾遗号」
│       │   └── 002.md               # title 世界观
│       └── chapter-02-lighthouse/
│           ├── index.md             # title 第二章 灯塔
│           └── 001.md
└── ink-and-ash/
    ├── index.md
    ├── chapter-01-letter/
    └── wiki/
        └── chapter-01-letter/
            ├── index.md             # title 第一章 信
            ├── 001.md               # title 世界观
            └── 002.md               # title 沈砚
```

规则：

- **小说目录、章节目录、wiki 分区目录一律英文 kebab-case**。
- **展示名一律写在同级 `index.md` 的 `title`**，UI 不读文件夹名做展示。
- 小说根 `index.md` 是必需的；缺失则该目录不会出现在列表。
- `wiki/` 对每本小说都是固定入口；没有内容时页面显示空状态，不报错。
- **wiki 下按大章节建文件夹，文件夹名与章节目录保持一致**；wiki 栏直接列出这些文件夹 `index.md` 的中文标题。
- 章节与 wiki 分区同名是预期行为：前者是正文，后者是这一章的设定。
- Wiki 页通过二级筛选栏切换「世界观 / 角色」；两个栏目默认都是 3 列 × 2 排，超过 5 条时最后一格变成「更多」。
- `kind: character` 的条目会聚合所有 wiki 分区，在同一角色栏展示；卡片由 `frame` 外框包裹 `image` 角色图，`world` 作为世界标签。

---

## 2. 数据模型

`content.config.ts` 新增独立集合 `novel`：

```ts
novel: defineCollection({
	source: 'novel/**',
	type: 'page',
	schema: novelSchema,
})
```

| 字段 | 类型 | 默认 | 说明 |
| --- | --- | --- | --- |
| `title` | string | 必填 | 中文展示名；筛选条、卡片、页头都用它 |
| `description` | string | — | 卡片与页头简介 |
| `image` | string | — | 封面 / Wiki 角色图；缺省时用渐变 + 首字占位 |
| `author` | string | — | 作者 |
| `status` | `'ongoing' \| 'completed' \| 'paused'` | `ongoing` | 展示为「连载中 / 已完结 / 暂停更新」 |
| `tags` | string[] | `[]` | 标签 |
| `order` | number | `0` | 同级排序，越小越靠前 |
| `date` / `updated` | string | — | 时间；`updated` 用于「最近更新」 |
| `draft` | boolean | `false` | 预留 |
| `kind` | `'character' \| 'worldview'` | — | Wiki 条目分类；缺省按世界观处理 |
| `world` | string | — | Wiki 卡牌世界标签；缺省用所属分区标题 |
| `frame` | string | — | Wiki 角色卡外框；缺省用蓝色科技框 |

### 日期继承（不要留空）

章节正文（如 `chapter-01-drift/001.md`）**不需要**写 `date`。日期按下面顺序解析，保证每个章节和条目都有值：

```
文档 updated → 文档 date → 同级 index.md 的日期 → 小说根 index.md 的日期
```

- `NovelSection.date`：取 `index.md` 的日期，缺失时回退小说根日期。
- `NovelEntry.date`：取自身 `updated`/`date`，缺失时继承所属章节日期。
- 小说列表与页头的「最近更新」：取全部文档中最大的 `updated` 或 `date`（不再只看 `updated`）。
- 展示位置：小说行卡、小说页头、章节页头、wiki 分区头、篇目列表。

这样新增章节正文时不用逐篇补日期，也不会出现「日期为空」的状态。

**为什么单独建集合**：`content` 集合的 schema 是文章字段（分类、版式、阅读时长），小说需要 `order` / `status` 这类字段。两个集合可以共享同一批文件，互不影响。

> 注意：`content` 集合仍会索引这些文件，所以它们会进入总字数统计；文章列表用的是 `stem LIKE 'posts/%'`，不会混入。若不希望小说计入统计，把 `blog.config.ts` 的 `stats.includePaths` 设为 `['posts/%']`。

---

## 3. 查询与构建

全部收敛在 `app/utils/novel.ts`，组件不直接 `queryCollection`。

| 函数 | 作用 |
| --- | --- |
| `queryNovelCatalog()` | 取所有小说文档（列表页用，轻量字段） |
| `queryNovelDocs(slug)` | 取一本小说的全部文档（含正文） |
| `buildNovelCatalog(docs)` | 按目录归纳小说：章节数、wiki 数、篇数、最近更新（篇数只算章节正文，不含 wiki） |
| `buildNovelDetail(slug, docs)` | 归纳为 `chapters[]` + `wiki[]` + `docMap` |
| `humanizeSlug(slug)` | 英文 slug 的兜底展示名（正常情况用不到） |
| `getNovelStatusLabel(status)` | 状态中文名 |

### 目录归纳规则

```
novel/<slug>/index.md                  → 小说根
novel/<slug>/<chapter>/index.md        → 大章节（筛选条一项）
novel/<slug>/<chapter>/<entry>.md      → 章节下的篇目
novel/<slug>/wiki/<section>/index.md   → wiki 分区（wiki 页一项）
novel/<slug>/wiki/<section>/<entry>.md → wiki 条目
```

- `segments[0] === 'wiki'` 的归入 wiki 树，其余归入章节树。
- 章节标题取 `<chapter>/index.md` 的 `title`，缺失时用 `humanizeSlug` 兜底。
- wiki 分区标题取 `<section>/index.md` 的 `title`。
- 排序：`order` 升序 → 中文标题 `localeCompare('zh-CN')`。

### 缓存键

| 页面 | 键 |
| --- | --- |
| 列表 | `novel:catalog` |
| 详情 | `` `novel:${slug}` `` |

详情页用 `definePageMeta({ key: route => ... })` 强制按小说 slug 重建页面，避免客户端切换小说时复用旧数据。

---

## 4. 路由与交互

| 路由 | 内容 |
| --- | --- |
| `/novel` | 全部小说卡片列表 |
| `/novel/[novel]` | 小说二级页：页头 + 筛选条 + 内容区 |

二级页的筛选状态全部在 query 里：

| 参数 | 含义 | 示例 |
| --- | --- | --- |
| `tab` | `wiki` 或章节 slug | `?tab=chapter-01-drift` |
| `entry` | 选中篇目的相对 stem | `?entry=chapter-01-drift%2F001` |

- 默认 `tab=wiki`；非法值自动回落到 wiki。
- 切换 tab 会清空 `entry`。
- 打开篇目**不跳路由**，在内容区用 `<ContentRenderer>` 就地渲染；返回按钮清空 `entry`。
- 状态用 `useHydratedQuery`（与全站列表一致），避免 SSG 深链接在水合时重建内容。

这样设计的好处：一本小说只有一个 HTML 路由，Vercel / EdgeOne 的静态产物大小可控。

### 筛选条

- 第一项固定 `Wiki`。
- 其余项来自小说根下的一级文件夹（排除 `wiki`），**label 取该文件夹 `index.md` 的 `title`**。
- wiki 页列出 `wiki/` 下全部分区（即各大章节）；分区有 `index.md` 时提供「概览」按钮。

---

## 5. 预渲染

小说详情页由目录名决定，`nuxt.config.ts` 增加：

```ts
'prerender:routes': (ctx) => {
	const novelDir = resolve('./content/novel')
	if (!existsSync(novelDir))
		return
	ctx.routes.add('/novel')
	for (const name of readdirSync(novelDir)) {
		if (name.startsWith('.') || name.startsWith('_'))
			continue
		if (statSync(resolve(novelDir, name)).isDirectory())
			ctx.routes.add(`/novel/${name}`)
	}
},
```

即使爬虫没跟上，所有小说也会被写进预渲染列表。新增小说只需加目录，不需要改代码。

---

## 6. 新增一本小说

1. 建目录 `content/novel/<english-slug>/`。
2. 写 `index.md`：

```md
---
title: 中文书名
description: 一句话简介
status: ongoing
tags:
  - 科幻
order: 3
date: 2026-12-01
---

正文简介……
```

3. 建章节：`<chapter-slug>/index.md` 写中文 `title`，篇目放 `001.md`、`002.md`。
4. 建 `wiki/<chapter-slug>/index.md`（与章节目录同名），中文 `title`；设定条目放同目录。
5. `pnpm generate`，访问 `/novel` 确认新书出现、筛选条为中文。

**不需要改任何组件或查询代码**。如果筛选条出现英文，说明该章节缺少 `index.md` 或 `title` 没写。

---

## 7. 部署

| 平台 | 构建命令 | 输出目录 | 备注 |
| --- | --- | --- | --- |
| Vercel | `pnpm generate` | `dist` | 纯静态，无需 Serverless Function |
| EdgeOne Makers | `pnpm generate` | `dist` | `edgeone.json` 仅处理 headers / redirects |

- 小说页没有任何服务端 API，部署后不依赖 Node 运行时。
- 图片走 `docs/10-images.md` 的构建期 IPX 管线：`UtilImg` 生成 `_ipx` 变体，运行时同样不依赖服务端。
- 如果之后把 `entry` 改成独立路由（`/novel/[novel]/[...entry]`），必须同步扩展预渲染列表，否则深层链接会 404。

---

## 8. 限制

| 限制 | 说明 | 升级路径 |
| --- | --- | --- |
| 详情页一次性加载一本小说全部正文 | 页面 payload 随小说体量增长 | 改为按 `entry` 单独 `useAsyncData`，键 `novel:<slug>:<entry>` |
| 篇目在页内渲染而非独立路由 | 不利于单篇分享到站外 | 增加可选 catch-all 路由并预渲染 |
| wiki 只有两级（分区 / 条目） | 更深的层级会被当成条目 | 需要时在 `buildNovelDetail` 里递归建树 |
| 中文名依赖 frontmatter | 缺 `title` 时回退英文 | 在 CI 里对 `content/novel/**/index.md` 检查 `title` 必填（schema 已强制） |

---

## 9. 验收清单

- [ ] `/novel` 列出全部小说，卡片显示中文名、章节数、wiki 数、篇数
- [ ] 点击卡片进入 `/novel/<slug>`
- [ ] 筛选条第一项是 `Wiki`，其余为中文章节名
- [ ] Wiki 页列出 `wiki/` 下全部分区，分区名中文
- [ ] 点击章节显示章节简介 + 篇目列表
- [ ] 点击篇目在页内渲染正文，返回按钮回到列表
- [ ] 刷新带 `?tab=...&entry=...` 的地址，内容不闪、不重建
- [ ] 暗色、375px 窄屏、键盘 Tab 顺序正常
- [ ] `pnpm generate` 产物中存在 `/novel/<slug>/index.html`
- [ ] Vercel / EdgeOne 部署后直接访问详情页不 404

---

## 10. 相关代码

| 文件 | 职责 |
| --- | --- |
| `content.config.ts` | `novel` 集合与 schema |
| `app/types/novel.ts` | 文档、条目、分区、详情类型 |
| `app/utils/novel.ts` | 查询与目录归纳 |
| `app/components/novel/NovelCard.vue` | 列表卡片 |
| `app/components/novel/NovelFilter.vue` | 筛选条 |
| `app/components/novel/NovelEntryList.vue` | 篇目列表 |
| `app/components/novel/NovelWikiPanel.vue` | wiki 分区 |
| `app/components/novel/NovelReader.vue` | 页内阅读区 |
| `app/pages/novel/index.vue` | 列表页 |
| `app/pages/novel/[novel].vue` | 二级页 |
| `nuxt.config.ts` | 预渲染路由 |
