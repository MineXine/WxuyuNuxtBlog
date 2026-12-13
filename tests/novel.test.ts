/* eslint-disable test/no-import-node-test -- Use Node's built-in runner without adding a test framework. */
import type { NovelDoc } from '../app/types/novel'
import assert from 'node:assert/strict'
import test from 'node:test'
import { buildNovelCatalog, buildNovelDetail, resolveNovelDate } from '../app/utils/novel'

function doc(partial: Partial<NovelDoc> & Pick<NovelDoc, 'stem' | 'path'>): NovelDoc {
	return {
		title: '',
		...partial,
	} as unknown as NovelDoc
}

const docs: NovelDoc[] = [
	doc({ stem: 'novel/demo/index', path: '/novel/demo', title: '示例小说', status: 'ongoing', order: 1, date: '2026-01-01' }),
	doc({ stem: 'novel/demo/chapter-01/index', path: '/novel/demo/chapter-01', title: '第一章 开始', order: 2, date: '2026-01-20' }),
	doc({ stem: 'novel/demo/chapter-01/001', path: '/novel/demo/chapter-01/001', title: '开场', order: 1 }),
	doc({ stem: 'novel/demo/wiki/world/index', path: '/novel/demo/wiki/world', title: '世界观', order: 1, date: '2026-02-01' }),
	doc({ stem: 'novel/demo/wiki/world/001', path: '/novel/demo/wiki/world/001', title: '大陆', order: 1 }),
]

test('app/utils/novel builds catalog with Chinese titles and counts', () => {
	const catalog = buildNovelCatalog(docs)

	assert.equal(catalog.length, 1)
	assert.equal(catalog[0]?.title, '示例小说')
	assert.equal(catalog[0]?.chapterCount, 1)
	assert.equal(catalog[0]?.wikiCount, 1)
	assert.equal(catalog[0]?.entryCount, 1)
	assert.equal(catalog[0]?.status, 'ongoing')
	// 章节 / wiki 的 date 也参与最近更新时间，不再只看 updated
	assert.equal(catalog[0]?.updated, '2026-02-01')
})

test('app/utils/novel builds detail with wiki sections and doc map', () => {
	const detail = buildNovelDetail('demo', docs)

	assert.ok(detail)
	assert.equal(detail.chapters[0]?.slug, 'chapter-01')
	assert.equal(detail.chapters[0]?.title, '第一章 开始')
	assert.equal(detail.chapters[0]?.entries[0]?.title, '开场')
	assert.equal(detail.wiki[0]?.title, '世界观')
	assert.equal(detail.wiki[0]?.entries[0]?.title, '大陆')
	assert.equal(detail.docMap['chapter-01/001']?.title, '开场')
	assert.equal(detail.docMap['wiki/world/index']?.title, '世界观')
	// 正文没写日期时，继承所属章节 / wiki 分区的日期
	assert.equal(detail.chapters[0]?.date, '2026-01-20')
	assert.equal(detail.chapters[0]?.entries[0]?.date, '2026-01-20')
	assert.equal(detail.wiki[0]?.date, '2026-02-01')
	assert.equal(detail.wiki[0]?.entries[0]?.date, '2026-02-01')
	assert.equal(detail.updated, '2026-02-01')
})

test('app/utils/novel prefers updated over date', () => {
	assert.equal(resolveNovelDate(doc({ stem: 'novel/demo/x', path: '/novel/demo/x', date: '2026-01-01', updated: '2026-03-01' })), '2026-03-01')
	assert.equal(resolveNovelDate(undefined, '2026-01-01'), '2026-01-01')
})

test('app/utils/novel returns null when novel root is missing', () => {
	assert.equal(buildNovelDetail('missing', docs), null)
})
