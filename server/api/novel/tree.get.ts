/**
 * /api/novel/tree — 扫描 content/novel 的目录结构
 *
 * 约定（目录即数据，页面完全不写死任何书名 / 卷名）：
 *
 * ```
 * content/novel/
 *   小说名/                  ← 一部小说（目录名 = 小说名）
 *     index.md               ← 可选：小说简介（frontmatter 的 description/date 用于卡片）
 *     cover.jpg              ← 可选：小说封面
 *     wiki/                  ← 固定存在，设定资料
 *       分类A/                ← wiki 下的大分类（二级页的 wiki 栏按这些文件夹列）
 *         条目.md
 *     直接放这里的.md        ← 归到「未分类」
 *     第一卷 xxx/            ← 大章节（目录名 = 章节名）
 *       第1章.md
 * ```
 *
 * 之所以读文件系统而不是查 @nuxt/content：空文件夹（还没写内容的分类）也要显示出来，
 * 而 collection 只索引 md 文件。
 */
import type { Dirent } from 'node:fs'
import { readdir, readFile, stat } from 'node:fs/promises'
import { join, relative } from 'node:path'
import process from 'node:process'

/** content 目录名（站内 path 以它为基准，不能再带 content 前缀） */
const CONTENT_DIR = 'content'

/** 小说目录名（在 content 之下） */
const NOVEL_DIR = 'novel'

/** 固定存在、不当作大章节的目录名 */
const WIKI_DIR = 'wiki'

/** 小说简介文件名 */
const INDEX_FILE = 'index.md'

/** 封面候选文件名（按优先级） */
const COVER_FILES = ['cover.avif', 'cover.webp', 'cover.jpg', 'cover.png', 'cover.jpeg']

/** 可当封面的图片扩展名（目录里任意图片兜底） */
const IMAGE_EXT_RE = /\.(?:avif|webp|jpe?g|png)$/i

/** 中文数字字面量 */
const CN_NUMERALS: Record<string, number> = {
	零: 0,
	〇: 0,
	一: 1,
	二: 2,
	两: 2,
	三: 3,
	四: 4,
	五: 5,
	六: 6,
	七: 7,
	八: 8,
	九: 9,
}

/** 超过这个字数算长篇（frontmatter 没写 length 时用） */
const LONG_NOVEL_WORDS = 30000

/** 纯阿拉伯数字 */
const DIGITS_RE = /^\d+$/

/** 「第X卷 / 第X章」里的序号部分 */
const ORDER_PREFIX_RE = /^第([零〇一二两三四五六七八九十百\d]+)/

/** frontmatter 块（--- 包起来的那段） */
const FRONTMATTER_RE = /^---\r?\n([\s\S]*?)\r?\n---/

/** frontmatter 里的行分隔 */
const LINE_SPLIT_RE = /\r?\n/

/** 首尾引号 */
const QUOTE_RE = /^["']|["']$/g

/** .md 后缀 */
const MD_EXT_RE = /\.md$/

/** Windows 路径分隔符 */
const BACKSLASH_RE = /\\/g

/** 缓存（构建期多次调用只扫一遍） */
let cache: NovelTree | null = null

/** 一篇文档 */
export interface NovelDoc {
	/** 标题（frontmatter.title，缺省用文件名） */
	title: string
	/** 摘要（frontmatter.description） */
	description: string
	/** 站内路径（不带 .md） */
	path: string
	/** 排序权重（frontmatter.order，缺省按文件名） */
	order: number
	/** 发布时间（frontmatter.date） */
	date: string
	/** 正文字数 */
	words: number
}

/** 一个分组（大章节 / wiki 分类） */
export interface NovelGroup {
	/** 目录名，即显示名 */
	name: string
	/** 目录名（用于路由与前端 key） */
	slug: string
	/** 组内文档 */
	items: NovelDoc[]
}

/** 一部小说 */
export interface Novel {
	/** 目录名（路由参数） */
	slug: string
	/** 小说名（index.md 的 title，缺省用目录名） */
	name: string
	/** 简介 */
	summary: string
	/** 简介里的日期 */
	date: string
	/** 封面地址（没有就用空串，前端渐变兜底） */
	cover: string
	/** wiki 分组（wiki 下的文件夹） */
	wiki: NovelGroup[]
	/** wiki 根下直接放的文档 */
	wikiLoose: NovelDoc[]
	/** 大章节（除 wiki 外的文件夹） */
	volumes: NovelGroup[]
	/** 最新章节（最后一卷的最后一章） */
	latest: { title: string, volume: string } | null
	/** 正文字数（所有章节去空白后的字符数） */
	wordCount: number
	/** 连载状态（index.md 的 status，默认「连载中」） */
	status: string
	/** 是否隐藏（index.md 的 hidden） */
	hidden: boolean
	/** 篇幅类型（index.md 的 length，缺省按字数判断） */
	length: '长篇' | '短篇'
	/** 是否置顶（index.md 的 pinned） */
	pinned: boolean
	/** 统计 */
	counts: { volumes: number, docs: number, wiki: number }
}

/** 整个树 */
export interface NovelTree {
	novels: Novel[]
	/** 扫描失败时的说明（空串表示正常） */
	error: string
}

/** markdown 标记（标题井号、强调星号、链接括号、代码反引号等） */
const MD_MARKUP_RE = /[#*>`~_[\]()!|]|^\s*[-+]\s/gm

/** 所有空白 */
const ALL_SPACE_RE = /\s/g

/**
 * 统计正文可见字符数
 *
 * @param raw md 原文
 * @returns 字符数（中文按字，英文按字母）
 */
function countWords(raw: string): number {
	const body = raw.replace(FRONTMATTER_RE, '')
	return body.replace(MD_MARKUP_RE, '').replace(ALL_SPACE_RE, '').length
}

/**
 * 中文数字转阿拉伯数字（支持 一~九十九、百、零）
 *
 * @param text 数字文本，允许本身就是阿拉伯数字
 * @returns 数字（解析失败返回 NaN）
 */
function cnToNumber(text: string): number {
	if (!text)
		return Number.NaN
	if (DIGITS_RE.test(text))
		return Number(text)
	let total = 0
	let current = 0
	for (const char of text) {
		if (char === '十') {
			total += (current || 1) * 10
			current = 0
		}
		else if (char === '百') {
			total += (current || 1) * 100
			current = 0
		}
		else if (char in CN_NUMERALS) {
			current = CN_NUMERALS[char]
		}
		else {
			return Number.NaN
		}
	}
	return total + current
}

/**
 * 目录排序：先按「第X卷」里的序号，没有序号的排后面
 *
 * 只靠 localeCompare 会把「第一卷」排到「第三卷」后面（按拼音 di/san/yi）。
 *
 * @param a 目录名
 * @param b 目录名
 * @returns 比较结果
 */
function compareDirName(a: string, b: string): number {
	const orderA = ORDER_PREFIX_RE.exec(a)
	const orderB = ORDER_PREFIX_RE.exec(b)
	const numberA = orderA ? cnToNumber(orderA[1]) : Number.NaN
	const numberB = orderB ? cnToNumber(orderB[1]) : Number.NaN
	const validA = Number.isFinite(numberA)
	const validB = Number.isFinite(numberB)
	if (validA && validB && numberA !== numberB)
		return numberA - numberB
	if (validA !== validB)
		return validA ? -1 : 1
	return a.localeCompare(b, 'zh-Hans-CN')
}

/**
 * 解析 frontmatter 里的字段
 *
 * 只取 title / description / date / order，避免为了几个字段引入额外解析器。
 *
 * @param raw md 原文
 * @returns 解析结果
 */
function parseFrontmatter(raw: string): { title: string, description: string, date: string, order: number, status: string, hidden: boolean, length: string, pinned: boolean } {
	const matched = raw.match(FRONTMATTER_RE)
	const result = { title: '', description: '', date: '', order: Number.NaN, status: '', hidden: false, length: '', pinned: false }
	if (!matched)
		return result
	for (const line of matched[1].split(LINE_SPLIT_RE)) {
		const colon = line.indexOf(':')
		if (colon <= 0)
			continue
		const key = line.slice(0, colon).trim()
		// 去掉包裹引号
		const value = line.slice(colon + 1).trim().replace(QUOTE_RE, '')
		if (key === 'title')
			result.title = value
		else if (key === 'description')
			result.description = value
		else if (key === 'date')
			result.date = value
		else if (key === 'order')
			result.order = Number(value)
		else if (key === 'status')
			result.status = value
		else if (key === 'hidden')
			result.hidden = value === 'true'
		else if (key === 'length')
			result.length = value
		else if (key === 'pinned')
			result.pinned = value === 'true'
	}
	return result
}

/**
 * 读一个目录下的 md 文档
 *
 * @param dir 绝对路径
 * @param root content 根（用来算站内 path）
 * @returns 文档列表（已按 order / 标题排序）
 */
async function readDocs(dir: string, root: string): Promise<NovelDoc[]> {
	let entries: Dirent[]
	try {
		entries = await readdir(dir, { withFileTypes: true })
	}
	catch {
		return []
	}

	const docs: NovelDoc[] = []
	for (const entry of entries) {
		if (!entry.isFile() || !MD_EXT_RE.test(entry.name))
			continue
		// index.md 是小说简介，不算正文
		if (entry.name === INDEX_FILE)
			continue
		const fullPath = join(dir, entry.name)
		let raw = ''
		try {
			raw = await readFile(fullPath, 'utf8')
		}
		catch {
			continue
		}
		const meta = parseFrontmatter(raw)
		const path = `/${relative(root, fullPath).replace(BACKSLASH_RE, '/').replace(MD_EXT_RE, '')}`
		docs.push({
			title: meta.title || entry.name.replace(MD_EXT_RE, ''),
			description: meta.description,
			path,
			order: Number.isFinite(meta.order) ? meta.order : Number.MAX_SAFE_INTEGER,
			date: meta.date,
			words: countWords(raw),
		})
	}

	return docs.sort((a, b) => (a.order - b.order) || a.title.localeCompare(b.title, 'zh-Hans-CN'))
}

/**
 * 子目录列表（按名称排序）
 *
 * @param dir 绝对路径
 * @returns 子目录名
 */
async function readSubDirs(dir: string, chapterOrder = false): Promise<string[]> {
	try {
		const entries = await readdir(dir, { withFileTypes: true })
		const names = entries
			.filter(entry => entry.isDirectory() && !entry.name.startsWith('.'))
			.map(entry => entry.name)
		return names.sort(chapterOrder ? compareDirName : (a, b) => a.localeCompare(b, 'zh-Hans-CN'))
	}
	catch {
		return []
	}
}

/**
 * 找小说封面
 *
 * 优先 cover.*，否则用目录下第一张图片。
 *
 * @param novelDir 小说目录绝对路径
 * @param slug 小说 slug（拼 public 路径用）
 * @returns 封面地址（找不到返回空串）
 */
async function findCover(publicRoot: string, slug: string): Promise<string> {
	// content 目录里的图片不会被静态托管，封面统一放 public/novel/{slug}/
	const coverDir = join(publicRoot, NOVEL_DIR, slug)
	for (const name of COVER_FILES) {
		try {
			const info = await stat(join(coverDir, name))
			if (info.isFile())
				return `/${NOVEL_DIR}/${encodeURIComponent(slug)}/${name}`
		}
		catch {
			// 文件不存在，继续试下一个
		}
	}
	try {
		const entries = await readdir(coverDir, { withFileTypes: true })
		const image = entries.find(entry => entry.isFile() && IMAGE_EXT_RE.test(entry.name))
		if (image)
			return `/${NOVEL_DIR}/${encodeURIComponent(slug)}/${image.name}`
	}
	catch {
		// 忽略
	}
	return ''
}

/**
 * 扫描一部小说
 *
 * @param root content 根绝对路径
 * @param slug 小说目录名
 * @returns 小说信息
 */
async function readNovel(contentRoot: string, publicRoot: string, slug: string): Promise<Novel> {
	const novelDir = join(contentRoot, NOVEL_DIR, slug)

	// 简介
	let name = slug
	let summary = ''
	let date = ''
	let status = '连载中'
	let hidden = false
	let lengthRaw = ''
	let pinned = false
	try {
		const raw = await readFile(join(novelDir, INDEX_FILE), 'utf8')
		const meta = parseFrontmatter(raw)
		name = meta.title || slug
		summary = meta.description
		date = meta.date
		status = meta.status || status
		hidden = meta.hidden
		lengthRaw = meta.length
		pinned = meta.pinned
	}
	catch {
		// 没有 index.md 就用目录名
	}

	// wiki 分组
	const wikiDir = join(novelDir, WIKI_DIR)
	const wiki: NovelGroup[] = []
	for (const groupName of await readSubDirs(wikiDir, true)) {
		const items = await readDocs(join(wikiDir, groupName), contentRoot)
		// 空分组也保留：还没写内容的分类同样要能看见
		wiki.push({ name: groupName, slug: groupName, items })
	}
	const wikiLoose = await readDocs(wikiDir, contentRoot)

	// 大章节
	const volumes: NovelGroup[] = []
	for (const volumeName of await readSubDirs(novelDir, true)) {
		if (volumeName === WIKI_DIR)
			continue
		const items = await readDocs(join(novelDir, volumeName), contentRoot)
		volumes.push({ name: volumeName, slug: volumeName, items })
	}

	const counts = {
		volumes: volumes.length,
		docs: volumes.reduce((sum, volume) => sum + volume.items.length, 0),
		wiki: wiki.reduce((sum, group) => sum + group.items.length, 0) + wikiLoose.length,
	}

	// 最新一章 = 最后一个有序章的卷的最后一篇
	const lastVolume = volumes.toReversed().find(volume => volume.items.length > 0)
	const lastDoc = lastVolume?.items.at(-1)

	// 篇幅：优先看 index.md 的 length，没写就按字数判断
	const totalWords = volumes.reduce((sum, volume) => sum + volume.items.reduce((inner, doc) => inner + doc.words, 0), 0)
	const length = lengthRaw === '长篇' || lengthRaw === '短篇'
		? lengthRaw
		: (totalWords >= LONG_NOVEL_WORDS ? '长篇' : '短篇')

	return {
		slug,
		name,
		summary,
		date,
		cover: await findCover(publicRoot, slug),
		latest: lastVolume && lastDoc ? { title: lastDoc.title, volume: lastVolume.name } : null,
		wordCount: totalWords,
		status,
		hidden,
		length,
		pinned,
		wiki,
		wikiLoose,
		volumes,
		counts,
	}
}

/**
 * 扫描全部小说
 *
 * @returns 小说树
 */
async function scanTree(): Promise<NovelTree> {
	const projectRoot = process.cwd()
	const contentRoot = join(projectRoot, CONTENT_DIR)
	const publicRoot = join(projectRoot, 'public')
	const novelRoot = join(contentRoot, NOVEL_DIR)
	try {
		const slugs = await readSubDirs(novelRoot)
		const novels: Novel[] = []
		for (const slug of slugs)
			novels.push(await readNovel(contentRoot, publicRoot, slug))
		// 置顶优先，再按简介里的日期倒序
		novels.sort((a, b) => {
			if (a.pinned !== b.pinned)
				return a.pinned ? -1 : 1
			return (b.date || '').localeCompare(a.date || '')
		})
		return { novels, error: '' }
	}
	catch (error) {
		return { novels: [], error: `小说目录读取失败：${String(error).slice(0, 100)}` }
	}
}

export default defineEventHandler(async () => {
	// 生产构建期扫一次就够；dev 下不缓存，改 md 立刻生效
	if (cache && !import.meta.dev)
		return cache
	cache = await scanTree()
	return cache
})
