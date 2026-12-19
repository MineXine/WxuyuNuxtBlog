import type { ContentCollectionItem } from '@nuxt/content'

export type NovelStatus = 'ongoing' | 'completed' | 'paused'

/** 小说集合的文档形状：正文仍由 ContentRenderer 消费。 */
export type NovelDoc = ContentCollectionItem & {
	title?: string
	description?: string
	image?: string
	author?: string
	status?: NovelStatus
	tags?: string[]
	order?: number
	date?: string
	updated?: string
	draft?: boolean
	/** Wiki 条目分类：角色进入角色栏，其余进入世界观栏 */
	kind?: 'character' | 'worldview'
	/** Wiki 卡牌所属世界 / 章节标签 */
	world?: string
	/** Wiki 角色卡外框；缺省使用蓝色科技框 */
	frame?: string
}

export interface NovelEntry {
	/** 相对小说根目录的 stem，如 chapter-01/001 */
	slug: string
	path: string
	title: string
	description?: string
	order: number
	/** 文档日期缺失时，从所属章节 / 小说根继承 */
	date?: string
	/** 角色卡图片 */
	image?: string
	/** 角色 / 世界观分类，缺省按世界观处理 */
	kind?: 'character' | 'worldview'
	/** 卡牌所属世界 / 章节标签 */
	world?: string
	/** 角色卡外框 */
	frame?: string
}

export interface NovelFilterTab {
	value: string
	label: string
}

export interface NovelSection {
	/** 英文文件夹名 */
	slug: string
	/** 优先取该文件夹 index.md 的中文标题 */
	title: string
	description?: string
	order: number
	indexSlug?: string
	/** 章节 index.md 的日期，缺失时回退到小说根日期 */
	date?: string
	entries: NovelEntry[]
}

export interface NovelSummary {
	slug: string
	title: string
	description?: string
	image?: string
	author?: string
	status: NovelStatus
	tags: string[]
	order: number
	updated?: string
	chapterCount: number
	wikiCount: number
	entryCount: number
}

export interface NovelDetail extends NovelSummary {
	chapters: NovelSection[]
	wiki: NovelSection[]
	/** 以相对 stem 为键，供阅读区按需渲染 */
	docMap: Record<string, NovelDoc>
}
