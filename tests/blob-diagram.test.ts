/* eslint-disable test/no-import-node-test -- Use Node's built-in runner without adding a test framework. */
import assert from 'node:assert/strict'
import test from 'node:test'
import {
	buildBranchCanvas,
	buildMindMapCanvas,
	createBlobDiagramUrl,
	DEFAULT_BLOB_THEME,
	escapeXml,
	measureBlobText,
	normalizeBlobData,
	parseBlobPayload,
	renderBlobDiagramSvg,
} from '../app/utils/blobDiagram'

const sample = {
	title: '站点架构',
	description: '从内容到渲染的完整链路',
	group: '工程流水线',
	detailLabel: '工作台',
	flowDown: '生成页面',
	flowUp: '回传会话',
	nodes: [
		{
			label: '内容层',
			tone: 'blue',
			note: '硬前缀边界：仅随场景改变',
			children: [
				{ label: 'Markdown', desc: '文章与页面' },
				{ label: '前端资源', children: [{ label: '图片' }, { label: '字体' }] },
			],
		},
		{
			label: '构建层',
			tone: 'purple',
			children: [{ label: 'MDC 解析' }, { label: 'SSG 预渲染' }],
		},
	],
}

test('normalizeBlobData accepts object, JSON string, array, root, children and style fields', () => {
	assert.equal(normalizeBlobData(sample).nodes.length, 2)
	assert.equal(normalizeBlobData(JSON.stringify(sample)).title, '站点架构')
	assert.equal(normalizeBlobData([{ label: 'A' }]).nodes[0]?.label, 'A')
	assert.equal(normalizeBlobData({ root: { label: '唯一根' } }).nodes[0]?.label, '唯一根')
	assert.equal(normalizeBlobData({ label: '单节点', children: [{ label: '子节点' }] }).nodes[0]?.children?.length, 1)
	assert.equal(normalizeBlobData({ children: [{ label: 'A' }, { label: 'B' }] }).nodes.length, 2)
	assert.equal(normalizeBlobData(sample).nodes[0]?.tone, 'blue')
	assert.equal(normalizeBlobData(sample).nodes[0]?.note, '硬前缀边界：仅随场景改变')
	assert.deepEqual(normalizeBlobData('not-json').nodes, [])
	assert.equal(normalizeBlobData({ label: '<script>' }).nodes[0]?.label, '<script>')
})

test('buildBranchCanvas draws a single root header, pastel bands, paper cards and side notes', () => {
	const data = normalizeBlobData(sample)
	const canvas = buildBranchCanvas(data, DEFAULT_BLOB_THEME)
	assert.equal(canvas.groups[0]?.caption, '站点架构')
	assert.equal(canvas.groups.length, 3)
	assert.equal(canvas.groups[1]?.tone, 'blue')
	assert.equal(canvas.groups[2]?.tone, 'purple')
	assert.equal(canvas.notes.length, 1)
	assert.equal(canvas.notes[0]?.tone, 'blue')
	assert.ok(canvas.cards.every(card => card.kind === 'paper'))
	assert.ok(canvas.cards.every(card => card.y > canvas.groups[0]!.y))
	assert.ok(canvas.notes[0]!.x > canvas.groups[1]!.x + canvas.groups[1]!.w)
	assert.equal(canvas.nodeCount, 9)
	assert.ok(canvas.width > 0 && canvas.height > 0)
})

test('buildMindMapCanvas supports single-head, single-row multi-head and multi-column multi-head', () => {
	const data = normalizeBlobData(sample)

	const single = buildMindMapCanvas(data, { heads: 'single', theme: DEFAULT_BLOB_THEME })
	const head = single.cards.find(card => card.kind === 'pastel')
	assert.equal(head?.title, '站点架构')
	const papers = single.cards.filter(card => card.kind === 'paper')
	assert.ok(papers.length > 0)
	assert.ok(papers.every(card => card.x > head!.x))

	const row = buildMindMapCanvas(data, { columns: 1, theme: DEFAULT_BLOB_THEME })
	const headsRow = row.cards.filter(card => card.kind === 'pastel')
	assert.equal(headsRow.length, 2)
	assert.equal(headsRow[0]?.y, headsRow[1]?.y)
	assert.ok(headsRow[1]!.x > headsRow[0]!.x)
	assert.ok(row.edges.some(edge => edge.style === 'double'))
	assert.ok(row.groups.some(group => group.tone === 'blue' && group.caption === '工作台'))

	const grid = buildMindMapCanvas(data, { columns: 2, theme: DEFAULT_BLOB_THEME })
	const headsGrid = grid.cards.filter(card => card.kind === 'pastel')
	assert.equal(headsGrid.length, 2)
	assert.ok(headsGrid[1]!.x > headsGrid[0]!.x)
	assert.ok(grid.edges.some(edge => edge.d.includes('C ')))

	const promoted = buildMindMapCanvas(normalizeBlobData(sample.nodes[0]), { heads: 'multi', theme: DEFAULT_BLOB_THEME })
	assert.equal(promoted.cards.filter(card => card.kind === 'pastel').length, 2)
})

test('renderBlobDiagramSvg escapes XML and emits pastel standalone SVG', () => {
	const canvas = buildBranchCanvas(normalizeBlobData({
		nodes: [{ label: 'A & <B>', desc: '"quoted"', note: '说明', children: [{ label: '子节点' }] }],
	}), DEFAULT_BLOB_THEME)
	const result = renderBlobDiagramSvg(canvas, DEFAULT_BLOB_THEME, '测试图')
	assert.match(result.svg, /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg"/)
	assert.match(result.svg, new RegExp(`width="${result.width}" height="${result.height}"`))
	assert.match(result.svg, /A &amp; &lt;B&gt;/)
	assert.match(result.svg, /&quot;quoted&quot;/)
	assert.match(result.svg, /aria-label="测试图"/)
	assert.match(result.svg, /#eaf6ff/)
	assert.match(result.svg, /bd-soft-shadow/)
	assert.match(result.svg, /font-family="var\(--font-basic\)"/)
	assert.equal(DEFAULT_BLOB_THEME.font, 'var(--font-basic)')
	assert.equal(result.nodeCount, 2)
	assert.equal(escapeXml('a\'b'), 'a&apos;b')
	assert.ok(measureBlobText('中文', 13) > measureBlobText('ab', 13))
})

test('renderBlobDiagramSvg embeds title and description as the first two SVG lines', () => {
	const canvas = buildBranchCanvas(normalizeBlobData({ nodes: [{ label: '根' }] }), DEFAULT_BLOB_THEME)
	const plain = renderBlobDiagramSvg(canvas, DEFAULT_BLOB_THEME, '图')
	const withHeader = renderBlobDiagramSvg(canvas, DEFAULT_BLOB_THEME, '图', {
		title: '第一行标题',
		description: '第二行简介',
	})
	assert.ok(withHeader.height > plain.height)
	assert.match(withHeader.svg, /第一行标题/)
	assert.match(withHeader.svg, /第二行简介/)
	assert.ok(withHeader.svg.indexOf('第一行标题') < withHeader.svg.indexOf('第二行简介'))
	assert.ok(withHeader.svg.indexOf('第二行简介') < withHeader.svg.indexOf('translate(0, '))
})

test('createBlobDiagramUrl expands font variable into escaped standalone font stack', async () => {
	const canvas = buildBranchCanvas(normalizeBlobData({ nodes: [{ label: '根' }] }), DEFAULT_BLOB_THEME)
	const svg = renderBlobDiagramSvg(canvas, DEFAULT_BLOB_THEME, '测试', { title: '导出标题', description: '导出简介' }).svg
	const url = createBlobDiagramUrl(svg)
	const standalone = await (await fetch(url)).text()
	URL.revokeObjectURL(url)
	assert.doesNotMatch(standalone, /var\(--font-basic\)/)
	assert.match(standalone, /导出标题/)
	assert.match(standalone, /导出简介/)
	assert.match(standalone, /font-family="&quot;LXGW WenKai GB Screen&quot;/)
	assert.equal([...standalone.matchAll(/font-family="&quot;/g)].length, [...standalone.matchAll(/<text /g)].length)
})

test('parseBlobPayload distinguishes SVG and JSON blob responses', () => {
	assert.ok(parseBlobPayload('<svg width="10"></svg>', 'image/svg+xml').svg)
	assert.equal(parseBlobPayload('{"label":"根","children":[{"label":"子"}]}', 'application/json').data?.nodes[0]?.label, '根')
})
