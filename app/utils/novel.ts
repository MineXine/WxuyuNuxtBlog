import type { NovelDetail, NovelDoc, NovelEntry, NovelSection, NovelStatus, NovelSummary } from '~/types/novel'

const NOVEL_ROOT = 'novel'
/** 每本小说固定存在的 wiki 目录 */
export const NOVEL_WIKI_SLUG = 'wiki'

function toSegments(stem: string) {
	return stem.split('/').filter(Boolean)
}

function toOrder(doc: NovelDoc) {
	return typeof doc.order === 'number' ? doc.order : 0
}

function toStatus(value?: string): NovelStatus {
	return value === 'completed' || value === 'paused' ? value : 'ongoing'
}

/** 英文 slug 的兜底展示名；中文名应写在同级 index.md 的 title 中。 */
export function humanizeSlug(slug: string) {
	return slug
		.replace(/[-_]+/g, ' ')
		.replace(/\b[a-z]/g, char => char.toUpperCase())
}

export function getNovelStatusLabel(status: NovelStatus) {
	return { ongoing: '连载中', completed: '已完结', paused: '暂停更新' }[status]
}

/** 日期回退顺序：文档 updated → 文档 date → 上级日期。章节正文不必重复写日期。 */
export function resolveNovelDate(doc: NovelDoc | undefined, fallback?: string) {
	return doc?.updated || doc?.date || fallback
}

export async function queryNovelCatalog(): Promise<NovelDoc[]> {
	return await queryCollection('novel')
		.where('stem', 'LIKE', `${NOVEL_ROOT}/%`)
		.select('path', 'stem', 'title', 'description', 'image', 'author', 'status', 'tags', 'order', 'date', 'updated')
		.all() as NovelDoc[]
}

export async function queryNovelDocs(slug: string): Promise<NovelDoc[]> {
	return await queryCollection('novel')
		.where('stem', 'LIKE', `${NOVEL_ROOT}/${slug}/%`)
		.all() as NovelDoc[]
}

/** 由目录结构推导小说列表：只认识文件夹，不读文件系统。 */
export function buildNovelCatalog(docs: NovelDoc[]): NovelSummary[] {
	const groups = new Map<string, NovelDoc[]>()

	for (const doc of docs) {
		const segments = toSegments(doc.stem)
		if (segments[0] !== NOVEL_ROOT || !segments[1])
			continue
		const list = groups.get(segments[1]) ?? []
		list.push(doc)
		groups.set(segments[1], list)
	}

	const novels: NovelSummary[] = []

	for (const [slug, list] of groups) {
		const root = list.find(doc => doc.stem === `${NOVEL_ROOT}/${slug}/index`)
		if (!root)
			continue

		const chapters = new Set<string>()
		const wiki = new Set<string>()
		let entryCount = 0
		let updated = resolveNovelDate(root)

		for (const doc of list) {
			const rest = toSegments(doc.stem).slice(2)
			if (!rest.length)
				continue
			const inWiki = rest[0] === NOVEL_WIKI_SLUG
			if (rest.at(-1) !== 'index' && !inWiki)
				entryCount++
			const docDate = resolveNovelDate(doc)
			if (docDate && (!updated || docDate > updated))
				updated = docDate

			if (inWiki) {
				if (rest[1])
					wiki.add(rest[1])
			}
			else if (rest[0] !== 'index') {
				chapters.add(rest[0]!)
			}
		}

		novels.push({
			slug,
			title: root.title?.trim() || humanizeSlug(slug),
			description: root.description,
			image: root.image,
			author: root.author,
			status: toStatus(root.status),
			tags: root.tags ?? [],
			order: toOrder(root),
			updated,
			chapterCount: chapters.size,
			wikiCount: wiki.size,
			entryCount,
		})
	}

	return novels.sort((a, b) => a.order - b.order || a.title.localeCompare(b.title, 'zh-CN'))
}

function sortEntries(entries: NovelEntry[]) {
	return entries.sort((a, b) => a.order - b.order || a.title.localeCompare(b.title, 'zh-CN'))
}

function sortSections(sections: NovelSection[]) {
	return sections.sort((a, b) => a.order - b.order || a.title.localeCompare(b.title, 'zh-CN'))
}

/** 把一本小说下的全部文档整理成「wiki + 大章节」两棵树。 */
export function buildNovelDetail(slug: string, docs: NovelDoc[]): NovelDetail | null {
	const prefix = `${NOVEL_ROOT}/${slug}`
	const root = docs.find(doc => doc.stem === `${prefix}/index`)
	if (!root)
		return null

	const chapterMap = new Map<string, NovelSection>()
	const wikiMap = new Map<string, NovelSection>()
	const docMap: Record<string, NovelDoc> = {}
	let entryCount = 0
	const rootDate = resolveNovelDate(root)
	let updated = rootDate

	function ensureSection(map: Map<string, NovelSection>, sectionSlug: string) {
		let section = map.get(sectionSlug)
		if (!section) {
			section = {
				slug: sectionSlug,
				title: humanizeSlug(sectionSlug),
				order: 0,
				entries: [],
			}
			map.set(sectionSlug, section)
		}
		return section
	}

	for (const doc of docs) {
		if (!doc.stem.startsWith(`${prefix}/`))
			continue

		const rel = doc.stem.slice(prefix.length + 1)
		const segments = toSegments(rel)
		const isIndex = segments.at(-1) === 'index'
		const inWiki = segments[0] === NOVEL_WIKI_SLUG
		docMap[rel] = doc

		if (!isIndex && !inWiki)
			entryCount++
		const docDate = resolveNovelDate(doc)
		if (docDate && (!updated || docDate > updated))
			updated = docDate

		// 小说根 index.md
		if (segments.length === 1 && segments[0] === 'index')
			continue

		const entry: NovelEntry = {
			slug: rel,
			path: doc.path,
			title: doc.title?.trim() || humanizeSlug(segments.at(-1) ?? rel),
			description: doc.description,
			image: doc.image,
			order: toOrder(doc),
			kind: doc.kind,
			world: doc.world,
			frame: doc.frame,
		}

		if (segments[0] === NOVEL_WIKI_SLUG) {
			const sectionSlug = segments[1]
			if (!sectionSlug)
				continue
			const section = ensureSection(wikiMap, sectionSlug)
			if (segments.length === 3 && segments[2] === 'index') {
				section.title = entry.title
				section.description = doc.description
				section.order = entry.order
				section.indexSlug = rel
			}
			else {
				section.entries.push(entry)
			}
			continue
		}

		const sectionSlug = segments[0]!
		const section = ensureSection(chapterMap, sectionSlug)
		if (segments.length === 2 && segments[1] === 'index') {
			section.title = entry.title
			section.description = doc.description
			section.order = entry.order
			section.indexSlug = rel
		}
		else {
			section.entries.push(entry)
		}
	}

	/** 统一补齐日期：章节正文没写 date 时继承所属章节，再回退到小说根。 */
	function finalizeSection(section: NovelSection): NovelSection {
		const sectionDate = resolveNovelDate(section.indexSlug ? docMap[section.indexSlug] : undefined, rootDate)
		return {
			...section,
			date: sectionDate,
			entries: sortEntries(section.entries).map(entry => ({
				...entry,
				date: resolveNovelDate(docMap[entry.slug], sectionDate),
				world: entry.world || section.title,
			})),
		}
	}

	return {
		slug,
		title: root.title?.trim() || humanizeSlug(slug),
		description: root.description,
		image: root.image,
		author: root.author,
		status: toStatus(root.status),
		tags: root.tags ?? [],
		order: toOrder(root),
		updated,
		chapterCount: chapterMap.size,
		wikiCount: wikiMap.size,
		entryCount,
		chapters: sortSections([...chapterMap.values()]).map(finalizeSection),
		wiki: sortSections([...wikiMap.values()]).map(finalizeSection),
		docMap,
	}
}
