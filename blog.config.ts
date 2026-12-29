import type { FeedEntry } from './app/types/feed'

/** 只在构建期读取，避免把私有服务地址写进仓库。 */
function buildEnv(name: string) {
	// eslint-disable-next-line node/prefer-global/process
	return process.env[name] || ''
}

const basicConfig = {
	title: 'MineXine',
	subtitle: '纸鹿至麓不知路，支炉制露不止漉',
	// 长 description 利好于 SEO
	description: '纸鹿本鹿的个人博客，分享技术与生活。“折腾不止，摸鱼生活——摸门🙏🏻”。纸鹿是一名开源爱好者，结识了许多志同道合的朋友。这个博客记录了他在生活和技术学习中的点滴经历，充满启发与思考。网站界面简洁美观，内容丰富实用，人气互动活跃，涵盖了编程、生活、学习等多个领域，为读者提供了卓越的阅读体验。',
	author: {
		name: '纸鹿本鹿',
		avatar: '/image/SiteCover/avatar.avif',
		email: '3227988255@minexine.com',
		homepage: 'https://www.minexine.com/',
	},
	copyright: {
		abbr: 'CC BY-NC-SA 4.0',
		name: '署名-非商业性使用-相同方式共享 4.0 国际',
		url: 'https://creativecommons.org/licenses/by-nc-sa/4.0/deed.zh-hans',
	},
	favicon: 'https://www.zhilu.site/api/icon.png',
	language: 'zh-CN',
	timeEstablished: '2019-07-19',
	timeZone: 'Asia/Shanghai',
	url: 'https://blog.minexine.com/',
	defaultCategory: '未分类',
}

// 存储 nuxt.config 和 app.config 共用的配置
// 此处为启动时需要的配置，启动后可变配置位于 app/app.config.ts
// @keep-sorted
const blogConfig = {
	...basicConfig,

	/**
	 * 自己部署的 Artalk（清羽评论）服务。
	 * server 建议在构建时通过 NUXT_PUBLIC_ARTALK_SERVER 注入，避免把私有地址写进仓库。
	 * 客户端 JS/CSS 由 npm 包 artalk 提供，只需后端 API 地址。
	 */
	artalk: {
		server: 'https://artalk.comment.minexine.com',
		site: buildEnv('NUXT_PUBLIC_ARTALK_SITE') || basicConfig.title,
	},

	article: {
		categories: {
			[basicConfig.defaultCategory]: { icon: 'ph:folder-dotted-bold' },
			站点魔改: { icon: 'ph:wrench-bold', color: '#77f' },
			日志记录: { icon: 'ph:notebook-bold', color: '#7af' },
			技术探索: { icon: 'ph:cpu-bold', color: '#fa3' },
			日常随笔: { icon: 'ph:pen-bold', color: '#af7' },
			自设记录: { icon: 'ph:book-open-text-bold', color: '#a78' },
			// 文档 wiki 分类
			// 模型图鉴: { icon: 'ph:cube-bold', color: '#E9C584' },
			// 文档规范: { icon: 'ph:notebook-bold', color: '#79AEE8' },
			// 模型图鉴分类（对应《少年三国志2》图鉴可选项）
			// 武将: { icon: 'ph:user-bold', color: '#E9C584' },
			// 神兵: { icon: 'ph:sword-bold', color: '#C79A57' },
			// 神兽: { icon: 'ph:paw-print-bold', color: '#8FBF6A' },
			// 红颜: { icon: 'ph:heart-straight-bold', color: '#E39BC0' },
			// 军师: { icon: 'ph:chess-knight-bold', color: '#79AEE8' },
			// 战法: { icon: 'ph:scroll-bold', color: '#B48BE0' },
			// 合击: { icon: 'ph:lightning-bold', color: '#E0A05A' },
			// 副将: { icon: 'ph:shield-bold', color: '#9BB2C4' },
			// 坐骑: { icon: 'ph:horse-bold', color: '#DE7C6E' },
		},
		/** 文章版式，首个为默认版式 */
		types: {
			tech: {},
			story: {},
			/** 模型：正文用于展示 Spine 骨架模型 */
			model: {},
			/** 文档：wiki 界面里的条目（/wiki） */
			wiki: {},
		},
		/** 分类排序方式，键为排序字段，值为显示名称 */
		order: {
			date: '创建日期',
			updated: '更新日期',
			// title: '标题',
		},
		/** 使用 pnpm new 新建文章时自动生成自定义链接（permalink/abbrlink） */
		useRandomPremalink: false,
		/** 隐藏基于文件路由（不是自定义链接）的 URL /post 路径前缀 */
		hidePostPrefix: true,
		/** 禁止搜索引擎收录的路径 */
		robotsNotIndex: ['/preview', '/previews/*'],
	},

	/** 博客 Atom 订阅源 */
	feed: {
		/** 订阅源最大文章数量 */
		limit: 50,
		/** 订阅源是否启用XSLT样式 */
		enableStyle: true,
	},

	/** 向 <head> 中添加脚本 */
	scripts: [
		// 自己部署的 Umami 统计服务
		// { 'src': 'https://zhi.zhilu.site/zhi.js', 'data-website-id': 'a1997c81-a42b-46f6-8d1d-8fbd67a8ef41', 'defer': true },
		// 自己网站的 Cloudflare Insights 统计服务
		// { 'src': 'https://static.cloudflareinsights.com/beacon.min.js', 'data-cf-beacon': '{"token": "97a4fe32ed8240ac8284e9bffaf03962"}', 'defer': true },
	],

	/** 文章统计配置 */
	stats: {
		/**
		 * 统计范围，匹配 content 下不含扩展名的路径（stem）；空数组统计全部内容
		 * 使用 SQL LIKE 语法：% 匹配任意长度字符，_ 匹配单个字符
		 * 多个范围取并集，如 ['posts/%', 'book/%']
		 */
		includePaths: [] as string[],
	},

}

/** 用于生成 OPML 和友链页面配置 */
export const myFeed: FeedEntry = {
	author: blogConfig.author.name,
	sitenick: '自留地',
	title: blogConfig.title,
	desc: blogConfig.subtitle || blogConfig.description,
	link: blogConfig.url,
	feed: new URL('/atom.xml', blogConfig.url).toString(),
	icon: blogConfig.favicon,
	avatar: blogConfig.author.avatar,
	archs: ['Nuxt', 'Vercel'],
	date: blogConfig.timeEstablished,
	comment: '这是我自己',
}

export default blogConfig
