import type { Nav, NavItem } from '~/types/nav'
import { Temporal } from 'temporal-polyfill'
import PageConfig from '~~/app/page.config'
import blogConfig from '~~/blog.config'

// 图标查询：https://yesicon.app/tabler
// 图标插件：https://marketplace.visualstudio.com/items?itemName=antfu.iconify

// @keep-sorted
export default defineAppConfig({
	// 将 blog.config 中的配置项复制到 appConfig，方便调用
	...blogConfig,
	// 将 page.config 中的配置项复制到 appConfig，方便调用
	...PageConfig,
	component: {
		alert: {
			/** 默认使用卡片风格还是扁平风格 */
			defaultStyle: 'card' as 'card' | 'flat',
		},

		codeblock: {
			/** 代码块触发折叠的行数 */
			triggerRows: 32,
			/** 代码块折叠后的行数 */
			collapsedRows: 16,
			/** 启用代码块缩进导航会关闭空格渲染 */
			enableIndentGuide: true,
			/** 代码块缩进导航(Indent Guige)竖线匹配空格数 */
			indent: 4,
			/** tab渲染宽度 */
			tabSize: 3,
		},

		/** 文章开头摘要 */
		excerpt: {
			animation: true,
			caret: '_',
		},

		/** 精选文章 Slide */
		slide: {
			/** 适合封面图无字时启用 */
			showTitle: true,
		},

		stats: {
			/** 归档页面每年标题对应的年龄 */
			birthYear: 2003,
			/** blog-stats widget 的预置文本 */
			wordCount: '约10万',
		},
	},

	// @keep-sorted
	footer: {
		/** 页脚版权信息，支持 <br> 换行等 HTML 标签 */
		copyright: `© ${Temporal.Now.plainDateISO().year.toString()} ${blogConfig.author.name}`,
		/** 侧边栏底部图标导航 */
		iconNav: [
			{ icon: 'ph:house-bold', text: '个人主页', url: '/' },
			// { icon: 'ri:qq-line', text: '交流群: 169994096', url: 'https://jq.qq.com/?_wv=1027&k=lQfNSeEd' },
			// { icon: 'ph:github-logo-bold', text: 'GitHub: L33Z22L11', url: 'https://github.com/L33Z22L11' },
			{ icon: 'ph:rss-simple-bold', text: 'Atom订阅', url: '/atom.xml' },
			{ icon: 'ph:subway-bold', text: '开往', url: 'https://www.travellings.cn/' },
		] satisfies NavItem[],
		/** 页脚站点地图 */
		nav: [
			{
				title: '探索',
				items: [
					{ icon: 'ph:rss-simple-bold', text: 'Atom订阅', url: '/atom.xml' },
					{ icon: 'ph:subway-bold', text: '开往', url: 'https://www.travellings.cn/' },
				],
			},
			{
				title: '社交',
				items: [
					{ icon: 'ph:github-logo-bold', text: 'wxuyu', url: 'https://github.com/wxuyu' },
					// { icon: 'ri:qq-line', text: '群: 169994096', url: 'https://jq.qq.com/?_wv=1027&k=lQfNSeEd' },
					{ icon: 'ph:envelope-simple-bold', text: blogConfig.author.email, url: `mailto:${blogConfig.author.email}` },
				],
			},
			{
				title: '信息',
				items: [
					// { icon: 'simple-icons:nuxtdotjs', text: `主题: Clarity ${version}`, url: 'https://github.com/L33Z22L11/blog-v3' },
					// { icon: 'ph:swatches-bold', text: '主题和组件文档', url: '/theme' },
					{ icon: 'ph:certificate-bold', text: '萌备20251949号', url: 'https://icp.gov.moe/?keyword=20251949' },
				],
			},
		] satisfies Nav,
	},

	/** 左侧栏顶部 Logo */
	header: {
		logo: '/image/SiteCover/avatar.avif',
		/** 展示标题文本，否则展示纯 Logo */
		showTitle: true,
		subtitle: blogConfig.subtitle,
		emojiTail: ['📄', '🦌', '🙌', '🐟', '🏖️'],
	},

	/** 运行时图片缩放，详见 docs/10-images.md */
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

	/** 友链页面 */
	link: {
		/** 无订阅源展示静音图标 */
		remindNoFeed: true,
		/** 友链分组内随机排序 */
		randomInGroup: true,
	},

	/** 左侧栏导航 */
	nav: [
		{
			title: '',
			items: [
				{ icon: 'ph:files-bold', text: '丹青妙笔', url: '/' },
				{
					icon: 'ph:feather-bold',
					text: '笔墨之连',
					url: '#',
					children: [
						{ icon: 'ph:archive-bold', text: '经卷藏珍', url: '/archive' },
						{ icon: 'ph:signature', text: '云篆星徽', url: '/tags' },
						{ icon: 'ph:book-open-text-bold', text: '小说', url: '/novel' },
					],
				},
				{
					icon: 'ph:link-bold',
					text: '好友之结',
					url: '#',
					children: [
						{ icon: 'ph:link-bold', text: '竹林旧友', url: '/link' },
						{ icon: 'ph:fish-bold', text: '塘文集锦', url: '/circle' },
					],
				},
				{
					icon: 'ph:function-bold',
					text: '功能集合',
					url: '#',
					children: [
						{ icon: 'i-mingcute:bilibili-line', text: '追更历史', url: '/banguim' },
						{ icon: 'ph:star-of-david-bold', text: '优良精装', url: '/equipment' },
						{ icon: 'ph:steam-logo-bold', text: '游戏时刻', url: '/steam' },
						{ icon: 'ph:chat-teardrop-text-bold', text: '闲言碎语', url: '/ispeak' },
						{ icon: 'ph:fire-bold', text: '热搜', url: '/hot' },
						// { icon: 'ph:cube-bold', text:'模型预览', url:'/spine'},
						// { icon: 'ph:books-bold', text:'文档', url:'/wiki'}
					],
				},
				// { icon: 'ph:chats-bold', text:'纸笺寄语', url:'/comments' },
				// { icon: 'ph:aperture-bold', text:'探索发现', url:'/discovery'},
				{ icon: 'ph:apple-podcasts-logo-bold', text: '关于自己', url: '/about' },
			],
		},
	] satisfies Nav,

	pagination: {
		perPage: 10,
		/** 默认排序方式，需要是 this.article.order 中的键名 */
		sortOrder: 'date' as keyof typeof blogConfig.article.order,
		/** 允许（普通/预览/归档）文章列表正序，开启后排序方式左侧图标可切换顺序 */
		allowAscending: false,
	},

	themes: {
		light: {
			icon: 'tabler:sun',
			tip: '浅色模式',
		},
		system: {
			icon: 'tabler:device-desktop',
			tip: '跟随系统',
		},
		dark: {
			icon: 'tabler:moon',
			tip: '深色模式',
		},
	},
})
