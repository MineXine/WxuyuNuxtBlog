<script setup lang="ts">
import type {
	PipelineCase,
	PipelineConfig,
	PipelineGate,
	PipelinePhase,
	PipelineRenderEntry,
	PipelineStation,
} from '~/utils/pipelineMachine'
import {
	buildPipelineRenderList,
	formatPipelineText,
	getPipelineNextLabel,
	normalizePipelineConfig,
} from '~/utils/pipelineMachine'

/**
 * ::pipeline-machine —— 复刻 innei.in 文章的 rich-block-anchor 交互式流水线组件。
 * 支持多案例切换、顶部 gauge、逐站扫描动画、阶段/闸门分隔带、输出摘要与底部规格栏。
 */
const props = defineProps<{
	/** 完整配置对象或 JSON 字符串（原组件 props 结构） */
	data?: unknown
	eyebrow?: unknown
	title?: unknown
	footerLeft?: unknown
	footerRight?: unknown
	replayLabel?: unknown
	nextLabel?: unknown
	initialCase?: unknown
	cases?: unknown
	/** 保留原块锚点属性：<div class="rich-block-anchor" data-block-id="..."> */
	blockId?: unknown
}>()

const MERGE_KEYS = ['eyebrow', 'title', 'footerLeft', 'footerRight', 'replayLabel', 'nextLabel', 'initialCase', 'cases'] as const

/** 生成 8 位稳定块 ID：由内容派生，SSR/客户端一致。 */
function makeBlockId(seed: string): string {
	const alphabet = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz_-'
	let hash = 0x811c9dc5
	let id = ''
	for (let i = 0; i < 8; i++) {
		for (const char of seed)
			hash = Math.imul(hash ^ char.charCodeAt(0), 0x01000193) >>> 0
		id += alphabet[hash % alphabet.length]
		hash = (hash >>> 3) ^ (hash << 29)
	}
	return id
}

const colorMode = useColorMode()
const mounted = ref(false)

/** SSR 与首帧用 light，挂载后再跟随 colorMode，避免水合属性不一致。 */
const theme = computed(() => mounted.value && colorMode.value === 'dark' ? 'dark' : 'light')

const config = computed<PipelineConfig | null>(() => {
	let base: Record<string, unknown> = {}
	const data = props.data
	if (typeof data === 'string') {
		try {
			const parsed = JSON.parse(data)
			if (parsed && typeof parsed === 'object' && !Array.isArray(parsed))
				base = parsed as Record<string, unknown>
		}
		catch {
			base = {}
		}
	}
	else if (data && typeof data === 'object' && !Array.isArray(data)) {
		base = data as Record<string, unknown>
	}

	const merged: Record<string, unknown> = { ...base }
	for (const key of MERGE_KEYS) {
		if (props[key] !== undefined)
			merged[key] = props[key]
	}
	return normalizePipelineConfig(merged)
})

const resolvedBlockId = computed(() => {
	const raw = props.blockId
	if (typeof raw === 'string' && raw.trim())
		return raw.trim()
	const next = config.value
	return makeBlockId(`${next?.title ?? ''}|${next?.eyebrow ?? ''}`)
})

const activeIndex = ref(0)
const rowStates = ref<Record<number, string>>({})
const rowStatuses = ref<Record<number, string>>({})
const gateHidden = ref<Record<number, boolean>>({})
let timers: ReturnType<typeof setTimeout>[] = []

const currentCase = computed<PipelineCase | undefined>(() => {
	const next = config.value
	if (!next)
		return undefined
	return next.cases[activeIndex.value] ?? next.cases[0]
})

const renderEntries = computed<PipelineRenderEntry[]>(() => {
	const c = currentCase.value
	return c ? buildPipelineRenderList(c) : []
})

const currentTone = computed(() => currentCase.value?.tone || 'ok')
const nextButtonText = computed(() => config.value ? getPipelineNextLabel(config.value, activeIndex.value) : '')
const counterTotal = computed(() => currentCase.value?.intakeCounter?.total ?? 0)
const counterFilled = computed(() => currentCase.value?.intakeCounter?.filled ?? 0)

function prefersReducedMotion(): boolean {
	return typeof window !== 'undefined'
		&& typeof window.matchMedia === 'function'
		&& window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

function clearTimers() {
	for (const timer of timers)
		clearTimeout(timer)
	timers = []
}

/** 复刻原 renderCase：animate 为 true 时逐站 80ms 扫描、60ms 后落定并揭示闸门。 */
function applyCase(animate: boolean) {
	clearTimers()
	const c = currentCase.value
	const entries = renderEntries.value
	if (!c) {
		rowStates.value = {}
		rowStatuses.value = {}
		gateHidden.value = {}
		return
	}

	const shouldAnimate = animate && !prefersReducedMotion()
	const states: Record<number, string> = {}
	const statuses: Record<number, string> = {}
	const hidden: Record<number, boolean> = {}
	const stations: { index: number, item: PipelineStation }[] = []
	const gates: { index: number, revealAt: number }[] = []

	for (const entry of entries) {
		if (entry.kind === 'station') {
			const item = entry.item as PipelineStation
			const stationIndex = entry.stationIndex ?? 0
			states[stationIndex] = shouldAnimate ? 'idle' : item.state
			statuses[stationIndex] = shouldAnimate ? '等待' : formatPipelineText(item.status)
			stations.push({ index: stationIndex, item })
		}
		else if (entry.kind === 'gate') {
			hidden[entry.index] = shouldAnimate
			gates.push({ index: entry.index, revealAt: entry.revealAt ?? -1 })
		}
	}

	rowStates.value = states
	rowStatuses.value = statuses
	gateHidden.value = hidden
	if (!shouldAnimate)
		return

	for (const station of stations) {
		const scanAt = station.index * 80
		const settleAt = scanAt + 60
		timers.push(setTimeout(() => {
			rowStates.value = { ...rowStates.value, [station.index]: 'scanning' }
			rowStatuses.value = { ...rowStatuses.value, [station.index]: '校验中' }
		}, scanAt))
		timers.push(setTimeout(() => {
			rowStates.value = { ...rowStates.value, [station.index]: station.item.state }
			rowStatuses.value = { ...rowStatuses.value, [station.index]: formatPipelineText(station.item.status) }
			for (const gate of gates) {
				if (gate.revealAt === station.index)
					gateHidden.value = { ...gateHidden.value, [gate.index]: false }
			}
		}, settleAt))
	}
}

watch(config, (next) => {
	activeIndex.value = next ? next.initialCase : 0
	applyCase(false)
}, { immediate: true })

function selectCase(index: number) {
	if (!config.value)
		return
	activeIndex.value = index
	applyCase(true)
}

function replay() {
	if (!config.value)
		return
	applyCase(true)
}

function nextCase() {
	const total = config.value?.cases.length ?? 0
	if (!total)
		return
	activeIndex.value = (activeIndex.value + 1) % total
	applyCase(true)
}

function stationState(entry: PipelineRenderEntry): string {
	if (entry.kind !== 'station')
		return 'ok'
	const item = entry.item as PipelineStation
	return rowStates.value[entry.stationIndex ?? 0] ?? item.state
}

function stationStatus(entry: PipelineRenderEntry): string {
	if (entry.kind !== 'station')
		return ''
	const item = entry.item as PipelineStation
	return rowStatuses.value[entry.stationIndex ?? 0] ?? formatPipelineText(item.status)
}

function meterWidth(station: PipelineStation): string | undefined {
	if (typeof station.weight !== 'number' || station.weight <= 0)
		return undefined
	return `${Math.max(4, Math.min(100, Math.round(station.weight)))}%`
}

function bandSymbol(entry: PipelineRenderEntry): string {
	if (entry.kind === 'station')
		return ''
	if (entry.item.symbol)
		return entry.item.symbol
	return entry.kind === 'gate' ? '×' : '↓'
}

function bandTone(entry: PipelineRenderEntry): string | undefined {
	return entry.kind === 'station' ? undefined : entry.item.tone || undefined
}

function gateOf(entry: PipelineRenderEntry): PipelineGate {
	return entry.item as PipelineGate
}

function phaseOf(entry: PipelineRenderEntry): PipelinePhase {
	return entry.item as PipelinePhase
}

function stationOf(entry: PipelineRenderEntry): PipelineStation {
	return entry.item as PipelineStation
}

function counterTickClass(step: number): string | undefined {
	if (step > counterFilled.value)
		return undefined
	return currentCase.value?.intakeCounter?.tone === 'op' ? 'is-op' : 'is-ok'
}

onMounted(() => {
	mounted.value = true
})

onBeforeUnmount(clearTimers)
</script>

<template>
<div class="rich-block-anchor" :data-block-id="resolvedBlockId">
	<section
		class="vp-widget"
		:data-theme="theme"
		:aria-label="config?.title"
	>
		<template v-if="config && currentCase">
			<header class="vp-head">
				<div class="vp-head-left">
					<div class="vp-eyebrow">
						<span class="vp-dot-eyebrow" :data-tone="currentTone" />
						<span>{{ formatPipelineText(config.eyebrow) }}</span>
					</div>
					<h3 class="vp-title">
						{{ formatPipelineText(config.title) }}
					</h3>
				</div>
				<div class="vp-gauge">
					<span class="vp-gauge-main" :data-tone="currentTone">{{ formatPipelineText(currentCase.gaugeMain) }}</span>
					<span class="vp-gauge-sub">{{ formatPipelineText(currentCase.gaugeSub) }}</span>
				</div>
			</header>

			<div
				class="vp-cases"
				role="group"
				aria-label="选择场景"
				:style="{ '--vp-cols': String(Math.min(5, config.cases.length)) }"
			>
				<button
					v-for="(item, idx) in config.cases"
					:key="idx"
					class="vp-case"
					type="button"
					:data-tone="item.tone || 'ok'"
					:aria-pressed="String(idx === activeIndex)"
					@click="selectCase(idx)"
				>
					<span class="vp-case-top">
						<span>{{ item.num || String(idx + 1).padStart(2, '0') }}</span>
						<span class="vp-case-badge" :data-tone="item.tone || 'ok'">{{ formatPipelineText(item.badge) }}</span>
					</span>
					<span class="vp-case-name">{{ formatPipelineText(item.label) }}</span>
				</button>
			</div>

			<div class="vp-intake">
				<div class="vp-intake-left">
					<span
						v-if="currentCase.intakeCounter"
						class="vp-param"
						:data-tone="currentCase.intakeCounter.tone || undefined"
					>
						<span class="vp-param-k">{{ formatPipelineText(currentCase.intakeCounter.label || 'COUNTER') }}</span>
						<span class="vp-ticks" aria-hidden="true">
							<span
								v-for="step in counterTotal"
								:key="step"
								class="vp-tick"
								:class="counterTickClass(step)"
							/>
						</span>
						<span class="vp-param-v">{{ formatPipelineText(currentCase.intakeCounter.text || `${counterFilled} / ${counterTotal}`) }}</span>
					</span>
					<span
						v-for="(param, idx) in currentCase.intakeLeft"
						:key="idx"
						class="vp-param"
						:data-tone="param.tone || undefined"
					>
						<span v-if="param.k" class="vp-param-k">{{ formatPipelineText(param.k) }}</span>
						<span class="vp-param-v">{{ formatPipelineText(param.v) }}</span>
					</span>
				</div>
				<span>{{ formatPipelineText(currentCase.intakeRight) }}</span>
			</div>

			<div class="vp-conveyor">
				<template v-for="entry in renderEntries" :key="entry.index">
					<div
						v-if="entry.kind === 'phase' || entry.kind === 'gate'"
						class="vp-band"
						:class="{ 'is-hidden': entry.kind === 'gate' && gateHidden[entry.index] }"
						:data-kind="entry.kind"
						:data-tone="bandTone(entry)"
					>
						<div class="vp-band-rail">
							{{ formatPipelineText(bandSymbol(entry)) }}
						</div>
						<div class="vp-band-body">
							<template v-if="entry.kind === 'gate'">
								<span class="vp-band-title">{{ formatPipelineText(gateOf(entry).text) }}</span>
								<span class="vp-band-tag">{{ formatPipelineText(gateOf(entry).tag) }}</span>
							</template>
							<template v-else>
								<span class="vp-band-title">{{ formatPipelineText(phaseOf(entry).title) }}</span>
								<span class="vp-band-tag">{{ formatPipelineText(phaseOf(entry).note) }}</span>
							</template>
						</div>
					</div>

					<div v-else class="vp-row" :data-state="stationState(entry)">
						<div class="vp-rail-col">
							<span class="vp-rail-seg is-top" />
							<span class="vp-rail-seg is-bot" />
							<span class="vp-node">{{ formatPipelineText(stationOf(entry).num || String((entry.stationIndex ?? 0) + 1).padStart(2, '0')) }}</span>
						</div>
						<div class="vp-body-col">
							<div class="vp-row-head">
								<span class="vp-name">{{ formatPipelineText(stationOf(entry).name) }}</span>
								<span v-if="stationOf(entry).meta" class="vp-meta">{{ formatPipelineText(stationOf(entry).meta) }}</span>
							</div>
							<div v-if="stationOf(entry).detail" class="vp-detail">
								{{ formatPipelineText(stationOf(entry).detail) }}
							</div>
							<span
								v-if="meterWidth(stationOf(entry))"
								class="vp-meter"
								:style="{ width: meterWidth(stationOf(entry)) }"
							/>
						</div>
						<div class="vp-stat-col">
							<span class="vp-metric-line">
								<span v-if="stationOf(entry).strikeMetric" class="vp-metric-strike">
									{{ formatPipelineText(stationOf(entry).strikeMetric) }}
								</span>
								<span class="vp-metric">{{ formatPipelineText(stationOf(entry).metric) }}</span>
							</span>
							<span class="vp-status">
								<span class="vp-sdot" />
								<span>{{ stationStatus(entry) }}</span>
							</span>
						</div>
					</div>
				</template>
			</div>

			<div class="vp-out">
				<div class="vp-summary">
					{{ formatPipelineText(currentCase.summary) }}
				</div>
				<div class="vp-actions">
					<button class="vp-btn" type="button" @click="replay">
						{{ formatPipelineText(config.replayLabel) }}
					</button>
					<button class="vp-btn is-primary" type="button" @click="nextCase">
						{{ nextButtonText }}
					</button>
				</div>
			</div>

			<div v-if="config.footerLeft || config.footerRight" class="vp-foot">
				<span>{{ formatPipelineText(config.footerLeft) }}</span>
				<span>{{ formatPipelineText(config.footerRight) }}</span>
			</div>
		</template>

		<div v-else class="vp-error">
			Invalid props — expected { title, cases: [...] }.
		</div>
	</section>
</div>
</template>

<style lang="scss" scoped>
.rich-block-anchor {
	display: block;
}

.vp-widget,
.vp-widget *,
.vp-widget *::before,
.vp-widget *::after {
	box-sizing: border-box;
}

.vp-widget {
	--v-bg: #ffffff;
	--v-bg-subtle: #fafafa;
	--v-fg: #0a0a0a;
	--v-fg-2: #666666;
	--v-fg-3: #999999;
	--v-border: #eaeaea;
	--v-border-strong: #d4d4d4;
	--v-ok: #16a34a;
	--v-op: #0070f3;
	--v-warn: #d97706;
	--v-err: #e5484d;
	--v-inv-bg: #0a0a0a;
	--v-inv-fg: #ffffff;
	--v-mono: var(--font-monospace);

	overflow: hidden;
	container-type: inline-size;
	border: 1px solid var(--v-border);
	border-radius: 6px;
	background: var(--v-bg);
	font-family: var(--font-basic);
	font-size: 14px;
	line-height: 1.4;
	color: var(--v-fg);
	text-align: left;

	&[data-theme='dark'] {
		--v-bg: #000000;
		--v-bg-subtle: #0a0a0a;
		--v-fg: #ededed;
		--v-fg-2: #888888;
		--v-fg-3: #555555;
		--v-border: #262626;
		--v-border-strong: #3a3a3a;
		--v-ok: #46a758;
		--v-op: #3291ff;
		--v-warn: #f5a623;
		--v-err: #ff6166;
		--v-inv-bg: #ededed;
		--v-inv-fg: #000000;
	}
}

/* Header */
.vp-head {
	display: flex;
	flex-wrap: wrap;
	align-items: flex-end;
	justify-content: space-between;
	gap: 16px;
	padding: 18px 20px 16px;
	border-bottom: 1px solid var(--v-border);
}

.vp-head-left {
	display: flex;
	flex: 1 1 260px;
	flex-direction: column;
	gap: 5px;
	min-width: 0;
}

.vp-eyebrow {
	display: inline-flex;
	align-items: center;
	gap: 6px;
	font-family: var(--v-mono);
	font-size: 11px;
	font-weight: 500;
	letter-spacing: 0.06em;
	text-transform: uppercase;
	color: var(--v-fg-2);
}

.vp-dot-eyebrow {
	display: inline-block;
	flex-shrink: 0;
	width: 6px;
	height: 6px;
	border-radius: 50%;
	background: var(--v-ok);

	&[data-tone='op'] {
		background: var(--v-op);
	}

	&[data-tone='warn'] {
		background: var(--v-warn);
	}

	&[data-tone='err'] {
		background: var(--v-err);
	}

	&[data-tone='neutral'] {
		background: var(--v-fg-2);
	}
}

.vp-title {
	margin: 0;
	font-size: 15px;
	font-weight: 600;
	letter-spacing: -0.015em;
	line-height: 1.4;
	color: var(--v-fg);
}

.vp-gauge {
	display: flex;
	flex-shrink: 0;
	flex-direction: column;
	align-items: flex-end;
	gap: 2px;
	font-variant-numeric: tabular-nums;
}

.vp-gauge-main {
	font-family: var(--v-mono);
	font-size: 24px;
	font-weight: 600;
	letter-spacing: -0.03em;
	line-height: 1.05;
	color: var(--v-ok);

	&[data-tone='op'] {
		color: var(--v-op);
	}

	&[data-tone='warn'] {
		color: var(--v-warn);
	}

	&[data-tone='err'] {
		color: var(--v-err);
	}

	&[data-tone='neutral'] {
		color: var(--v-fg);
	}
}

.vp-gauge-sub {
	font-family: var(--v-mono);
	font-size: 11px;
	color: var(--v-fg-2);
}

/* Flush linear case tabs */
.vp-cases {
	display: grid;
	grid-template-columns: repeat(var(--vp-cols, 4), minmax(0, 1fr));
	border-bottom: 1px solid var(--v-border);
	background: var(--v-bg-subtle);
}

.vp-case {
	position: relative;
	display: flex;
	flex-direction: column;
	align-items: stretch;
	gap: 3px;
	min-width: 0;
	padding: 10px 12px 11px;
	border: 0;
	border-right: 1px solid var(--v-border);
	background: transparent;
	font: inherit;
	color: var(--v-fg-2);
	text-align: left;
	cursor: pointer;
	user-select: none;
	appearance: none;
	transition: background-color 140ms ease, color 140ms ease;

	&::after {
		position: absolute;
		right: 0;
		bottom: -1px;
		left: 0;
		height: 2px;
		background: transparent;
		content: '';
		transition: background-color 140ms ease;
	}

	&:last-child {
		border-right: 0;
	}

	&:hover {
		background: var(--v-bg);
		color: var(--v-fg);
	}

	&[aria-pressed='true'] {
		background: var(--v-bg);
		color: var(--v-fg);

		&::after {
			background: var(--v-fg);
		}

		&[data-tone='ok']::after {
			background: var(--v-ok);
		}

		&[data-tone='op']::after {
			background: var(--v-op);
		}

		&[data-tone='warn']::after {
			background: var(--v-warn);
		}

		&[data-tone='err']::after {
			background: var(--v-err);
		}

		.vp-case-top {
			color: var(--v-fg-2);
		}
	}

	&:focus-visible {
		outline: 2px solid var(--v-fg);
		outline-offset: -2px;
	}
}

.vp-case-top {
	display: flex;
	align-items: center;
	justify-content: space-between;
	gap: 4px;
	font-family: var(--v-mono);
	font-size: 10px;
	color: var(--v-fg-3);
}

.vp-case-badge {
	font-weight: 600;

	&[data-tone='ok'] {
		color: var(--v-ok);
	}

	&[data-tone='op'] {
		color: var(--v-op);
	}

	&[data-tone='warn'] {
		color: var(--v-warn);
	}

	&[data-tone='err'] {
		color: var(--v-err);
	}
}

.vp-case-name {
	overflow: hidden;
	font-size: 12px;
	font-weight: 500;
	line-height: 1.3;
	color: inherit;
	text-overflow: ellipsis;
	white-space: nowrap;
}

/* Machine intake bar */
.vp-intake {
	display: flex;
	flex-wrap: wrap;
	align-items: center;
	justify-content: space-between;
	gap: 10px;
	padding: 9px 20px;
	border-bottom: 1px solid var(--v-border);
	background: var(--v-bg-subtle);
	font-family: var(--v-mono);
	font-size: 11px;
	color: var(--v-fg-2);
}

.vp-intake-left {
	display: flex;
	flex-wrap: wrap;
	align-items: center;
	gap: 14px;
	min-width: 0;
}

.vp-param {
	display: inline-flex;
	align-items: center;
	gap: 6px;

	&[data-tone='err'] .vp-param-v {
		font-weight: 600;
		color: var(--v-err);
	}

	&[data-tone='op'] .vp-param-v {
		font-weight: 600;
		color: var(--v-op);
	}

	&[data-tone='warn'] .vp-param-v {
		font-weight: 600;
		color: var(--v-warn);
	}
}

.vp-param-k {
	color: var(--v-fg-3);
}

.vp-param-v {
	font-weight: 500;
	color: var(--v-fg);
}

.vp-ticks {
	display: inline-flex;
	align-items: center;
	gap: 4px;
}

.vp-tick {
	display: inline-block;
	width: 11px;
	height: 11px;
	border: 1px solid var(--v-border-strong);
	border-radius: 2px;

	&.is-ok {
		border-color: var(--v-ok);
		background: var(--v-ok);
	}

	&.is-op {
		border-color: var(--v-op);
		background: var(--v-op);
	}
}

/* Vertical conveyor */
.vp-conveyor {
	display: flex;
	flex-direction: column;
	background: var(--v-bg);
}

/* Phase / Gate full-bleed divider */
.vp-band {
	display: grid;
	grid-template-columns: 46px minmax(0, 1fr);
	align-items: center;
	min-height: 28px;
	border-bottom: 1px solid var(--v-border);
	background: var(--v-bg-subtle);
	font-family: var(--v-mono);
	font-size: 10.5px;
	color: var(--v-fg-2);
	transition: opacity 160ms ease;

	&.is-hidden {
		opacity: 0;
	}

	&[data-kind='gate'][data-tone='err'] {
		margin-top: -1px;
		border-top: 1px solid var(--v-err);
		border-bottom: 1px solid var(--v-err);
		color: var(--v-err);
	}

	&[data-kind='gate'][data-tone='ok'] {
		margin-top: -1px;
		border-top: 1px solid var(--v-ok);
		border-bottom: 1px solid var(--v-border);
		color: var(--v-ok);
	}

	&[data-kind='gate'][data-tone='warn'] {
		margin-top: -1px;
		border-top: 1px solid var(--v-warn);
		border-bottom: 1px solid var(--v-warn);
		color: var(--v-warn);
	}

	&[data-kind='phase'] .vp-band-tag {
		font-weight: 400;
		color: var(--v-fg-3);
	}
}

.vp-band-rail {
	display: flex;
	align-items: center;
	justify-content: center;
	height: 100%;
	border-right: 1px solid var(--v-border);
	font-weight: 700;
}

.vp-band-body {
	display: flex;
	flex-wrap: wrap;
	align-items: center;
	justify-content: space-between;
	gap: 10px;
	padding: 5px 16px;
}

.vp-band-title {
	font-weight: 600;
	letter-spacing: 0.04em;
}

.vp-band-tag {
	font-size: 10px;
	font-weight: 700;
	letter-spacing: 0.05em;
}

/* Station row */
.vp-row {
	position: relative;
	display: grid;
	grid-template-columns: 46px minmax(0, 1fr) 148px;
	align-items: stretch;
	border-bottom: 1px solid var(--v-border);
	background: var(--v-bg);
	transition: opacity 150ms ease;

	&:last-child {
		border-bottom: 0;
	}

	&::before {
		position: absolute;
		top: 0;
		bottom: 0;
		left: 0;
		width: 2px;
		background: transparent;
		content: '';
		transition: background-color 140ms ease;
	}

	&[data-state='idle'] {
		opacity: 0.4;
	}

	&[data-state='scanning']::before {
		background: var(--v-fg);
	}

	&[data-state='ok']::before {
		background: var(--v-ok);
	}

	&[data-state='op']::before {
		background: var(--v-op);
	}

	&[data-state='warn']::before {
		background: var(--v-warn);
	}

	&[data-state='err']::before {
		background: var(--v-err);
	}
}

/* Rail col */
.vp-rail-col {
	position: relative;
	display: flex;
	flex-direction: column;
	align-items: center;
	justify-content: center;
	border-right: 1px solid var(--v-border);
}

.vp-rail-seg {
	position: absolute;
	left: 50%;
	width: 1px;
	background: var(--v-border-strong);
	transform: translateX(-0.5px);

	&.is-top {
		top: 0;
		bottom: 50%;
	}

	&.is-bot {
		top: 50%;
		bottom: 0;
	}
}

.vp-row:first-child .vp-rail-seg.is-top {
	display: none;
}

.vp-row:last-child .vp-rail-seg.is-bot {
	display: none;
}

.vp-row[data-state='ok'] .vp-rail-seg {
	width: 2px;
	background: var(--v-ok);
	transform: translateX(-1px);
}

.vp-row[data-state='op'] .vp-rail-seg {
	width: 2px;
	background: var(--v-op);
	transform: translateX(-1px);
}

.vp-row[data-state='err'] .vp-rail-seg.is-bot,
.vp-row[data-state='cascade'] .vp-rail-seg {
	background: repeating-linear-gradient(to bottom, var(--v-err) 0 3px, transparent 3px 6px);
}

.vp-row[data-state='skip'] .vp-rail-seg {
	background: repeating-linear-gradient(to bottom, var(--v-border-strong) 0 3px, transparent 3px 6px);
}

.vp-node {
	position: relative;
	z-index: 1;
	display: flex;
	align-items: center;
	justify-content: center;
	width: 22px;
	height: 22px;
	border: 1px solid var(--v-border-strong);
	border-radius: 50%;
	background: var(--v-bg);
	font-family: var(--v-mono);
	font-size: 10px;
	font-weight: 600;
	color: var(--v-fg-3);
	transition: border-color 140ms ease, background-color 140ms ease, color 140ms ease;
}

.vp-row[data-state='scanning'] .vp-node {
	border-color: var(--v-fg);
	background: var(--v-inv-bg);
	color: var(--v-inv-fg);
}

.vp-row[data-state='ok'] .vp-node {
	border-color: var(--v-ok);
	background: var(--v-ok);
	color: #ffffff;
}

.vp-row[data-state='op'] .vp-node {
	border-color: var(--v-op);
	background: var(--v-op);
	color: #ffffff;
}

.vp-row[data-state='warn'] .vp-node {
	border-color: var(--v-warn);
	background: var(--v-warn);
	color: #ffffff;
}

.vp-row[data-state='err'] .vp-node {
	border-color: var(--v-err);
	background: var(--v-err);
	color: #ffffff;
}

.vp-row[data-state='cascade'] .vp-node {
	border-color: var(--v-err);
	background: var(--v-bg);
	color: var(--v-err);
}

.vp-row[data-state='append'] .vp-node {
	border-color: var(--v-fg);
	background: var(--v-bg);
	color: var(--v-fg);
}

/* Body col */
.vp-body-col {
	position: relative;
	display: flex;
	flex-direction: column;
	gap: 4px;
	min-width: 0;
	padding: 11px 16px 12px;
}

.vp-row-head {
	display: flex;
	flex-wrap: wrap;
	align-items: baseline;
	gap: 8px;
}

.vp-name {
	font-size: 13px;
	font-weight: 600;
	letter-spacing: -0.01em;
	color: var(--v-fg);
}

.vp-row[data-state='cascade'] .vp-name,
.vp-row[data-state='skip'] .vp-name {
	font-weight: 500;
	color: var(--v-fg-3);
}

.vp-meta {
	font-family: var(--v-mono);
	font-size: 10.5px;
	color: var(--v-fg-3);
}

.vp-detail {
	font-family: var(--v-mono);
	font-size: 11.5px;
	line-height: 1.5;
	color: var(--v-fg-2);
	word-break: break-word;
}

.vp-row[data-state='err'] .vp-detail {
	font-weight: 500;
	color: var(--v-err);
}

.vp-row[data-state='op'] .vp-detail {
	font-weight: 500;
	color: var(--v-op);
}

.vp-row[data-state='warn'] .vp-detail {
	font-weight: 500;
	color: var(--v-warn);
}

.vp-row[data-state='append'] .vp-detail {
	color: var(--v-fg);
}

.vp-row[data-state='cascade'] .vp-detail,
.vp-row[data-state='skip'] .vp-detail {
	color: var(--v-fg-3);
}

/* Bottom 2px proportional meter */
.vp-meter {
	position: absolute;
	bottom: 0;
	left: 0;
	height: 2px;
	background: transparent;
	transition: width 220ms ease, background-color 150ms ease;
}

.vp-row[data-state='ok'] .vp-meter {
	background: var(--v-ok);
}

.vp-row[data-state='op'] .vp-meter {
	background: var(--v-op);
}

.vp-row[data-state='warn'] .vp-meter {
	background: var(--v-warn);
}

.vp-row[data-state='err'] .vp-meter {
	background: var(--v-err);
}

.vp-row[data-state='cascade'] .vp-meter {
	background: var(--v-border);
}

.vp-row[data-state='append'] .vp-meter {
	background: var(--v-fg);
}

/* Telemetry col */
.vp-stat-col {
	display: flex;
	flex-direction: column;
	align-items: flex-end;
	justify-content: center;
	gap: 4px;
	padding: 11px 16px;
	border-left: 1px solid var(--v-border);
	font-family: var(--v-mono);
	font-variant-numeric: tabular-nums;
	white-space: nowrap;
}

.vp-metric-line {
	display: inline-flex;
	align-items: baseline;
	gap: 6px;
	font-size: 11.5px;
}

.vp-metric-strike {
	font-size: 10.5px;
	color: var(--v-fg-3);
	text-decoration: line-through;
}

.vp-metric {
	font-weight: 500;
	color: var(--v-fg);
}

.vp-row[data-state='cascade'] .vp-metric {
	font-weight: 400;
	color: var(--v-fg-3);
	text-decoration: line-through;
}

.vp-row[data-state='skip'] .vp-metric {
	font-weight: 400;
	color: var(--v-fg-3);
}

.vp-status {
	display: inline-flex;
	align-items: center;
	gap: 5px;
	font-size: 10.5px;
	font-weight: 500;
	color: var(--v-fg-3);
}

.vp-sdot {
	flex-shrink: 0;
	width: 6px;
	height: 6px;
	border-radius: 50%;
	background: var(--v-border-strong);
}

.vp-row[data-state='scanning'] .vp-status {
	color: var(--v-fg);
}

.vp-row[data-state='scanning'] .vp-sdot {
	background: var(--v-fg);
}

.vp-row[data-state='ok'] .vp-status {
	color: var(--v-ok);
}

.vp-row[data-state='ok'] .vp-sdot {
	background: var(--v-ok);
}

.vp-row[data-state='op'] .vp-status,
.vp-row[data-state='warn'] .vp-status,
.vp-row[data-state='err'] .vp-status {
	padding: 1.5px 6px;
	border-radius: 3px;
	font-weight: 600;
	color: #ffffff;
}

.vp-row[data-state='op'] .vp-status {
	background: var(--v-op);
}

.vp-row[data-state='warn'] .vp-status {
	background: var(--v-warn);
}

.vp-row[data-state='err'] .vp-status {
	background: var(--v-err);
}

.vp-row[data-state='op'] .vp-sdot,
.vp-row[data-state='warn'] .vp-sdot,
.vp-row[data-state='err'] .vp-sdot {
	display: none;
}

.vp-row[data-state='cascade'] .vp-status {
	color: var(--v-err);
}

.vp-row[data-state='cascade'] .vp-sdot {
	border: 1px solid var(--v-err);
	background: transparent;
}

.vp-row[data-state='append'] .vp-status {
	color: var(--v-fg);
}

.vp-row[data-state='append'] .vp-sdot {
	border: 1.5px solid var(--v-fg);
	background: transparent;
}

.vp-row[data-state='skip'] .vp-sdot {
	border: 1px solid var(--v-border-strong);
	background: transparent;
}

/* Output bar */
.vp-out {
	display: flex;
	flex-wrap: wrap;
	align-items: center;
	justify-content: space-between;
	gap: 14px;
	padding: 14px 20px;
	border-top: 1px solid var(--v-border);
	background: var(--v-bg-subtle);
}

.vp-summary {
	flex: 1 1 260px;
	font-size: 12.5px;
	line-height: 1.55;
	color: var(--v-fg-2);
}

.vp-actions {
	display: flex;
	flex-shrink: 0;
	align-items: center;
	gap: 8px;
}

.vp-btn {
	display: inline-flex;
	align-items: center;
	justify-content: center;
	gap: 5px;
	min-height: 32px;
	padding: 0 12px;
	border: 1px solid var(--v-border-strong);
	border-radius: 5px;
	background: var(--v-bg);
	font: inherit;
	font-size: 12px;
	font-weight: 500;
	color: var(--v-fg);
	white-space: nowrap;
	cursor: pointer;
	appearance: none;
	transition: border-color 140ms ease, background-color 140ms ease;

	&:hover {
		border-color: var(--v-fg);
	}

	&:active {
		transform: translateY(1px);
	}

	&:focus-visible {
		outline: 2px solid var(--v-fg);
		outline-offset: 2px;
	}

	&.is-primary {
		border-color: var(--v-inv-bg);
		background: var(--v-inv-bg);
		color: var(--v-inv-fg);

		&:hover {
			opacity: 0.86;
		}
	}
}

/* Footer spec */
.vp-foot {
	display: flex;
	flex-wrap: wrap;
	align-items: center;
	justify-content: space-between;
	gap: 8px;
	padding: 9px 20px;
	border-top: 1px solid var(--v-border);
	background: var(--v-bg);
	font-family: var(--v-mono);
	font-size: 11px;
	font-variant-numeric: tabular-nums;
	color: var(--v-fg-3);
}

.vp-error {
	padding: 20px;
	font-size: 13px;
	color: var(--v-fg-2);
}

@container (max-width: 520px) {
	.vp-head {
		padding: 14px 14px 12px;
	}

	.vp-gauge {
		align-items: flex-start;
	}

	.vp-cases {
		grid-template-columns: repeat(2, minmax(0, 1fr));
	}

	.vp-case {
		padding: 9px 11px;
		border-bottom: 1px solid var(--v-border);

		&:nth-child(2n) {
			border-right: 0;
		}

		&:last-child:nth-child(odd) {
			grid-column: 1 / -1;
			border-right: 0;
			border-bottom: 0;
		}

		&:nth-last-child(-n + 2) {
			border-bottom: 0;
		}
	}

	.vp-intake {
		padding: 8px 14px;
	}

	.vp-band {
		grid-template-columns: 36px minmax(0, 1fr);
	}

	.vp-row {
		grid-template-columns: 36px minmax(0, 1fr);
	}

	.vp-rail-col {
		grid-row: 1 / span 2;
	}

	.vp-body-col {
		padding: 10px 12px 8px;
	}

	.vp-stat-col {
		grid-column: 2;
		flex-direction: row;
		align-items: center;
		justify-content: space-between;
		padding: 6px 12px 9px;
		border-top: 1px dashed var(--v-border);
		border-left: 0;
	}

	.vp-out {
		padding: 12px 14px;
	}

	.vp-foot {
		padding: 8px 14px;
	}
}

@media (prefers-reduced-motion: reduce) {
	.vp-node,
	.vp-row,
	.vp-meter,
	.vp-case,
	.vp-btn,
	.vp-band {
		transition: none;
	}
}
</style>
