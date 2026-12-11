import { resolve } from 'node:path'
import type { NitroConfig } from 'nitropack'
import { arch, env, version as nodeVersion, platform } from 'node:process'
import { pathToFileURL } from 'node:url'
import { name as ciName, CLOUDFLARE_PAGES, GITHUB_ACTIONS, NETLIFY } from 'ci-info'
import { mapValues } from 'es-toolkit/object'
import { pascalCase } from 'es-toolkit/string'
import { Temporal } from 'temporal-polyfill'
import blogConfig from './blog.config'
import packageJson from './package.json'
import redirectList from './redirects.json'

function pluginPath(path: string) {
	return pathToFileURL(resolve(`./remark-plugins/${path}.ts`)).href
}

/** 路径开头的多余斜杠 */
const LEADING_SLASH_RE = /^\/+/

/** markdown 扩展名 */
const MD_EXT_RE = /\.mdx?$/

// 此处配置无需修改
export default defineNuxtConfig({
	app: {
		head: {
			meta: [
				{ name: 'author', content: [blogConfig.author.name, blogConfig.author.email].filter(Boolean).join(', ') },
				{ name: 'color-scheme', content: 'light dark' },
				// 此处为元数据的生成器标识，不建议修改
				{ 'name': 'generator', 'content': `${pascalCase(packageJson.name)} ${packageJson.version}`, 'data-github-repo': packageJson.homepage },
				{ name: 'mobile-web-app-capable', content: 'yes' },
			],
			link: [
				{ rel: 'icon', href: blogConfig.favicon },
				{ rel: 'alternate', type: 'application/atom+xml', href: '/atom.xml' },
				{ rel: 'preconnect', href: 'https://source.yjluo.top' },
				{ rel: 'preconnect', href: blogConfig.author.homepage },
				// { rel: 'stylesheet', href: '/assets/css/artalk.css', media: 'none', onload: 'this.media="all"'  },
        { rel: 'stylesheet', href: 'https://s4.zstatic.net/ajax/libs/lxgw-wenkai-screen-web/1.520.0/lxgwwenkaigbscreen/result.css', media: 'none', onload: 'this.media="all"'  },
			],
			templateParams: {
				separator: '|',
			},
			titleTemplate: `%s %separator ${blogConfig.title}`,
			script: blogConfig.scripts as any,
		},
		rootAttrs: {
			id: 'blog-root',
		},
	},

	compatibilityDate: '2024-08-03',

	components: [
		{ path: '~/components/partial', prefix: 'Z' },
		'~/components',
	],

	css: [
		'@/assets/css/animation.scss',
		'@/assets/css/article.scss',
		'@/assets/css/color.scss',
		'@/assets/css/font.scss',
		'@/assets/css/main.scss',
		'@/assets/css/reusable.scss',
    '@/assets/css/WuWuGameColor.scss',
	],

	// @keep-sorted
	experimental: {
		extractAsyncDataHandlers: true,
		typescriptPlugin: true,
	},

	features: {
		inlineStyles: false,
	},

	hooks: {
		// 诊断：SSR / prerender 渲染出错时打印堆栈。
		// nitro.hooks.error 对 prerender 的 500 不触发，所以这里再挂一层
		'app:error'(error) {
			console.error('[app:error]', String((error as Error)?.stack ?? error).slice(0, 900))
		},
		'vue:error'(error) {
			console.error('[vue:error]', String((error as Error)?.stack ?? error).slice(0, 900))
		},
	},

	nitro: {
		hooks: {
			// 诊断：prerender 期间页面 500 时把真实堆栈打出来
			//（Nitro 默认只记状态码，日志里看不到原因）
			error(error, { event }) {
				console.error('[nitro:error]', event?.path ?? '(unknown)', String((error as Error)?.stack ?? error).slice(0, 800))
			},
		},
		prerender: {
			// 修复部分平台会在文章路径后添加 `/`，导致闪现 404 错误
			// https://github.com/nuxt/content/issues/2378
			autoSubfolderIndex: CLOUDFLARE_PAGES || GITHUB_ACTIONS || NETLIFY ? false : undefined,
			/** 历史文章里指向原始 markdown 的 /raw/*.md 链接不是页面，跳过预渲染（前缀匹配） */
			ignore: ['/raw/'],
		},
	},

	// @keep-sorted
	routeRules: {
		...Object.entries(redirectList)
			.reduce<NitroConfig['routeRules']>((acc, [from, to]) => {
				acc![from] = { redirect: { to, statusCode: 308 } }
				return acc
			}, {}),
		'/api/stats': { prerender: true, headers: { 'Content-Type': 'application/json' } },
		'/atom.xml': { prerender: true, headers: { 'Content-Type': 'application/xml' } },
		'/favicon.ico': { redirect: { to: blogConfig.favicon } },
		'/zhilu.opml': { prerender: true, headers: { 'Content-Type': 'application/xml' } },
		// 模型资源与运行时：内容不可变，给足长期缓存（二进制骨架 + 贴图动辄 1~2MB）
		'/models/**': { headers: { 'cache-control': 'public, max-age=31536000, immutable' } },
		'/vendor/**': { headers: { 'cache-control': 'public, max-age=31536000, immutable' } },
		// 模型库：列表与每篇模型文章都走静态生成（SSG）
		'/spine': { prerender: true },
		'/spine/**': { prerender: true },
	},

	runtimeConfig: {
		// @keep-sorted
		public: {
			arch,
			buildTime: Temporal.Now.zonedDateTimeISO().toString(),
			// EdgeOne 检测暂时不可用
			ci: env.TENCENTCLOUD_RUNENV === 'SCF' ? 'EdgeOne' : ciName || '',
			// ISPEAK 说说（kkapi.open.minexine.com）—— 说说列表 + MDC 组件配置
			ispeakDefault: {
				apiBase: env.ISPEAK_API || 'https://kkapi.open.minexine.com/api',
				author: env.ISPEAK_AUTHOR || '6af86a5c61a17126ab19bee5',
				limit: Number(env.ISPEAK_LIMIT || 10),
			},
			// Memos 碎碎念组件 runtimeConfig（页面可覆盖 appConfig.memos）
			memosDefault: {
				memos: env.MEMOS_URL || 'https://s.dusays.com',
				username: env.MEMOS_USERNAME || 'MineXine',
				limit: Number(env.MEMOS_LIMIT || 10),
				// 写操作令牌（评论 / 喜欢 / 非喜欢 / 收藏）；未配置时前端自动降级为只读
				token: env.MEMOS_TOKEN || '',
			},
			nodeVersion,
			platform,
			processReporterLatestEndpoint: env.PROCESS_REPORTER_LATEST_ENDPOINT || blogConfig.presence?.latestEndpoint || '',
		},
	},

	/** 在生产环境启用 sourcemap */
	// sourcemap: true,

	typescript: {
		nodeTsConfig: {
			// @keep-sorted
			include: [
				'../remark-plugins/**/*.ts',
				'../scripts/**/*.ts',
			],
		},
	},

	vite: {
		css: {
			preprocessorOptions: {
				scss: {
					additionalData: '@use "@/assets/css/_variable.scss" as *;',
				},
			},
		},
		define: {
			/** 在生产环境启用 Vue DevTools */
			// __VUE_PROD_DEVTOOLS__: 'true',
			/** 在生产环境启用 Vue 水合不匹配详情 */
			// __VUE_PROD_HYDRATION_MISMATCH_DETAILS__: 'true',
		},
		optimizeDeps: {
			// @keep-sorted
			include: ['@shikijs/colorized-brackets', '@shikijs/transformers', '@unhead/schema-org/vue', '@vue/devtools-core', '@vue/devtools-kit', 'embla-carousel-autoplay', 'embla-carousel-vue', 'embla-carousel-wheel-gestures', 'es-toolkit/array', 'es-toolkit/promise', 'es-toolkit/string', 'minisearch', 'parse-domain', 'plain-shiki', 'shiki/themes/catppuccin-latte.mjs', 'shiki/themes/one-dark-pro.mjs', 'temporal-polyfill', 'vue-tippy'],
		},
		server: {
			allowedHosts: true,
    },
	},

	// @keep-sorted
	modules: [
		'@bikariya/image-viewer',
		'@bikariya/modals',
		'@bikariya/shiki',
		'@nuxt/a11y',
		'@nuxt/content',
		'@nuxt/hints',
		'@nuxt/icon',
		'@nuxt/image',
		'@nuxtjs/color-mode',
		'@nuxtjs/seo',
		'@pinia/nuxt',
		'@vueuse/nuxt',
		'nuxt-llms',
		'unplugin-yaml/nuxt',
	],

	colorMode: {
		preference: 'system',
		fallback: 'light',
		classSuffix: '',
		storage: 'cookie',
	},

	content: {
		build: {
			markdown: {
				highlight: false,
				// @keep-sorted
				remarkPlugins: {
					[pluginPath('remark-music')]: {},
					'remark-math': {},
					'remark-reading-time': {},
				},
				// @keep-sorted
				rehypePlugins: {
					[pluginPath('rehype-meta-slots')]: {},
					'rehype-katex': {},
				},
				toc: { depth: 4, searchDepth: 4 },
			},
		},
		experimental: {
			sqliteConnector: 'native',
		},
	},

	hooks: {
		'ready': () => {
			console.info(`
================================
${pascalCase(packageJson.name)} ${packageJson.version}
${packageJson.homepage}
================================
`)
		},
		'content:file:afterParse': (ctx) => {
			const { permalink, path } = ctx.content as Record<string, string | undefined>
			// 优先使用自定义链接（permalink/abbrlink），其次隐藏基于文件路由的 URL 中的 /posts 前缀
			if (permalink)
				ctx.content.path = permalink
			else if (blogConfig.article.hidePostPrefix && path?.startsWith('/posts/'))
				ctx.content.path = path.slice('/posts'.length)

			// 小说正文：默认 path 会把中文目录名 slug 化成 /novel///01，
			// 导致不同章节撞成同一个路径、wiki 条目查不到（prerender 时 404）。
			// 这里按文件路径重建，保留「卷名 / 章节名」原文。
			// file.id 在不同环境形态不一（novel/x.md / content/novel/x.md / 绝对路径），三种都兜住。
			try {
				const file = ctx.file as { id?: string, path?: string, filePath?: string } | undefined
				const raw = String(file?.id ?? file?.path ?? file?.filePath ?? '').split('\\').join('/').replace(LEADING_SLASH_RE, '')
				// file.id 在不同环境形态不一，三种都覆盖（且不误伤 content/posts/novel/…）：
				//   novel/x.md                 → 相对 id
				//   content/novel/x.md         → 带 content 前缀（EdgeOne 构建环境）
				//   <任意前缀>/content/novel/x.md → 绝对路径
				let rel = ''
				if (raw.startsWith('novel/'))
					rel = raw
				else if (raw.startsWith('content/novel/'))
					rel = raw.slice('content/'.length)
				else {
					const at = raw.indexOf('content/novel/')
					if (at >= 0)
						rel = raw.slice(at + 'content/'.length)
				}
				if (rel) {
					ctx.content.path = `/${rel.replace(MD_EXT_RE, '')}`
				}
				else if (raw.startsWith('novel/') || raw.includes('content/novel/')) {
					// 诊断：path 里有 novel 却没匹配上，说明 file 的形态是第四种，
					// 把真实字段名与取值打出来，下次构建即可据此精确修复
					console.warn('[novel] 未识别的路径形态：', JSON.stringify({
						keys: Object.keys((ctx.file ?? {}) as Record<string, unknown>),
						raw,
					}).slice(0, 300))
				}
			}
			catch (error) {
				console.warn('[novel] 重建 path 失败，已跳过：', String(error).slice(0, 120))
			}
		},
	},

	icon: {
		customCollections: [
			{ prefix: 'zi', dir: './app/assets/icons' },
		],
		clientBundle: {
			scan: {
				globInclude: ['**\/*.{vue,jsx,tsx,ts,md,mdc,mdx}'],
			},
		},
	},

	image: {
		// 尽量以这些密度点对点显示
		densities: [1, 1.5, 2],
		format: ['avif', 'webp'],
		// Neylify 下 netlify 处理器无法显示站外图片，ipx 处理器无法显示站内图片，需彻底禁用
		// https://github.com/nuxt/image/issues/1353
		// 静态托管（Vercel / EdgeOne 等）没有 Node 运行时：
		// Vercel 的 /_vercel/image 对本项目只是透传原图（其它宽度一律 400），构建期还会 404，
		// 统一改成构建期预生成的 ipxStatic —— 产物自带各档尺寸，不依赖运行时、无平台差异
		provider: NETLIFY ? 'none' : (process.env.NODE_ENV === 'production' ? 'ipxStatic' : 'ipx'),
	},

	linkChecker: {
		// @keep-sorted
		skipInspections: [
			'no-baseless',
			'no-non-ascii-chars',
			'no-uppercase-chars',
		],
	},

	llms: {
		domain: blogConfig.url,
		title: blogConfig.title,
		description: blogConfig.description,
	},

	ogImage: {
		enabled: false,
	},

	robots: {
		disableNuxtContentIntegration: true,
		disallow: blogConfig.article.robotsNotIndex,
	},

	site: {
		name: blogConfig.title,
		url: blogConfig.url,
		defaultLocale: blogConfig.language,
	},
})
