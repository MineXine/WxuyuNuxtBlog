# 10 · 构建期 IPX 图片管线

> 目标：组件声明「我显示多大」，构建期由 Nuxt Image 生成 `_ipx` 变体，运行时浏览器直接复用构建产物，不再请求外部缩放服务。
> 约束：必须同时跑在 Vercel 与 EdgeOne Makers 的**静态部署**上，不能依赖 Node 运行时。

---

## 1. 方案选择

| 方案 | 结论 |
| --- | --- |
| `ipxStatic`（当前方案） | 构建期生成 `/_ipx/w_xxx/...` 静态文件，运行时零服务端依赖，保留构建产物即可部署到静态托管 |
| `ipx` 运行时 | 需要 Node 服务端；`nuxt generate` 后没有 `/_ipx` 端点，不可用 |
| `wsrv` 等外部缩放服务 | 依赖第三方可用性，站内图片也需要公网回源；只保留给外链/镜像图回退 |
| Vercel Image Optimization | 只在 Vercel 生效，EdgeOne 没有对应端点，不可移植 |
| CSS 缩放原图 | 小卡片也下载 4K 图，流量与解码都浪费 |

因此站内图片统一走 **Nuxt Image `ipxStatic`**：构建产物里保留 `_ipx` 目录，页面里的 `<img>` 直接指向这些文件。

---

## 2. 工作链路

```
public/image/... 原图
        ↓
UtilImg（内部 NuxtImg）声明 displayWidth
        ↓
pnpm generate（生产环境 provider: ipxStatic）
        ↓
dist/_ipx/w_<宽度>/image/... 静态变体
        ↓
<img srcset="... 1x, ... 1.5x, ... 2x">
```

关键点：

- 同一张图按组件 `displayWidth` 生成 **1x / 1.5x / 2x** 三档，例如 `48 -> 48/72/96`、`480 -> 480/720/960`。
- 变体在**构建期**生成一次；运行时浏览器按 `srcset` 与设备像素比选择，不再触发服务端或远程缩放。
- 构建产物 `_ipx` 必须原样部署，不能被 SPA fallback 或清理脚本删掉。
- 外链图片（头像、友链图标等）无法被 IPX 读取，保留原图 `<img>`；`og:image` 等 SEO 字段继续使用原始绝对地址。

---

## 3. 配置

`nuxt.config.ts`：

```ts
image: {
	// 站内图片在构建期生成 _ipx 变体，运行时直接复用，不再请求外部缩放服务
	densities: [1, 1.5, 2],
	provider: env.NODE_ENV === 'production' ? 'ipxStatic' : 'ipx',
},
```

`app/app.config.ts`：

```ts
image: {
	/** ipx：使用 Nuxt Image 构建产物；none：原图直出；wsrv/custom：旧运行时方案 */
	provider: 'ipx' as 'none' | 'ipx' | 'wsrv' | 'custom',
	quality: 78,
	widths: [240, 320, 480, 640, 800, 960, 1280, 1600, 1920],
	maxWidth: 2048,
},
```

| 配置 | 作用 |
| --- | --- |
| `nuxt.config.ts -> image.provider` | 生产 `ipxStatic` 生成静态文件；开发 `ipx` 走本地服务 |
| `nuxt.config.ts -> image.densities` | 1x / 1.5x / 2x 三档 |
| `appConfig.image.provider` | `UtilImg` 用它判断是否走 IPX；`none` 时回退原生 `<img>` |
| `appConfig.image.quality` | 保留给旧方案/兼容代码，IPX 分支使用 `UtilImg` 的 `quality` prop 或 Nuxt 默认值 |

> **注意**：不要把裸 `sizes="28vw"` 直接传给 `NuxtImg`。当前 `@nuxt/image` 的 `parseSizes` 会把裸长度解析成 `0w` srcset，因此 `UtilImg` 只用 `displayWidth` + densities 生成 x 描述符；`sizes` prop 仅为兼容旧调用保留。

---

## 4. 组件 API：`UtilImg`

```vue
<UtilImg
	src="/image/PostCover/example.avif"
	alt="封面"
	display-width="480"
/>
```

| Prop | 类型 | 作用 |
| --- | --- | --- |
| `src` | `string` | 必填；站内 `/image/...` 走 IPX，`http(s)` 外链走原图 |
| `alt` | `string` | 默认 `''`；装饰图必须显式空字符串 |
| `display-width` | `number \| string` | **1x 显示宽度（CSS px）**，生成 1x / 1.5x / 2x 三档 |
| `width` / `height` | `number \| string` | 原始尺寸约束；`display-width` 缺省时用 `width`，两者都传时输出 `aspect-ratio` |
| `fit` / `quality` / `format` | `ImageFit` / `number` / `ImageFormat` | 透传给 Nuxt Image 的缩放参数（`format: 'auto'` 时不下发格式） |
| `priority` | `boolean` | 首屏关键图：`loading="eager"` + `fetchpriority="high"` |
| `mirror` | `ImgService` | 旧版镜像服务，走原生 `<img>` 回退 |
| `filter` | `string` | 直接写到 `style.filter` |
| `densities` | `string` | 兼容旧用法；未传时使用 `1x 1.5x 2x` |
| `sizes` | `string` | 兼容旧组件调用；**不参与 IPX srcset 计算** |

渲染结果示例（`display-width="480"`）：

```html
<img
  width="480"
  data-nuxt-img
  src="/_ipx/w_480/image/PostCover/example.avif"
  srcset="/_ipx/w_480/... 1x, /_ipx/w_720/... 1.5x, /_ipx/w_960/... 2x"
  loading="lazy"
  decoding="async"
>
```

---

## 5. 各组件声明的显示尺寸

改组件布局时，**同步改这里的数值**；否则构建出的档位会偏大或偏小。

| 组件 | `display-width` | 依据 |
| --- | --- | --- |
| `post/Article.vue` 封面 | 320 | 首页实测 318px；首篇 `priority` + `preload` |
| `post/Slide.vue` 封面 | 200 | 桌面实测 200px；首张 `priority` |
| `blog/BlogHeader` Logo | 48 | `height: 3em` |
| `blog/BlogWidget` 背景图 | 132 | 实测 132px；外链不走 IPX |
| `content/Badge` 图标 | 24 | `height: 1.6em`（约 22px） |
| `content/LinkCard` 图标 | 48 | `height: 3rem` |
| `content/LinkBanner` 横幅 | 732 | 正文列宽 100% |
| `content/FeedCard` 头像 | 40 | `2.5rem` |
| `content/FeedCard` 站点图标 | 24 | `1.5rem` |
| `content/Pic` 正文图 | `width` 或 720 | 正文列宽（实测 732px，720 档近似） |
| `novel/NovelCard` 封面 | 104 | `width: 6.5em` |
| `novel/[novel]` 页头封面 | 120 | `width: 7.5em` |
| `page/Bangumi/Card` 封面 | 150 | 番剧卡封面 `min-width: 150px` |
| `page/Circle/Card` 头像 | 32 | `2em` |
| `page/Circle/FilterBar` 头像 | 18 | 筛选下拉项 |
| `page/equipment/Card` 设备图 | 348 | 设备卡实测 348px |
| `page/equipment/Card` 品牌 Logo | 24 | `height: 1.1rem` |
| `pages/hot.vue` 平台图标 | 20 | 20px 图标 |
| `UtilImg` 未声明宽度兜底 | 720 | 避免拉 4K 原图 |

新增图片组件时，必须回答：**1x 显示多宽？** 答不上来就先别写 `<img>`，也不要直接写裸 `<img>`。

### 首屏图片与性能

- 首页首篇文章封面传 `priority` + `preload`（`loading="eager"`、`fetchpriority="high"` + `<link rel="preload">`），首张轮播图只传 `priority`；其余卡片继续 `loading="lazy"`。
- `NuxtLink` 默认预取改为 **交互时触发**（`experimental.defaults.nuxtLink.prefetchOn = { visibility: false, interaction: true }`），避免首屏按视口批量拉取 `_payload.json` 与路由 chunk。
- 避让面板的布局读取已集中到 `requestAnimationFrame`，避免水合后同步 `getBoundingClientRect` 造成强制重排。

---

## 6. 部署（Vercel / EdgeOne Makers）

### 通用

1. 构建命令 `pnpm generate`，输出目录 `dist`（指向 `.output/public`）。
2. 构建会同时产出 `.output/public/_ipx`；部署时必须完整保留该目录。
3. `_ipx` 属于构建产物，已被 `.gitignore` 忽略，不要提交到仓库。
4. 静态服务器需要为图片返回正确 MIME（`.avif` / `.webp` / 原图后缀）；Vercel、EdgeOne 默认满足。
5. 不要为 `/_ipx/*` 配置 SPA fallback 到 `200.html`，否则变体会返回 HTML。

### Vercel

- Framework 选 Nuxt 或 Other，Build Command `pnpm generate`，Output Directory `dist`。
- 纯静态项目，不需要 Serverless Function 处理图片。
- 构建日志里应能看到 `/_ipx/w_...` 预渲染记录；若没有，检查 `env.NODE_ENV` 是否为 `production`。

### EdgeOne Makers

- 同样按静态站点部署，Build Command `pnpm generate`，Output Directory `dist`。
- `edgeone.json` 只负责 headers / redirects，与图片链路无关；无需为 `_ipx` 增加规则。

### 缓存

- `_ipx/w_480/...`、`_ipx/w_720/...` 是独立静态文件路径，天然可作为 CDN 缓存键。
- 图片内容变化后需要重新构建，生成新的 `_ipx` 文件；不要在 URL 上追加随机参数。

---

## 7. 验收

**构建期**

```bash
pnpm generate
```

检查：

- `dist/_ipx` 存在且有文件，例如 `find dist/_ipx -type f | wc -l`。
- 页面 HTML 中本地图片是 `/_ipx/w_...`，没有 `src="/image/..."` 直连。
- `srcset` 是 `1x / 1.5x / 2x`，没有 `0w`。
- `dist/api/recent-comments`、`dist/api/stats` 等预渲染 API 仍存在（控制台依赖）。

**浏览器**

1. DevTools → Network，筛选 `Img`，确认本地图从 `/_ipx/` 加载且无 404。
2. 切换 DPR，确认浏览器选择了对应密度的变体。
3. 检查 `document.images` 中 `complete && naturalWidth === 0` 的破图数量为 0。

---

## 8. 限制与注意事项

| 限制 | 说明 |
| --- | --- |
| 需要构建 | 新增站内图片或修改 `displayWidth` 后必须重新 `pnpm generate`，不会在运行时补生成 |
| 只处理站内图 | 外链头像、友链图标、`og:image` 不走 IPX；`mirror` 图保留原生 `<img>` |
| `sizes` 不参与 IPX | 为规避 `0w` srcset，当前只用 `displayWidth` 密度档位；需要视口响应式时先修 `parseSizes` 或改用自定义 sizes 数组 |
| 变体数量 | 每个显示宽度产生 3 个文件，大图（如 720/1080/1440）会增大构建产物，需按实际显示尺寸收敛 |
| ICO | 依赖 `patches/ipx.patch` 让 Sharp 跳过 ICO 处理 |
| 构建产物 | `_ipx` 在 `dist` / `.output/public` 下，不提交 Git；清理 `dist` 会一并删除 |

---

## 9. 相关代码

| 文件 | 职责 |
| --- | --- |
| `nuxt.config.ts` | `ipxStatic` / `ipx` provider 与 densities |
| `app/app.config.ts` | `image.provider` 模式开关与兼容配置 |
| `app/types/image.ts` | 图片类型定义 |
| `app/components/util/Img.vue` | `UtilImg`：站内 `NuxtImg` + 外链原生 `<img>` |
| `app/utils/img.ts` | 旧运行时方案的 URL/srcset 工具，保留给兼容代码 |
| `app/components/content/Pic.vue` | Markdown 正文图与灯箱 |
| `app/components/page/equipment/Card.vue` | 设备大图、品牌 Logo 的 `UtilImg` 迁移示例 |
