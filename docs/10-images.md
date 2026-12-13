# 10 · 运行时图片缩放

> 目标：组件声明「我显示多大」，图片就按这个尺寸取，**不预先导出多套图，也不为新图重新构建**。
> 约束：必须同时跑在 Vercel 与 EdgeOne Makers 的**静态部署**上，不能依赖 Node 服务端。

---

## 1. 为什么不用 `@nuxt/image` 的默认链路

| 方案 | 问题 |
| --- | --- |
| IPX（Nuxt Image 默认） | 需要 Node 运行时；`nuxt generate` 后没有 `/_ipx` 端点 |
| Vercel Image Optimization | 只在 Vercel 生效，EdgeOne 没有对应端点，不可移植 |
| 构建期生成多尺寸 | 新增图片要重新构建；尺寸组合爆炸 |
| CSS 缩放原图 | 小卡片也下载 4K 图，流量与解码都浪费 |

所以本项目把「缩放」放到**一个可替换的 URL 服务**上，构建只产出原图地址，浏览器按 `srcset` 选择宽度。

---

## 2. 工作链路

```
Vite / public 产出图片 URL（hashed 或站内路径）
        ↓
组件声明 display-width / sizes
        ↓
UtilImg 生成 1x / 1.5x / 2x 三个 URL（带 w 参数）
        ↓
浏览器按 sizes + DPR 选一个写进 srcset
        ↓
图片服务按 w 缩放，首次生成后缓存
```

关键点：

- 缩放发生在**请求时**，所以新增图片不需要重新生成任何尺寸。
- 组件只声明**显示宽度**，不关心主题、设备、DPR。
- 图片 URL 是**内容寻址**的（构建后带 hash），缓存不会串图。

---

## 3. 配置

`app/app.config.ts`：

```ts
image: {
	/** none：原图直出；wsrv：公共图片服务；custom：自建端点 */
	provider: 'wsrv' as 'none' | 'wsrv' | 'custom',
	/** custom 端点，接收 url / w / fit / q / format 查询参数 */
	customBase: '',
	/** 站内相对路径转绝对 URL 时使用的地址，留空则取 blogConfig.url */
	baseUrl: '',
	/** 开发环境是否也走远程缩放；默认关闭，避免本地新图在线上尚不存在时 404 */
	devTransform: false,
	quality: 78,
	widths: [240, 320, 480, 640, 800, 960, 1280, 1600, 1920],
	maxWidth: 2048,
},
```

| 字段 | 说明 |
| --- | --- |
| `provider` | `none` 完全不改写 URL；`wsrv` 使用 `https://wsrv.nl/`；`custom` 使用 `customBase` |
| `customBase` | 自建缩放端点，例如 `https://img.example.com/resize` 或同源 `/_image` |
| `baseUrl` | 站内 `/cover.png` 需要转成绝对地址才能被外部服务抓取；默认用 `blogConfig.url` |
| `devTransform` | 开发环境是否也走远程缩放；默认 `false`，直接用原图，避免新图尚未上线时 404 |
| `quality` | 默认 78；可在组件上用 `quality` 覆盖 |
| `widths` | 未声明 `display-width` 时的候选宽度 |
| `maxWidth` | 任何请求的宽度上限 |

### provider 选择

| 场景 | 建议 |
| --- | --- |
| 公开站点，图片可被第三方读取 | `wsrv`（默认，仓库已在用 wsrv 处理头像） |
| 图片在私有存储 / 需要签名 | `custom`，指向自己的缩放端点或 CDN |
| 只做本地预览、不想外发请求 | `none`（此时 `srcset` 为空，浏览器用原图） |

`custom` 端点收到的查询参数固定为：`url`、`w`、`h`（可选）、`fit`、`q`、`format`。
自建端点只要按这些参数返回图片即可，Vercel Function、EdgeOne Edge Function、Cloudflare Worker、imgproxy 都能实现。

---

## 4. 组件 API：`UtilImg`

```vue
<UtilImg
	src="/cover.webp"
	alt="封面"
	display-width="480"
	sizes="(max-width: 528px) 100vw, 40vw"
/>
```

| Prop | 类型 | 作用 |
| --- | --- | --- |
| `src` | `string` | 必填；支持站内路径、`http(s)`、已构建的 hashed 资源 |
| `alt` | `string` | 默认 `''`；装饰图必须显式空字符串 |
| `display-width` | `number \| string` | **1x 显示宽度（CSS px）**，生成 1x / 1.5x / 2x 三档 |
| `sizes` | `string` | 原生 `sizes`，告诉浏览器不同视口下的显示宽度 |
| `width` / `height` | `number \| string` | 兼容旧用法：尺寸上限；两者都传时输出 `aspect-ratio` 防抖动 |
| `fit` | `'inside' \| 'cover'` | 服务端缩放方式，默认 `inside`（等比缩放，裁切交给 CSS） |
| `quality` | `number` | 覆盖全局质量 |
| `format` | `'webp' \| 'avif' \| 'auto'` | 默认 `webp` |
| `priority` | `boolean` | 首屏关键图：`loading="eager"` + `fetchpriority="high"` |
| `mirror` | `ImgService` | 旧版镜像服务，在缩放前拼接 |
| `filter` | `string` | 直接写到 `style.filter` |

渲染结果示例：

```html
<img
  src="https://wsrv.nl/?url=...&w=480&fit=inside&q=78&output=webp"
  srcset="...w=480 480w, ...w=720 720w, ...w=960 960w"
  sizes="(max-width: 528px) 100vw, 40vw"
  loading="lazy" decoding="async"
>
```

---

## 5. 各组件声明的显示尺寸

改组件布局时，**同步改这里的数值**，否则会取到过大或过小的图。

| 组件 | `display-width` | `sizes` | 依据 |
| --- | --- | --- | --- |
| `post/Article.vue` 封面 | 480 | `(max-width: 528px) 100vw, 40vw` | 卡片封面占 40%，移动端通栏 |
| `post/Slide.vue` 封面 | 320 | `(max-width: 768px) 80vw, 28vw` | 轮播卡最小 12rem，桌面约 28% |
| `blog/BlogHeader` Logo | 48 | `48px` | `height: 3em` |
| `blog/BlogWidget` 背景图 | 280 | `280px` | 右栏宽度 |
| `content/Badge` 图标 | 32 | `32px` | `height: 1.6em` |
| `content/LinkCard` 图标 | 80 | `80px` | `height: 3rem`，`max-width: 5rem` |
| `content/LinkBanner` 横幅 | 528 | `(max-width: 768px) 100vw, 528px` | 文章内最大宽度 |
| `content/FeedCard` 头像 | 40 | `40px` | `2.5rem` |
| `content/FeedCard` 站点图标 | 24 | `24px` | `1.5rem` |
| `content/Pic` 正文图 | `width` 或 720 | `(max-width: 768px) 100vw, 720px` | 正文列宽 |
| `novel/NovelCard` 封面 | 160 | `(max-width: 528px) 30vw, 160px` | 列表卡封面 |
| `novel/[novel]` 页头封面 | 160 | `160px` | 页头封面 |

新增图片组件时，必须回答两个问题：**1x 显示多宽？在不同视口下占多宽？** 答不上来就先别写 `<img>`。

---

## 6. 部署（Vercel / EdgeOne Makers）

### 通用

1. `blog.config.ts` 的 `url` 必须是**线上真实地址**。站内相对图片会被拼成绝对 URL 再交给缩放服务。
2. 构建命令 `pnpm generate`，输出目录 `dist`。
3. 缩放请求由浏览器直接发往 `wsrv.nl` 或 `customBase`，不经过站点服务器，静态托管即可。
4. 不需要 CORS 配置：`<img>` 不受同源策略限制。

### Vercel

- Framework 选 Nuxt 或 Other，Build Command `pnpm generate`，Output Directory `dist`。
- 若使用自建端点，`customBase` 填该端点的公网地址即可；不要依赖 Vercel 私有图片优化端点，它在非 Next 项目中不保证存在。

### EdgeOne Makers

- 同样按静态站点部署，Build Command `pnpm generate`，Output Directory `dist`。
- `edgeone.json` 只负责 headers / redirects，与图片链路无关；除非新增 API 路径，不需要改。
- 若图片存放在腾讯云 COS 并开启图片处理，把 `customBase` 指向 COS 的图片处理地址，并把参数名差异在自定义端点里转译。

### 缓存

- `wsrv` 与大多数 CDN 会按完整 URL 缓存；`w` 不同即不同缓存键。
- 图片内容变化时，Vite 会产出新的 hash 文件名，URL 变化，缓存自动失效。
- 不要给缩放 URL 再加随机查询参数，否则缓存永远不命中。

---

## 7. 验收

**开发期**

1. DevTools → Network，筛选 `Img`，确认请求带 `w=...` 且同一张图出现 1–3 个不同 `w`。
2. 切换设备像素比（DevTools 设备栏），确认浏览器选择了更大的候选。
3. 关闭 JS，图片仍显示（`src` 是有效 URL）。

**构建期**

```bash
pnpm generate
```

检查 `dist` 中某个页面 HTML：

- `<img>` 有 `srcset` 与 `sizes`；
- `src` 不是 `undefined`；
- 没有把 `http://localhost` 写进图片 URL。

**性能**

- Lighthouse 的 `Properly size images` 不应再报大图；
- CLS 不因图片加载而抖动（有宽高比或固定容器）。

---

## 8. 限制与注意事项

| 限制 | 说明 |
| --- | --- |
| 依赖第三方可用性 | 服务不可用时会回退原图，但失去缩放收益；关键站点建议自建 `custom` 端点 |
| 缩放失败回退 | `UtilImg` 监听 `error`，首次失败后改用原图并移除 `srcset`，只回退一次 |
| 私有图片不可用 | 公共缩放服务无法访问鉴权资源，必须用 `custom` + 签名 |
| `data:` / `blob:` 直出 | 这类 URL 不经过缩放，避免服务抓取失败 |
| 绝对地址依赖 `blog.config.url` | 生产构建时站内相对路径会被拼成该域名；开发环境默认直出原图 |
| 不做服务端裁切 | 默认 `inside`，裁切由 CSS `object-fit` 完成，避免不同尺寸裁出不同构图 |

---

## 9. 相关代码

| 文件 | 职责 |
| --- | --- |
| `app/types/image.ts` | 配置与选项类型 |
| `app/utils/img.ts` | `getImageWidths`、`getImageTransformUrl`、`getImageSrcSet` |
| `app/components/util/Img.vue` | `UtilImg` 组件 |
| `app/app.config.ts` | 全局图片配置 |
