import { existsSync, readdirSync, statSync } from 'node:fs'
import { resolve } from 'node:path'
import { arch, env, version as nodeVersion, platform } from 'node:process'
import { pathToFileURL } from 'node:url'
import { name as ciName, CLOUDFLARE_PAGES, GITHUB_ACTIONS, NETLIFY } from 'ci-info'
import { mapValues } from 'es-toolkit/object'
import { pascalCase } from 'es-toolkit/string'
import { Features } from 'lightningcss'
import { Temporal } from 'temporal-polyfill'
import solarIcons from './app/assets/icons/solar.json'
import blogConfig from './blog.config'
import packageJson from './package.json'
import redirectList from './redirects.json'

function pluginPath(path: string) {
	return pathToFileURL(resolve(`./remark-plugins/${path}.ts`)).href
}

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
				// 霞鹜文楷本地化且仅桌面加载；移动端用系统字体，避免 68KB CSS + 1.3MB 字体子集阻塞首屏
				{ rel: 'stylesheet', href: '/fonts/lxgw-wenkai-gb-screen/result.min.css', media: '(min-width: 768px)' },
			],
			templateParams: {
				separator: '|',
			},
			titleTemplate: `%s %separator ${blogConfig.title}`,
			script: blogConfig.scripts,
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
		'@/assets/css/animation.css',
		'@/assets/css/article.css',
		'@/assets/css/color.css',
		'@/assets/css/font.css',
		'@/assets/css/main.css',
		'@/assets/css/reusable.css',
	],

	// @keep-sorted
	experimental: {
		// 首屏不按视口批量预取文章 payload/路由 chunk，改为悬停或聚焦时再预取

		// 静态博客不需要构建清单；关闭可移除首屏 JS -> builds/meta.json 的关键链路
		appManifest: false,
		defaults: {
			nuxtLink: {
				prefetchOn: {
					visibility: false,
					interaction: true,
				},
			},
		},
		extractAsyncDataHandlers: true,
		typescriptPlugin: true,
	},

	nitro: {
		prerender: {
			// 修复部分平台会在文章路径后添加 `/`，导致闪现 404 错误
			// https://github.com/nuxt/content/issues/2378
			autoSubfolderIndex: CLOUDFLARE_PAGES || GITHUB_ACTIONS || NETLIFY ? false : undefined,
		},
	},

	// @keep-sorted
	routeRules: {
		...mapValues(redirectList, to => ({ redirect: { to, statusCode: 308 as const } })),
		'/api/recent-comments': { prerender: true, headers: { 'Content-Type': 'application/json' } },
		'/api/stats': { prerender: true, headers: { 'Content-Type': 'application/json' } },
		'/atom.xml': { prerender: true, headers: { 'Content-Type': 'application/xml' } },
		'/favicon.ico': { redirect: { to: blogConfig.favicon } },
		'/subscriptions.opml': { prerender: true, headers: { 'Content-Type': 'application/xml' } },
	},

	runtimeConfig: {
		// @keep-sorted
		public: {
			arch,
			buildTime: Temporal.Now.zonedDateTimeISO().toString(),
			// EdgeOne 检测暂时不可用
			ci: env.TENCENTCLOUD_RUNENV === 'SCF' ? 'EdgeOne' : ciName || '',
			nodeVersion,
			platform,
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
			transformer: 'lightningcss',
			lightningcss: {
				include: Features.Nesting,
			},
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
			include: ['@shikijs/colorized-brackets', '@shikijs/transformers', '@unhead/schema-org/vue', '@vue/devtools-core', '@vue/devtools-kit', 'embla-carousel-autoplay', 'embla-carousel-vue', 'embla-carousel-wheel-gestures', 'es-toolkit/array', 'es-toolkit/function', 'es-toolkit/math', 'es-toolkit/object', 'es-toolkit/promise', 'es-toolkit/string', 'minisearch', 'parse-domain', 'plain-shiki', 'shiki/themes/catppuccin-latte.mjs', 'shiki/themes/one-dark-pro.mjs', 'temporal-polyfill', 'vue-tippy'],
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
		'@nuxt/content',
		'@nuxt/hints',
		'@nuxt/icon',
		'@nuxt/image',
		'@nuxtjs/color-mode',
		'@nuxtjs/seo',
		'@pinia/nuxt',
		'@vercel/speed-insights',
		'@vueuse/nuxt',
		'nuxt-llms',
		'unplugin-yaml/nuxt',
	],

	colorMode: {
		preference: 'system',
		fallback: 'light',
		classSuffix: '',
	},

	content: {
		build: {
			markdown: {
				highlight: false,
				remarkPlugins: {
					// demo 在解析阶段展开，预览与正文共用后续转换插件。
					[pluginPath('remark-demo')]: {},
					[pluginPath('remark-code-component')]: {
						options: {
							'mermaid': { component: 'mermaid', prop: 'code' },
							'music-abc': { component: 'music-score', prop: 'abc' },
						},
					},
					'remark-math': {},
					// 替代 remark-reading-time：额外把 branch-tree / mind-map 组件内绘制的文字计入字数。
					[pluginPath('remark-blob-reading-time')]: {},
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

	dxup: {
		features: {
			namedLayoutSlots: true,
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
		// 小说详情页由目录名决定，显式加入预渲染列表，避免爬虫遗漏。
		'prerender:routes': (ctx) => {
			ctx.routes.add('/charts')
			const novelDir = resolve('./content/novel')
			if (existsSync(novelDir)) {
				ctx.routes.add('/novel')
				for (const name of readdirSync(novelDir)) {
					if (name.startsWith('.') || name.startsWith('_'))
						continue
					if (statSync(resolve(novelDir, name)).isDirectory())
						ctx.routes.add(`/novel/${name}`)
				}
			}
			// 文档页由 content/wiki/*.md 决定，显式加入预渲染列表，避免静态构建时遗漏。
			const wikiDir = resolve('./content/wiki')
			if (existsSync(wikiDir)) {
				ctx.routes.add('/wiki')
				for (const name of readdirSync(wikiDir)) {
					if (!name.endsWith('.md') || name.startsWith('_'))
						continue
					// Nuxt Content 会将生成 path 转为小写，预渲染路由需保持一致
					ctx.routes.add(`/wiki/${name.slice(0, -3).toLowerCase()}`)
				}
			}
			// 首页分页由按钮切换（无 href），Nitro 爬虫无法发现 /?page=N；
			// 显式预渲染所有分页，触发 NuxtImg 的 x-nitro-prerender，
			// 确保每篇文章封面的 _ipx/w_320、w_480、w_640 变体在构建期全部生成。
			const postsDir = resolve('./content/posts')
			if (existsSync(postsDir)) {
				const perPage = 10 // 与 app/app.config.ts 的 pagination.perPage 保持一致
				const postCount = readdirSync(postsDir, { recursive: true })
					.filter(name => name.endsWith('.md') && !name.startsWith('_'))
					.length
				for (let page = 2; page <= Math.ceil(postCount / perPage); page++)
					ctx.routes.add(`/?page=${page}`)
			}
		},
		'content:file:afterParse': (ctx) => {
			const { permalink, path } = ctx.content as Record<string, string | undefined>
			// 优先使用自定义链接（permalink/abbrlink），其次隐藏基于文件路由的 URL 中的 /posts 前缀
			if (permalink)
				ctx.content.path = permalink
			else if (blogConfig.article.hidePostPrefix && path?.startsWith('/posts/'))
				ctx.content.path = path.slice('/posts'.length)
		},
	},

	icon: {
		customCollections: [
			{ prefix: 'zi', dir: './app/assets/icons' },
			solarIcons,
		],
		clientBundle: {
			includeCustomCollections: true,
			scan: {
				globInclude: ['app/**/*.{vue,jsx,tsx,ts}', 'shared/**/*.ts', 'content/**/*.{md,mdc,mdx,yml,yaml}', 'blog.config.ts'],
			},
		},
	},

	image: {
		// 站内图片在构建期生成 _ipx 变体，运行时直接复用，不再请求外部缩放服务
		densities: [1, 1.5, 2],
		provider: env.NODE_ENV === 'production' ? 'ipxStatic' : 'ipx',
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
