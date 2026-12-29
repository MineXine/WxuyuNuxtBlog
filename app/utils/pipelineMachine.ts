/**
 * 交互式竖向流水线组件（复刻 innei.in 文章的 rich-block-anchor 动态组件）。
 * 纯黑白灰 + 1px 建筑式细线，支持多案例切换、逐站扫描动画与阶段/闸门带。
 */

export type PipelineTone = 'ok' | 'op' | 'warn' | 'err' | 'neutral'

export type PipelineStationState = 'ok' | 'op' | 'warn' | 'err' | 'cascade' | 'skip' | 'append'

export interface PipelineParam {
	k?: string
	v: string
	tone?: string
}

export interface PipelineCounter {
	label: string
	text: string
	filled: number
	total: number
	tone?: string
}

export interface PipelineStation {
	type: 'station'
	num: string
	name: string
	meta?: string
	detail?: string
	metric: string
	strikeMetric?: string
	weight?: number
	state: PipelineStationState
	status: string
}

export interface PipelinePhase {
	type: 'phase'
	symbol?: string
	title: string
	note?: string
	tone?: string
}

export interface PipelineGate {
	type: 'gate'
	symbol?: string
	text: string
	tag?: string
	tone?: string
	revealAfterStation?: number
}

export type PipelineItem = PipelineStation | PipelinePhase | PipelineGate

export interface PipelineCase {
	num: string
	label: string
	badge: string
	tone: string
	gaugeMain: string
	gaugeSub: string
	summary: string
	intakeRight: string
	intakeLeft: PipelineParam[]
	intakeCounter?: PipelineCounter
	items: PipelineItem[]
}

export interface PipelineConfig {
	eyebrow: string
	title: string
	footerLeft: string
	footerRight: string
	replayLabel: string
	nextLabel: string
	initialCase: number
	cases: PipelineCase[]
}

/** 渲染列表项：记录站点在流水线中的扫描序号与闸门揭示时机。 */
export interface PipelineRenderEntry {
	index: number
	kind: 'station' | 'phase' | 'gate'
	item: PipelineItem
	stationIndex?: number
	revealAt?: number
}

const STATION_STATES = new Set<PipelineStationState>(['ok', 'op', 'warn', 'err', 'cascade', 'skip', 'append'])

function isRecord(value: unknown): value is Record<string, unknown> {
	return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

function asString(value: unknown, fallback = ''): string {
	if (typeof value === 'string')
		return value
	if (typeof value === 'number' || typeof value === 'boolean')
		return String(value)
	return fallback
}

/** 组件 props 可能是对象，也可能是 MDC 传入的 JSON 字符串。 */
function parseInput(raw: unknown): Record<string, unknown> | null {
	if (isRecord(raw))
		return raw
	if (typeof raw !== 'string')
		return null
	const trimmed = raw.trim()
	if (!trimmed)
		return null
	try {
		const parsed = JSON.parse(trimmed)
		return isRecord(parsed) ? parsed : null
	}
	catch {
		return null
	}
}

/** 原文用 ‹› 占位，避免富文本/Markdown 把尖括号当标签解析；渲染时还原。 */
export function formatPipelineText(value: unknown): string {
	return String(value ?? '').replaceAll('‹', '<').replaceAll('›', '>')
}

function normalizeItems(raw: unknown): PipelineItem[] {
	if (!Array.isArray(raw))
		return []
	const items: PipelineItem[] = []

	for (const entry of raw) {
		if (!isRecord(entry))
			continue

		if (entry.type === 'phase') {
			items.push({
				type: 'phase',
				symbol: asString(entry.symbol) || undefined,
				title: asString(entry.title),
				note: asString(entry.note),
				tone: asString(entry.tone) || undefined,
			})
			continue
		}

		if (entry.type === 'gate') {
			const reveal = typeof entry.revealAfterStation === 'number' ? entry.revealAfterStation : Number(entry.revealAfterStation)
			items.push({
				type: 'gate',
				symbol: asString(entry.symbol) || undefined,
				text: asString(entry.text),
				tag: asString(entry.tag),
				tone: asString(entry.tone) || undefined,
				revealAfterStation: Number.isInteger(reveal) ? reveal : undefined,
			})
			continue
		}

		const state = asString(entry.state, 'ok') as PipelineStationState
		const weight = typeof entry.weight === 'number' ? entry.weight : undefined
		items.push({
			type: 'station',
			num: asString(entry.num),
			name: asString(entry.name),
			meta: asString(entry.meta) || undefined,
			detail: asString(entry.detail) || undefined,
			metric: asString(entry.metric),
			strikeMetric: asString(entry.strikeMetric) || undefined,
			weight: typeof weight === 'number' && weight > 0 ? weight : undefined,
			state: STATION_STATES.has(state) ? state : 'ok',
			status: asString(entry.status),
		})
	}

	return items
}

function normalizeCounter(raw: unknown): PipelineCounter | undefined {
	if (!isRecord(raw))
		return undefined
	const totalRaw = typeof raw.total === 'number' ? raw.total : Number(raw.total)
	const total = Number.isFinite(totalRaw) && totalRaw > 0 ? Math.floor(totalRaw) : 4
	const filledRaw = typeof raw.filled === 'number' ? raw.filled : Number(raw.filled)
	const filled = Number.isFinite(filledRaw) ? Math.max(0, Math.min(total, Math.floor(filledRaw))) : 0
	return {
		label: asString(raw.label) || 'COUNTER',
		text: asString(raw.text),
		filled,
		total,
		tone: asString(raw.tone) || undefined,
	}
}

function normalizeCase(raw: unknown, index: number): PipelineCase {
	const c = isRecord(raw) ? raw : {}
	const intakeLeft: PipelineParam[] = Array.isArray(c.intakeLeft)
		? c.intakeLeft.filter(isRecord).map(entry => ({
				k: asString(entry.k) || undefined,
				v: asString(entry.v),
				tone: asString(entry.tone) || undefined,
			}))
		: []

	return {
		num: asString(c.num) || String(index + 1).padStart(2, '0'),
		label: asString(c.label),
		badge: asString(c.badge),
		tone: asString(c.tone) || 'ok',
		gaugeMain: asString(c.gaugeMain),
		gaugeSub: asString(c.gaugeSub),
		summary: asString(c.summary),
		intakeRight: asString(c.intakeRight),
		intakeLeft,
		intakeCounter: normalizeCounter(c.intakeCounter),
		items: normalizeItems(c.items),
	}
}

/** 复刻原组件 parseProps：缺少 title 或 cases 为空时返回 null（展示错误占位）。 */
export function normalizePipelineConfig(raw: unknown): PipelineConfig | null {
	const input = parseInput(raw)
	if (!input)
		return null
	if (typeof input.title !== 'string' || !Array.isArray(input.cases) || input.cases.length === 0)
		return null

	const cases = input.cases.map((item, index) => normalizeCase(item, index))
	const initialRaw = typeof input.initialCase === 'number' ? input.initialCase : Number(input.initialCase)
	const initialCase = Number.isInteger(initialRaw)
		? Math.max(0, Math.min(cases.length - 1, initialRaw))
		: 0

	return {
		eyebrow: typeof input.eyebrow === 'string' ? input.eyebrow : 'PIPELINE',
		title: input.title,
		footerLeft: asString(input.footerLeft),
		footerRight: asString(input.footerRight),
		replayLabel: typeof input.replayLabel === 'string' ? input.replayLabel : '↻ 重跑扫描',
		nextLabel: typeof input.nextLabel === 'string' ? input.nextLabel : '下一案例',
		initialCase,
		cases,
	}
}

/** 生成渲染顺序：为站点编号，并计算闸门默认在它之前的最后一个站点后揭示。 */
export function buildPipelineRenderList(c: PipelineCase): PipelineRenderEntry[] {
	let stationSeen = 0
	return c.items.map((item, index) => {
		if (item.type === 'phase')
			return { index, kind: 'phase', item }
		if (item.type === 'gate') {
			const revealAt = Number.isInteger(item.revealAfterStation)
				? item.revealAfterStation as number
				: stationSeen - 1
			return { index, kind: 'gate', item, revealAt }
		}
		return { index, kind: 'station', item, stationIndex: stationSeen++ }
	})
}

/** 下一案例按钮文案（最后一项回到第 1 项）。 */
export function getPipelineNextLabel(config: PipelineConfig, activeIndex: number): string {
	const total = config.cases.length
	return activeIndex === total - 1
		? '回到第 1 项 ↺'
		: `${config.nextLabel} (${activeIndex + 2}/${total}) →`
}
