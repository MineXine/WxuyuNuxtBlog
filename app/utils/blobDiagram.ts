/**
 * Blob 图统一数据接口与 SVG 布局引擎（柔和手绘卡片风格）。
 *
 * 两个 MDC 组件（::branch-tree / ::mind-map）共用同一份 `blob` 数据：
 *   - blob 可直接是根节点 { label, children }
 *   - 也可以是 { title, description, nodes: [...] } / { root: {...} }
 *   - 或 JSON 字符串
 *
 * 视觉体系：蓝 / 紫 / 绿 / 橙柔和色板 + 圆角浅色分组容器 + 白色卡片 +
 * 细描边与轻阴影 + 霞鹜文楷手写体 + 细箭头 / 双箭头连接，浅色与深色主题均适配。
 * 生成的 SVG 字符串在客户端经 new Blob([svg]) + URL.createObjectURL 转成 blob: URL 渲染。
 */

export type BlobTone = 'blue' | 'purple' | 'green' | 'orange' | 'neutral'

export interface BlobNode {
	label: string
	desc?: string
	children?: BlobNode[]
	color?: string
	tone?: BlobTone | string
	group?: boolean
	note?: string
}

export interface BlobDiagramData {
	title?: string
	description?: string
	group?: string
	detailLabel?: string
	flowDown?: string
	flowUp?: string
	nodes: BlobNode[]
}

export interface BlobDiagramTheme {
	bg: string
	bg2: string
	border: string
	text1: string
	text2: string
	primary: string
	primarySoft: string
	font: string
	dark: boolean
}

export interface BlobDiagramSvg {
	svg: string
	width: number
	height: number
	nodeCount: number
}

interface TonePalette {
	fill: string
	border: string
	soft: string
	label: string
	cardBorder: string
	arrow: string
}

interface GroupBox {
	x: number
	y: number
	w: number
	h: number
	tone: BlobTone
	caption?: string
	captionColor?: string
	radius?: number
}

interface CardBox {
	x: number
	y: number
	w: number
	h: number
	title: string
	desc?: string
	descLines?: string[]
	tone: BlobTone
	kind: 'paper' | 'pastel'
	inlineDesc?: boolean
}

interface NoteBox {
	x: number
	y: number
	w: number
	h: number
	lines: string[]
	tone: BlobTone
}

interface DiagramEdge {
	d: string
	tone: BlobTone
	style: 'line' | 'arrow' | 'double'
	opacity?: number
	label?: string
	labelColor?: string
}

interface DiagramCanvas {
	groups: GroupBox[]
	cards: CardBox[]
	notes: NoteBox[]
	edges: DiagramEdge[]
	width: number
	height: number
	nodeCount: number
}

const MAX_NODES = 400
const MAX_DEPTH = 12
const MAX_LABEL = 120
const MIN_CARD_W = 108
const MAX_CARD_W = 360
const TITLE_FONT = 13.5
const DESC_FONT = 11.5
const CAPTION_FONT = 11.5
const NOTE_FONT = 11.5
const HEADER_TITLE_SIZE = 18
const HEADER_DESC_SIZE = 13
const HEADER_TOP = 26
const HEADER_TITLE_GAP = 8
const HEADER_BOTTOM = 22
const PAD = 30
const CAP_H = 30
const BAND_P = 14
const CARD_GAP = 10
const BAND_GAP = 20
const NOTE_GAP = 24

const BRANCH_TONES: BlobTone[] = ['blue', 'purple', 'green', 'orange']
const HEAD_TONES: BlobTone[] = ['purple', 'blue', 'green', 'orange']

export const DEFAULT_BLOB_THEME: BlobDiagramTheme = {
	bg: '#ffffff',
	bg2: '#f5f5f5',
	border: '#d9d9d9',
	text1: '#333333',
	text2: '#666666',
	primary: '#1677ff',
	primarySoft: '#e6f2ff',
	font: 'var(--font-basic)',
	dark: false,
}

const LIGHT_TONES: Record<BlobTone, TonePalette> = {
	blue: {
		fill: '#eaf6ff',
		border: '#4ba9eb',
		soft: '#f4faff',
		label: '#2c8bd4',
		cardBorder: '#c3e2f8',
		arrow: '#4ba9eb',
	},
	purple: {
		fill: '#f3eeff',
		border: '#9b7cf0',
		soft: '#faf7ff',
		label: '#7a5adb',
		cardBorder: '#dccffb',
		arrow: '#9b7cf0',
	},
	green: {
		fill: '#eaf9f0',
		border: '#55c58b',
		soft: '#f3fcf7',
		label: '#349f65',
		cardBorder: '#c4ebd4',
		arrow: '#55c58b',
	},
	orange: {
		fill: '#fff4e0',
		border: '#f3a73b',
		soft: '#fffaf0',
		label: '#d9881b',
		cardBorder: '#f7dfb3',
		arrow: '#f3a73b',
	},
	neutral: {
		fill: '#f8fafc',
		border: '#d7e2ec',
		soft: '#f1f5f9',
		label: '#64748b',
		cardBorder: '#e2e8f0',
		arrow: '#94a3b8',
	},
}

const DARK_TONES: Record<BlobTone, TonePalette> = {
	blue: {
		fill: '#162b3d',
		border: '#4ba9eb',
		soft: '#1a3247',
		label: '#7cc6f7',
		cardBorder: '#2d4d66',
		arrow: '#4ba9eb',
	},
	purple: {
		fill: '#241d3b',
		border: '#9b7cf0',
		soft: '#2a2242',
		label: '#b9a0f7',
		cardBorder: '#443866',
		arrow: '#9b7cf0',
	},
	green: {
		fill: '#163026',
		border: '#55c58b',
		soft: '#1b392d',
		label: '#7bd9a6',
		cardBorder: '#2c5541',
		arrow: '#55c58b',
	},
	orange: {
		fill: '#3a2a16',
		border: '#f3a73b',
		soft: '#43311a',
		label: '#f7c06e',
		cardBorder: '#5e4424',
		arrow: '#f3a73b',
	},
	neutral: {
		fill: '#1b222c',
		border: '#3b4a5a',
		soft: '#202936',
		label: '#9fb0c2',
		cardBorder: '#324152',
		arrow: '#94a3b8',
	},
}

function getPalette(theme: BlobDiagramTheme): Record<BlobTone, TonePalette> {
	return theme.dark ? DARK_TONES : LIGHT_TONES
}

/** 读取页面正文实际字体栈，供独立导出的 SVG 文件保留字体声明。 */
export function readBlobDiagramFontStack(): string {
	if (typeof document === 'undefined')
		return '"LXGW WenKai GB Screen", "InterVariable", sans-serif'
	return getComputedStyle(document.documentElement).getPropertyValue('--font-basic').trim()
		|| '"LXGW WenKai GB Screen", "InterVariable", sans-serif'
}

/** 读取页面当前主题令牌；颜色需内联实值，字体则继承页面 --font-basic。 */
export function readBlobDiagramTheme(): BlobDiagramTheme {
	if (typeof document === 'undefined')
		return DEFAULT_BLOB_THEME
	const style = getComputedStyle(document.documentElement)
	const get = (name: string, fallback: string) => style.getPropertyValue(name).trim() || fallback
	const bg = get('--c-bg', DEFAULT_BLOB_THEME.bg)
	const dark = document.documentElement.classList.contains('dark')
		|| document.documentElement.dataset.theme === 'dark'
		|| (bg.startsWith('#') && isDarkHex(bg))
	return {
		bg,
		bg2: get('--c-bg-2', DEFAULT_BLOB_THEME.bg2),
		border: get('--c-border', DEFAULT_BLOB_THEME.border),
		text1: get('--c-text-1', DEFAULT_BLOB_THEME.text1),
		text2: get('--c-text-2', DEFAULT_BLOB_THEME.text2),
		primary: get('--c-primary', DEFAULT_BLOB_THEME.primary),
		primarySoft: get('--c-primary-soft', DEFAULT_BLOB_THEME.primarySoft),
		font: DEFAULT_BLOB_THEME.font,
		dark,
	}
}

function isDarkHex(hex: string): boolean {
	const value = hex.replace('#', '')
	if (value.length !== 3 && value.length !== 6)
		return false
	const full = value.length === 3
		? value.split('').map(char => char + char).join('')
		: value
	const r = Number.parseInt(full.slice(0, 2), 16)
	const g = Number.parseInt(full.slice(2, 4), 16)
	const b = Number.parseInt(full.slice(4, 6), 16)
	return (r * 299 + g * 587 + b * 114) / 1000 < 128
}

export function escapeXml(value: string): string {
	return value
		.replace(/&/g, '&amp;')
		.replace(/</g, '&lt;')
		.replace(/>/g, '&gt;')
		.replace(/"/g, '&quot;')
		.replace(/'/g, '&apos;')
}

function sanitizeColor(value: unknown): string | undefined {
	if (typeof value !== 'string')
		return undefined
	const color = value.trim()
	return /^(?:#[0-9A-Fa-f]{3,8}|(?:rgb|hsl)a?\([\d.\s,%/-]+\))$/.test(color)
		? color
		: undefined
}

function resolveTone(raw: string | undefined, fallback: BlobTone): BlobTone {
	if (raw === 'blue' || raw === 'purple' || raw === 'green' || raw === 'orange' || raw === 'neutral')
		return raw
	return fallback
}

function truncate(text: string, limit = MAX_LABEL): string {
	return text.length > limit ? `${text.slice(0, limit - 1)}…` : text
}

/** 按 CJK / 拉丁字符估算 SVG 文本宽度，避免依赖客户端字体测量。 */
export function measureBlobText(text: string, fontSize: number): number {
	let width = 0
	for (const char of text) {
		const code = char.codePointAt(0) ?? 0
		width += code > 0x2E80 ? fontSize : fontSize * 0.56
	}
	return Math.ceil(width)
}

function ellipsize(text: string, maxWidth: number, fontSize: number): string {
	if (measureBlobText(text, fontSize) <= maxWidth)
		return text
	let out = ''
	for (const char of text) {
		const next = `${out}${char}`
		if (measureBlobText(`${next}…`, fontSize) > maxWidth)
			break
		out = next
	}
	return `${out}…`
}

/** 按「英文词 / 中文单字」切分，避免把英文单词从中间折断。 */
function tokenizeText(text: string): string[] {
	return text.match(/[\w./:@-]+|\s+|\S/gu) ?? []
}

/** 将较长描述按宽度折成若干行（最多 maxLines 行）。 */
function wrapText(text: string, maxWidth: number, fontSize: number, maxLines: number): string[] {
	if (!text)
		return []
	const lines: string[] = []
	let current = ''
	const tokens = tokenizeText(text)
	for (const token of tokens) {
		if (token === '\n') {
			lines.push(current.trimEnd())
			current = ''
			continue
		}
		const next = current + token
		if (measureBlobText(next, fontSize) > maxWidth && current.trim()) {
			lines.push(current.trimEnd())
			current = token.trimStart()
			if (lines.length >= maxLines)
				break
		}
		else {
			current = next
		}
	}
	if (lines.length < maxLines && current.trim())
		lines.push(current.trimEnd())
	if (lines.length === maxLines) {
		const consumed = lines.join('').length
		if (consumed < text.replace(/\n/g, '').length)
			lines[maxLines - 1] = ellipsize(lines[maxLines - 1]!, maxWidth, fontSize)
	}
	return lines.slice(0, maxLines)
}

/** 解析 SVG 路径起点、终点与最后一段方向，用于绘制箭头与标签。 */
function pathGeometry(d: string) {
	const tokens = d.match(/[MLHVCQ]|-?\d+(?:\.\d+)?/g) ?? []
	let x = 0
	let y = 0
	let prevX = 0
	let prevY = 0
	let startX = 0
	let startY = 0
	let i = 0
	while (i < tokens.length) {
		const cmd = tokens[i++]!
		prevX = x
		prevY = y
		if (cmd === 'M' || cmd === 'L') {
			x = Number(tokens[i++])
			y = Number(tokens[i++])
			if (cmd === 'M') {
				startX = x
				startY = y
				prevX = x
				prevY = y
			}
		}
		else if (cmd === 'H') {
			x = Number(tokens[i++])
		}
		else if (cmd === 'V') {
			y = Number(tokens[i++])
		}
		else if (cmd === 'C') {
			i += 4
			x = Number(tokens[i++])
			y = Number(tokens[i++])
		}
		else if (cmd === 'Q') {
			i += 2
			x = Number(tokens[i++])
			y = Number(tokens[i++])
		}
	}
	return { startX, startY, endX: x, endY: y, prevX, prevY }
}

function normalizeNodes(input: unknown, depth = 0): BlobNode[] {
	if (!Array.isArray(input) || depth > MAX_DEPTH)
		return []
	const nodes: BlobNode[] = []
	for (const item of input) {
		if (nodes.length >= MAX_NODES)
			break
		if (!item || typeof item !== 'object')
			continue
		const raw = item as Record<string, unknown>
		const label = typeof raw.label === 'string'
			? raw.label
			: typeof raw.title === 'string'
				? raw.title
				: typeof raw.name === 'string'
					? raw.name
					: ''
		const desc = typeof raw.desc === 'string'
			? raw.desc
			: typeof raw.description === 'string'
				? raw.description
				: undefined
		const note = typeof raw.note === 'string' ? raw.note : undefined
		const node: BlobNode = {
			label: truncate(label.trim() || '未命名节点'),
			...(desc ? { desc: truncate(desc.trim(), 200) } : {}),
			...(note ? { note: truncate(note.trim(), 200) } : {}),
			...(sanitizeColor(raw.color) ? { color: sanitizeColor(raw.color) } : {}),
			...(typeof raw.tone === 'string' ? { tone: raw.tone } : {}),
			...(raw.group === true ? { group: true } : {}),
		}
		if (Array.isArray(raw.children) && depth < MAX_DEPTH)
			node.children = normalizeNodes(raw.children, depth + 1)
		nodes.push(node)
	}
	return nodes
}

/** 将 blob 属性（对象 / JSON 字符串 / 节点数组）统一为 BlobDiagramData。 */
export function normalizeBlobData(blob: unknown): BlobDiagramData {
	let raw: unknown = blob
	if (typeof raw === 'string') {
		try {
			raw = JSON.parse(raw)
		}
		catch {
			return { nodes: [] }
		}
	}
	if (Array.isArray(raw))
		return { nodes: normalizeNodes(raw) }
	if (!raw || typeof raw !== 'object')
		return { nodes: [] }

	const obj = raw as Record<string, unknown>
	const text = (key: string) => typeof obj[key] === 'string' ? obj[key] as string : undefined
	let nodes: BlobNode[] = []

	if (Array.isArray(obj.nodes))
		nodes = normalizeNodes(obj.nodes)
	else if (Array.isArray(obj.roots))
		nodes = normalizeNodes(obj.roots)
	else if (obj.root && typeof obj.root === 'object')
		nodes = normalizeNodes([obj.root])
	else if (obj.label || obj.title || obj.name)
		nodes = normalizeNodes([obj])
	else if (Array.isArray(obj.children))
		nodes = normalizeNodes(obj.children)

	return {
		title: text('title'),
		description: text('description'),
		group: text('group'),
		detailLabel: text('detailLabel'),
		flowDown: text('flowDown'),
		flowUp: text('flowUp'),
		nodes,
	}
}

/** 解析远程 blobUrl 的返回内容：JSON 走数据接口，SVG 文本直接作为 Blob 源。 */
export function parseBlobPayload(text: string, contentType = ''): { data?: BlobDiagramData, svg?: string } {
	const trimmed = text.trim()
	if (contentType.includes('svg') || trimmed.startsWith('<svg') || trimmed.startsWith('<?xml'))
		return { svg: trimmed }
	try {
		return { data: normalizeBlobData(JSON.parse(trimmed)) }
	}
	catch {
		return { data: normalizeBlobData(trimmed) }
	}
}

function emptyCanvas(): DiagramCanvas {
	return { groups: [], cards: [], notes: [], edges: [], width: 0, height: 0, nodeCount: 0 }
}

function countNodes(root: BlobNode): number {
	return 1 + (root.children ?? []).reduce((sum, child) => sum + countNodes(child), 0)
}

interface BandItem { node: BlobNode, depth: number, index: number }

function measureBandItems(items: BandItem[], numberedTop: boolean) {
	let contentW = 0
	let contentH = 0
	for (const item of items) {
		const indent = item.depth * 18
		const numbered = item.depth === 0 && numberedTop ? `${item.index + 1}. ` : ''
		const title = `${numbered}${item.node.label}`
		const titleW = measureBlobText(title, TITLE_FONT)
		const descW = item.node.desc ? measureBlobText(item.node.desc, DESC_FONT) : 0
		const inlineDesc = Boolean(item.node.desc) && titleW + 12 + descW <= MAX_CARD_W - 32
		const w = Math.min(MAX_CARD_W, Math.max(MIN_CARD_W, (inlineDesc ? titleW + 12 + descW : Math.max(titleW, Math.min(descW, MAX_CARD_W - 32))) + 32))
		const h = inlineDesc ? 40 : (item.node.desc ? 58 : 40)
		contentW = Math.max(contentW, w + indent)
		contentH += h + (contentH ? CARD_GAP : 0)
	}
	return { contentW, contentH }
}

/**
 * 自上而下单头分支树（柔和分层分组风格）：
 * 唯一根作为顶部标题带，其下每个一级分支为一条浅色分组带，分组内为白色卡片，
 * 右侧可附细箭头连接的说明气泡（node.note）。
 */
export function buildBranchCanvas(data: BlobDiagramData, theme: BlobDiagramTheme = DEFAULT_BLOB_THEME): DiagramCanvas {
	const roots = data.nodes
	if (!roots.length)
		return emptyCanvas()

	const root: BlobNode = roots.length === 1
		? roots[0]!
		: { label: truncate(data.title || '总览'), children: roots }
	const palette = getPalette(theme)
	const branches = root.children ?? []
	const groups: GroupBox[] = []
	const cards: CardBox[] = []
	const notes: NoteBox[] = []
	const edges: DiagramEdge[] = []

	if (!branches.length) {
		const w = Math.min(MAX_CARD_W, Math.max(MIN_CARD_W, measureBlobText(root.label, TITLE_FONT) + 40))
		const h = root.desc ? 58 : 42
		cards.push({
			x: PAD,
			y: PAD,
			w,
			h,
			title: root.label,
			desc: root.desc,
			tone: 'blue',
			kind: 'pastel',
		})
		return { groups, cards, notes, edges, width: w + PAD * 2, height: h + PAD * 2, nodeCount: 1 }
	}

	interface Band {
		branch: BlobNode
		tone: BlobTone
		items: BandItem[]
		note?: NoteBox
		x: number
		y: number
		w: number
		h: number
	}

	function collectItems(node: BlobNode, depth: number, index: number, out: BandItem[]) {
		out.push({ node, depth, index })
		if (depth < MAX_DEPTH)
			(node.children ?? []).forEach((child, i) => collectItems(child, depth + 1, i, out))
	}

	const bands: Band[] = branches.map((branch, index) => {
		const tone = resolveTone(branch.tone, BRANCH_TONES[index % BRANCH_TONES.length]!)
		const items: BandItem[] = []
		const topNodes = branch.children?.length ? branch.children : [branch]
		topNodes.forEach((child, i) => collectItems(child, 0, i, items))
		const { contentW, contentH } = measureBandItems(items, topNodes.length > 1)
		const captionWidth = measureBlobText(`${branch.label}${branch.desc ? `  ${branch.desc}` : ''}`, CAPTION_FONT)
		const bandW = Math.max(360, captionWidth + 40, contentW + BAND_P * 2)
		const bandH = CAP_H + Math.max(contentH, 42) + BAND_P

		let note: NoteBox | undefined
		if (branch.note) {
			const lines = wrapText(branch.note, 206, NOTE_FONT, 4)
			note = { x: 0, y: 0, w: 230, h: 20 + lines.length * 18 + 8, lines, tone }
		}
		return { branch, tone, items, note, x: PAD, y: 0, w: bandW, h: bandH }
	})

	const bandW = Math.max(...bands.map(band => band.w))
	const contentW = Math.max(bandW, ...bands.map(band => band.note ? bandW + NOTE_GAP + band.note.w : 0))
	const rootH = 38
	const rootY = PAD
	groups.push({
		x: PAD,
		y: rootY,
		w: contentW,
		h: rootH,
		tone: 'blue',
		caption: root.desc ? `${root.label} · ${root.desc}` : root.label,
		captionColor: palette.blue.label,
		radius: 12,
	})

	let cursorY = rootY + rootH + BAND_GAP + 10
	const bandRanges: { top: number, bottom: number }[] = []
	for (const band of bands) {
		band.w = bandW
		band.y = cursorY
		bandRanges.push({ top: band.y, bottom: band.y + band.h })
		groups.push({
			x: band.x,
			y: band.y,
			w: band.w,
			h: band.h,
			tone: band.tone,
			caption: band.branch.desc ? `${band.branch.label} · ${band.branch.desc}` : band.branch.label,
			captionColor: palette[band.tone].label,
			radius: 16,
		})

		let itemY = band.y + CAP_H
		for (const item of band.items) {
			const indent = item.depth * 18
			const numbered = item.depth === 0 && (band.branch.children?.length ?? 0) > 1 ? `${item.index + 1}. ` : ''
			const title = `${numbered}${item.node.label}`
			const titleW = measureBlobText(title, TITLE_FONT)
			const descW = item.node.desc ? measureBlobText(item.node.desc, DESC_FONT) : 0
			const inlineDesc = Boolean(item.node.desc) && titleW + 12 + descW <= MAX_CARD_W - 32
			const cardW = Math.min(MAX_CARD_W, Math.max(MIN_CARD_W, (inlineDesc ? titleW + 12 + descW : Math.max(titleW, Math.min(descW, MAX_CARD_W - 32))) + 32))
			const cardH = inlineDesc ? 40 : (item.node.desc ? 58 : 40)
			const cardX = band.x + BAND_P + indent
			cards.push({
				x: Math.min(cardX, band.x + band.w - BAND_P - cardW),
				y: itemY,
				w: Math.min(cardW, band.w - BAND_P * 2 - indent),
				h: cardH,
				title,
				desc: inlineDesc ? undefined : item.node.desc,
				descLines: inlineDesc ? undefined : (item.node.desc ? wrapText(item.node.desc, cardW - 32, DESC_FONT, 2) : undefined),
				inlineDesc,
				tone: band.tone,
				kind: 'paper',
			})
			if (item.depth > 0) {
				const guideX = band.x + BAND_P + (item.depth - 1) * 18 + 8
				edges.push({
					d: `M ${guideX} ${itemY - CARD_GAP / 2} V ${itemY + cardH / 2} H ${cardX}`,
					tone: band.tone,
					style: 'line',
					opacity: 0.55,
				})
			}
			itemY += cardH + CARD_GAP
		}

		if (band.note) {
			const note = {
				...band.note,
				x: band.x + band.w + NOTE_GAP,
				y: band.y + (band.h - band.note.h) / 2,
			}
			notes.push(note)
			edges.push({
				d: `M ${note.x} ${note.y + note.h / 2} H ${band.x + band.w}`,
				tone: band.tone,
				style: 'arrow',
				opacity: 0.85,
			})
		}
		cursorY += band.h + BAND_GAP
	}

	if (bandRanges.length) {
		const spineX = PAD + bandW / 2
		let fromY = rootY + rootH + 4
		for (const range of bandRanges) {
			edges.push({
				d: `M ${spineX} ${fromY} V ${range.top - 6}`,
				tone: 'blue',
				style: 'arrow',
				opacity: 0.55,
			})
			fromY = range.bottom + 4
		}
	}

	return {
		groups,
		cards,
		notes,
		edges,
		width: Math.ceil(PAD + contentW + PAD),
		height: Math.ceil(cursorY - BAND_GAP + PAD),
		nodeCount: branches.reduce((sum, branch) => sum + countNodes(branch), 1),
	}
}

/**
 * 横向思维导图（柔和卡片风格）：
 * - 单一横向（columns <= 1 且多头）：一排彩色阶段卡 + 双箭头，下方浅蓝容器承载白色详情卡网格；
 * - 多列横向（columns >= 2）或单头：彩色头卡在左，白色子卡向右以细曲线展开。
 */
export function buildMindMapCanvas(
	data: BlobDiagramData,
	options: { columns?: number | 'auto', heads?: 'auto' | 'single' | 'multi', theme?: BlobDiagramTheme } = {},
): DiagramCanvas {
	let roots = data.nodes
	if (!roots.length)
		return emptyCanvas()

	if (roots.length > 1 && options.heads === 'single') {
		roots = [{ label: truncate(data.title || '中心主题'), children: roots }]
	}
	else if (roots.length === 1 && options.heads === 'multi' && roots[0]!.children?.length) {
		roots = roots[0]!.children
	}

	const theme = options.theme ?? DEFAULT_BLOB_THEME
	const columns = resolveColumns(options.columns, roots.length)
	if (columns <= 1 && roots.length >= 2)
		return layoutPipelineMindMap(data, roots, theme)
	return layoutHorizontalMindMap(data, roots, columns)
}

function resolveColumns(columns: number | 'auto' | undefined, count: number): number {
	if (typeof columns === 'number' && Number.isFinite(columns))
		return Math.max(1, Math.min(4, Math.floor(columns)))
	if (columns === 'auto' || columns === undefined)
		return count <= 2 ? 1 : 2
	return 1
}

function makeHeadCard(node: BlobNode, x: number, y: number, tone: BlobTone, numbered?: number): CardBox {
	const prefix = numbered ? `${numbered}. ` : ''
	const title = /^\d+[.、]/.test(node.label) ? node.label : `${prefix}${node.label}`
	const titleW = measureBlobText(title, TITLE_FONT + 1)
	const descLines = node.desc ? wrapText(node.desc, 190, DESC_FONT, 2) : []
	const w = Math.min(240, Math.max(176, titleW + 36, ...descLines.map(line => measureBlobText(line, DESC_FONT) + 36)))
	return { x, y, w, h: 88, title, descLines, tone, kind: 'pastel' }
}

/** 单一横向：顶部彩色阶段流水线 + 双箭头；有子节点时下方浅蓝详情网格。 */
function layoutPipelineMindMap(data: BlobDiagramData, roots: BlobNode[], theme: BlobDiagramTheme): DiagramCanvas {
	const palette = getPalette(theme)
	const gap = 38
	const headCards = roots.map((node, index) => makeHeadCard(
		node,
		0,
		0,
		resolveTone(node.tone, HEAD_TONES[index % HEAD_TONES.length]!),
		index + 1,
	))
	const headW = headCards.reduce((sum, card) => sum + card.w, 0) + gap * (roots.length - 1)
	const outerW = Math.max(360, headW + 48)

	const groups: GroupBox[] = [{
		x: PAD,
		y: PAD,
		w: outerW,
		h: 88 + 44,
		tone: 'neutral',
		caption: data.group,
		captionColor: palette.neutral.label,
		radius: 18,
	}]
	const cards: CardBox[] = []
	const edges: DiagramEdge[] = []
	const notes: NoteBox[] = []

	const startX = PAD + (outerW - headW) / 2
	headCards.forEach((card, index) => {
		card.x = startX + headCards.slice(0, index).reduce((sum, prev) => sum + prev.w + gap, 0)
		card.y = PAD + 34
		cards.push(card)
		if (index < headCards.length - 1) {
			const x = card.x + card.w + 8
			const y = card.y + card.h / 2
			edges.push({ d: `M ${x} ${y} H ${x + gap - 16}`, tone: 'neutral', style: 'double', opacity: 0.7 })
		}
	})

	const detailItems: { node: BlobNode, tone: BlobTone }[] = []
	roots.forEach((root, index) => {
		const tone = resolveTone(root.tone, HEAD_TONES[index % HEAD_TONES.length]!)
		for (const child of root.children ?? [])
			detailItems.push({ node: child, tone })
	})

	let height = PAD + 132 + PAD
	if (detailItems.length) {
		const detailY = PAD + 132 + 76
		const detailPad = 24
		const detailCaptionH = data.detailLabel ? 28 : 12
		const gridGap = 14
		const cols = Math.min(3, detailItems.length)
		const cardW = Math.floor((outerW - detailPad * 2 - gridGap * (cols - 1)) / cols)
		const rows = Math.ceil(detailItems.length / cols)
		const detailH = detailCaptionH + rows * 88 + (rows - 1) * gridGap + detailPad * 2

		groups.push({
			x: PAD,
			y: detailY,
			w: outerW,
			h: detailH,
			tone: 'blue',
			caption: data.detailLabel,
			captionColor: palette.blue.label,
			radius: 18,
		})
		const downX = PAD + outerW * 0.31
		const upX = PAD + outerW * 0.69
		edges.push({
			d: `M ${downX} ${PAD + 132} V ${detailY}`,
			tone: 'blue',
			style: 'arrow',
			opacity: 0.9,
			label: data.flowDown,
			labelColor: palette.blue.label,
		})
		edges.push({
			d: `M ${upX} ${detailY} V ${PAD + 132}`,
			tone: 'green',
			style: 'arrow',
			opacity: 0.9,
			label: data.flowUp,
			labelColor: palette.green.label,
		})

		detailItems.forEach((item, index) => {
			const col = index % cols
			const row = Math.floor(index / cols)
			const x = PAD + detailPad + col * (cardW + gridGap)
			const y = detailY + detailCaptionH + detailPad + row * (88 + gridGap)
			const lines = wrapText(item.node.desc ?? '', cardW - 30, DESC_FONT, 2)
			cards.push({
				x,
				y,
				w: cardW,
				h: 88,
				title: ellipsize(item.node.label, cardW - 30, TITLE_FONT),
				descLines: lines,
				tone: item.tone,
				kind: 'paper',
			})
		})
		height = detailY + detailH + PAD
	}

	return {
		groups,
		cards,
		notes,
		edges,
		width: Math.ceil(outerW + PAD * 2),
		height: Math.ceil(height),
		nodeCount: roots.reduce((sum, root) => sum + countNodes(root), 0),
	}
}

/** 多列横向或单头：每个头卡向右展开白色子卡，细曲线连接。 */
function layoutHorizontalMindMap(
	data: BlobDiagramData,
	roots: BlobNode[],
	columns: number,
): DiagramCanvas {
	const groups: GroupBox[] = []
	const cards: CardBox[] = []
	const edges: DiagramEdge[] = []
	const notes: NoteBox[] = []

	interface Placed {
		card: CardBox
		subtree: number
		children: Placed[]
	}
	interface TreeLayout { cards: CardBox[], edges: DiagramEdge[], width: number, height: number }

	const levelGap = 46
	const childGap = 12

	function layoutTree(root: BlobNode, tone: BlobTone, numbered?: number): TreeLayout {
		const localCards: CardBox[] = []
		const localEdges: DiagramEdge[] = []
		const levelWidths: number[] = []

		function build(node: BlobNode, depth: number, isHead: boolean): Placed {
			let card: CardBox
			if (isHead) {
				card = makeHeadCard(node, 0, 0, tone, numbered)
			}
			else {
				const title = ellipsize(node.label, MAX_CARD_W - 32, TITLE_FONT)
				const descLines = node.desc ? wrapText(node.desc, MAX_CARD_W - 32, DESC_FONT, 2) : []
				const w = Math.min(MAX_CARD_W, Math.max(MIN_CARD_W, measureBlobText(title, TITLE_FONT) + 32, ...descLines.map(line => measureBlobText(line, DESC_FONT) + 32)))
				const h = descLines.length ? 62 : 40
				card = { x: 0, y: 0, w, h, title, descLines, tone, kind: 'paper' }
			}
			levelWidths[depth] = Math.max(levelWidths[depth] ?? 0, card.w)
			const children = depth < MAX_DEPTH
				? (node.children ?? []).map(child => build(child, depth + 1, false))
				: []
			const subtree = children.length
				? Math.max(card.h, children.reduce((sum, child) => sum + child.subtree, 0) + childGap * (children.length - 1))
				: card.h
			return { card, subtree, children }
		}

		const measured = build(root, 0, true)
		const levelX: number[] = []
		let acc = PAD
		for (let depth = 0; depth < levelWidths.length; depth++) {
			levelX[depth] = acc
			acc += levelWidths[depth]! + levelGap
		}

		function place(item: Placed, depth: number, centerY: number, parent?: Placed) {
			item.card.x = levelX[depth]!
			item.card.y = centerY - item.card.h / 2
			localCards.push(item.card)
			if (parent) {
				const px = parent.card.x + parent.card.w
				const py = parent.card.y + parent.card.h / 2
				const cx = item.card.x
				const cy = centerY
				const midX = (px + cx) / 2
				localEdges.push({
					d: `M ${px} ${py} C ${midX} ${py}, ${midX} ${cy}, ${cx} ${cy}`,
					tone,
					style: 'arrow',
					opacity: 0.75,
				})
			}
			const total = item.children.reduce((sum, child) => sum + child.subtree, 0)
				+ childGap * Math.max(0, item.children.length - 1)
			let cursor = centerY - total / 2
			for (const child of item.children) {
				place(child, depth + 1, cursor + child.subtree / 2, item)
				cursor += child.subtree + childGap
			}
		}

		place(measured, 0, PAD + measured.subtree / 2)
		return {
			cards: localCards,
			edges: localEdges,
			width: Math.ceil(levelX[levelWidths.length - 1]! + levelWidths[levelWidths.length - 1]! + PAD),
			height: Math.ceil(measured.subtree + PAD * 2),
		}
	}

	const trees = roots.map((root, index) => layoutTree(
		root,
		resolveTone(root.tone, HEAD_TONES[index % HEAD_TONES.length]!),
		roots.length > 1 ? index + 1 : undefined,
	))

	if (columns <= 1 || trees.length === 1) {
		let offsetY = PAD
		let maxW = 0
		for (const tree of trees) {
			for (const card of tree.cards) {
				card.y += offsetY
				cards.push(card)
			}
			for (const edge of tree.edges)
				edges.push({ ...edge, d: translatePath(edge.d, 0, offsetY) })
			offsetY += tree.height + 20
			maxW = Math.max(maxW, tree.width)
		}
		return {
			groups,
			cards,
			notes,
			edges,
			width: Math.ceil(maxW + PAD),
			height: Math.ceil(offsetY - 20 + PAD),
			nodeCount: roots.reduce((sum, root) => sum + countNodes(root), 0),
		}
	}

	const rowCount = Math.ceil(trees.length / columns)
	const colWidths = Array.from({ length: columns }).fill(0)
	const rowHeights = Array.from({ length: rowCount }).fill(0)
	trees.forEach((tree, index) => {
		const col = index % columns
		const row = Math.floor(index / columns)
		colWidths[col] = Math.max(colWidths[col]!, tree.width)
		rowHeights[row] = Math.max(rowHeights[row]!, tree.height)
	})
	const colX: number[] = []
	let cursorX = 0
	for (let col = 0; col < columns; col++) {
		colX[col] = cursorX
		cursorX += colWidths[col]! + 24
	}
	const rowY: number[] = []
	let cursorY = 0
	for (let row = 0; row < rowCount; row++) {
		rowY[row] = cursorY
		cursorY += rowHeights[row]! + 24
	}

	trees.forEach((tree, index) => {
		const dx = colX[index % columns]!
		const dy = rowY[Math.floor(index / columns)]!
		for (const card of tree.cards) {
			card.x += dx
			card.y += dy
			cards.push(card)
		}
		for (const edge of tree.edges)
			edges.push({ ...edge, d: translatePath(edge.d, dx, dy) })
	})

	return {
		groups,
		cards,
		notes,
		edges,
		width: Math.ceil(colX[columns - 1]! + colWidths[columns - 1]! + PAD),
		height: Math.ceil(rowY[rowCount - 1]! + rowHeights[rowCount - 1]! + PAD),
		nodeCount: roots.reduce((sum, root) => sum + countNodes(root), 0),
	}
}

function translatePath(d: string, dx: number, dy: number): string {
	let cmd = ''
	return d.replace(/([MLHVQC])\s*([^MLHVQC]*)/g, (_, letter: string, coords: string) => {
		cmd = letter
		const numbers = coords.trim().split(/[\s,]+/).filter(Boolean).map(Number)
		const shifted: number[] = []
		for (let i = 0; i < numbers.length; i++) {
			const value = numbers[i]!
			if (cmd === 'H')
				shifted.push(value + dx)
			else if (cmd === 'V')
				shifted.push(value + dy)
			else
				shifted.push(value + (i % 2 === 0 ? dx : dy))
		}
		return `${cmd} ${shifted.join(' ')} `
	}).trim()
}

export interface BlobDiagramSvgOptions {
	/** 第一行标题，直接绘制在 SVG 顶部 */
	title?: string
	/** 第二行简介，直接绘制在 SVG 顶部 */
	description?: string
}

/** 将布局结果渲染为 SVG 字符串；标题/简介与图形同属 SVG，字体继承页面 --font-basic。 */
export function renderBlobDiagramSvg(
	canvas: DiagramCanvas,
	theme: BlobDiagramTheme,
	ariaLabel = 'Blob 图',
	options: BlobDiagramSvgOptions = {},
): BlobDiagramSvg {
	const { width, height, groups, cards, edges, notes } = canvas
	if (!width || !height || !cards.length)
		return { svg: '', width: 0, height: 0, nodeCount: 0 }

	const palette = getPalette(theme)
	const paperFill = theme.dark ? '#1b222c' : '#ffffff'
	const font = escapeXml(theme.font)

	const title = (options.title ?? '').trim()
	const description = (options.description ?? '').trim()
	let headerH = 0
	let titleY = 0
	let descY = 0
	if (title) {
		titleY = HEADER_TOP + HEADER_TITLE_SIZE
		headerH += HEADER_TITLE_SIZE
		if (description) {
			descY = titleY + HEADER_TITLE_GAP + HEADER_DESC_SIZE
			headerH += HEADER_TITLE_GAP + HEADER_DESC_SIZE
		}
	}
	else if (description) {
		descY = HEADER_TOP + HEADER_DESC_SIZE
		headerH += HEADER_DESC_SIZE
	}
	if (headerH)
		headerH += HEADER_TOP + HEADER_BOTTOM

	const headerTextW = Math.max(
		title ? measureBlobText(title, HEADER_TITLE_SIZE) : 0,
		description ? measureBlobText(description, HEADER_DESC_SIZE) : 0,
	)
	const totalWidth = Math.max(width, headerH ? Math.ceil(headerTextW + PAD * 2) : 0)
	const totalHeight = height + headerH
	const headerMaxW = totalWidth - PAD * 2

	const headerMarkup = headerH
		? `<g>${title ? `<text x="${PAD}" y="${titleY}" font-family="${font}" font-size="${HEADER_TITLE_SIZE}" font-weight="600" fill="${escapeXml(theme.text1)}">${escapeXml(ellipsize(title, headerMaxW, HEADER_TITLE_SIZE))}</text>` : ''}${description ? `<text x="${PAD}" y="${descY}" font-family="${font}" font-size="${HEADER_DESC_SIZE}" fill="${escapeXml(theme.text2)}">${escapeXml(ellipsize(description, headerMaxW, HEADER_DESC_SIZE))}</text>` : ''}</g>`
		: ''

	const groupMarkup = groups.map((group) => {
		const tone = palette[group.tone]
		const caption = group.caption
			? `<text x="${group.x + 16}" y="${group.y + 22}" font-family="${font}" font-size="${CAPTION_FONT}" font-style="italic" fill="${escapeXml(group.captionColor || tone.label)}">${escapeXml(ellipsize(group.caption, group.w - 32, CAPTION_FONT))}</text>`
			: ''
		return `<rect x="${group.x}" y="${group.y}" width="${group.w}" height="${group.h}" rx="${group.radius ?? 16}" fill="${escapeXml(tone.fill)}" stroke="${escapeXml(tone.border)}" stroke-width="1.4"/>${caption}`
	}).join('')

	const edgeMarkup = edges.map((edge) => {
		const color = escapeXml(palette[edge.tone].arrow)
		const opacity = (edge.opacity ?? 0.8).toFixed(2)
		const geo = pathGeometry(edge.d)
		let path = ''
		if (edge.style === 'double') {
			const x = geo.startX
			const y = geo.startY
			const end = geo.endX
			path = `<path d="M ${x} ${y - 5} L ${x + 6} ${y} L ${x} ${y + 5} M ${end - 6} ${y - 5} L ${end} ${y} L ${end - 6} ${y + 5}" fill="none" stroke="${escapeXml(palette.neutral.arrow)}" stroke-opacity="${opacity}" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>`
		}
		else {
			path = `<path d="${edge.d}" fill="none" stroke="${color}" stroke-opacity="${opacity}" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>`
			if (edge.style === 'arrow') {
				const angle = Math.atan2(geo.endY - geo.prevY, geo.endX - geo.prevX)
				const size = 6.5
				const p1 = `${(geo.endX + size * Math.cos(angle + 2.55)).toFixed(1)},${(geo.endY + size * Math.sin(angle + 2.55)).toFixed(1)}`
				const p2 = `${(geo.endX + size * Math.cos(angle - 2.55)).toFixed(1)},${(geo.endY + size * Math.sin(angle - 2.55)).toFixed(1)}`
				path += `<polygon points="${p1} ${p2} ${geo.endX},${geo.endY}" fill="${color}" fill-opacity="${opacity}"/>`
			}
		}
		const label = edge.label
			? `<text x="${geo.startX + 10}" y="${(geo.startY + geo.endY) / 2 + 4}" font-family="${font}" font-size="${DESC_FONT}" fill="${escapeXml(edge.labelColor || color)}">${escapeXml(edge.label)}</text>`
			: ''
		return path + label
	}).join('')

	const cardMarkup = cards.map((card) => {
		const tone = palette[card.tone]
		const isPastel = card.kind === 'pastel'
		const fill = isPastel ? tone.fill : paperFill
		const stroke = isPastel ? tone.border : tone.cardBorder
		const radius = isPastel ? 18 : 10
		const titleSize = isPastel ? TITLE_FONT + 1 : TITLE_FONT
		const titleY = card.descLines?.length ? card.y + 28 : (card.y + card.h / 2 + 4)
		const title = `<text x="${card.x + 16}" y="${titleY}" font-family="${font}" font-size="${titleSize}" font-weight="700" fill="${escapeXml(theme.text1)}">${escapeXml(ellipsize(card.title, card.w - 32, titleSize))}</text>`
		let desc = ''
		if (card.inlineDesc && card.desc) {
			const titleW = measureBlobText(card.title, titleSize)
			const inline = ellipsize(card.desc, card.w - 32 - titleW - 10, DESC_FONT)
			desc = `<text x="${card.x + 16 + titleW + 10}" y="${titleY}" font-family="${font}" font-size="${DESC_FONT}" fill="${escapeXml(theme.text2)}">${escapeXml(inline)}</text>`
		}
		else if (card.descLines?.length) {
			desc = card.descLines.map((line, i) =>
				`<text x="${card.x + 16}" y="${card.y + 46 + i * 16}" font-family="${font}" font-size="${DESC_FONT}" fill="${escapeXml(theme.text2)}">${escapeXml(line)}</text>`,
			).join('')
		}
		return `<g filter="url(#bd-soft-shadow)"><rect x="${card.x}" y="${card.y}" width="${card.w}" height="${card.h}" rx="${radius}" fill="${escapeXml(fill)}" stroke="${escapeXml(stroke)}" stroke-width="${isPastel ? 1.5 : 1}"/>${title}${desc}</g>`
	}).join('')

	const noteMarkup = notes.map((note) => {
		const tone = palette[note.tone]
		const lines = note.lines.map((line, i) =>
			`<text x="${note.x + 14}" y="${note.y + 24 + i * 18}" font-family="${font}" font-size="${NOTE_FONT}" fill="${escapeXml(theme.text2)}">${escapeXml(line)}</text>`,
		).join('')
		return `<g><rect x="${note.x}" y="${note.y}" width="${note.w}" height="${note.h}" rx="14" fill="${escapeXml(tone.soft)}" stroke="${escapeXml(tone.border)}" stroke-width="1.3"/>${lines}</g>`
	}).join('')

	const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${totalWidth}" height="${totalHeight}" viewBox="0 0 ${totalWidth} ${totalHeight}" role="img" aria-label="${escapeXml(ariaLabel)}">`
		+ `<defs><filter id="bd-soft-shadow" x="-10%" y="-10%" width="120%" height="130%"><feDropShadow dx="0" dy="2" stdDeviation="3" flood-color="#000000" flood-opacity="${theme.dark ? '0.18' : '0.06'}"/></filter></defs>`
		+ `<rect width="${totalWidth}" height="${totalHeight}" fill="${escapeXml(theme.bg)}"/>`
		+ `${headerMarkup}<g transform="translate(0, ${headerH})">${groupMarkup}${edgeMarkup}${cardMarkup}${noteMarkup}</g>`
		+ `</svg>`

	return { svg, width: totalWidth, height: totalHeight, nodeCount: canvas.nodeCount }
}

/** 导出用 Blob URL；独立 SVG 文件无法继承页面变量，需把字体变量展开为实际字体栈。 */
export function createBlobDiagramUrl(svg: string): string {
	const standalone = svg.replaceAll('var(--font-basic)', escapeXml(readBlobDiagramFontStack()))
	return URL.createObjectURL(new Blob([standalone], { type: 'image/svg+xml;charset=utf-8' }))
}

export function countBlobNodes(nodes: BlobNode[]): number {
	return nodes.reduce((sum, node) => sum + 1 + countBlobNodes(node.children ?? []), 0)
}
