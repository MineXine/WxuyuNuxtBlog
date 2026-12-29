<script setup lang="ts">
import type { BlobNode } from '~/utils/blobDiagram'
import { createBlobDiagramUrl } from '~/utils/blobDiagram'

const props = withDefaults(defineProps<{
	svg: string
	title?: string
	description?: string
	fallbackNodes?: BlobNode[]
	error?: string
	loading?: boolean
	label?: string
	/** 富文本块锚点 ID；缺省由标题与简介生成稳定值 */
	blockId?: string
}>(), {
	title: '结构图',
	description: '',
	fallbackNodes: () => [],
	error: '',
	loading: false,
	label: 'Blob 结构图',
	blockId: '',
})

const MIN_ZOOM = 0.15
const MAX_ZOOM = 4
const STEP = 1.2

/** 与 Innei rich-block-anchor 一致的 8 位块 ID：由内容派生，SSR/客户端稳定一致。 */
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

const resolvedBlockId = computed(() => props.blockId || makeBlockId(`${props.title}|${props.description}|${props.label}`))

const viewport = useTemplateRef<HTMLDivElement>('viewport')
const blobUrl = ref('')
const zoom = ref(1)
const offset = ref({ x: 0, y: 0 })
const naturalSize = ref({ width: 0, height: 0 })
const userAdjusted = ref(false)
const isHover = ref(false)

const pointers = new Map<number, { x: number, y: number }>()
let dragStart = { x: 0, y: 0 }
let dragOffset = { x: 0, y: 0 }
let pinchDistance = 0
let pinchZoom = 1

const canvasStyle = computed(() => ({
	width: naturalSize.value.width ? `${naturalSize.value.width}px` : undefined,
	height: naturalSize.value.height ? `${naturalSize.value.height}px` : undefined,
	transform: `translate3d(${offset.value.x}px, ${offset.value.y}px, 0) scale(${zoom.value})`,
}))

const fallbackItems = computed(() => {
	const items: { label: string, desc?: string, depth: number }[] = []
	function walk(nodes: BlobNode[], depth: number) {
		for (const node of nodes.slice(0, 60)) {
			items.push({ label: node.label, desc: node.desc, depth })
			if (items.length >= 80)
				return
			walk(node.children ?? [], depth + 1)
		}
	}
	walk(props.fallbackNodes, 0)
	return items
})

function clampZoom(value: number) {
	return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, value))
}

function zoomAround(clientX: number, clientY: number, nextZoom: number) {
	const rect = viewport.value?.getBoundingClientRect()
	if (!rect)
		return
	const target = clampZoom(nextZoom)
	const cx = clientX - rect.left
	const cy = clientY - rect.top
	const ratio = target / zoom.value
	offset.value = {
		x: cx - (cx - offset.value.x) * ratio,
		y: cy - (cy - offset.value.y) * ratio,
	}
	zoom.value = target
	userAdjusted.value = true
}

function zoomBy(factor: number) {
	const rect = viewport.value?.getBoundingClientRect()
	if (!rect) {
		zoom.value = clampZoom(zoom.value * factor)
		userAdjusted.value = true
		return
	}
	zoomAround(rect.left + rect.width / 2, rect.top + rect.height / 2, zoom.value * factor)
}

function fitToView() {
	const el = viewport.value
	const { width, height } = naturalSize.value
	if (!el || !width || !height)
		return
	const padding = 24
	const viewW = Math.max(1, el.clientWidth - padding * 2)
	const viewH = Math.max(1, el.clientHeight - padding * 2)
	const next = clampZoom(Math.min(viewW / width, viewH / height, 1.25))
	zoom.value = next
	offset.value = {
		x: (el.clientWidth - width * next) / 2,
		y: (el.clientHeight - height * next) / 2,
	}
	userAdjusted.value = false
}

function resetView() {
	fitToView()
}

function onWheel(event: WheelEvent) {
	// 仅光标悬停在组件上时接管滚轮缩放，其余情况交还页面滚动
	if (!isHover.value || !props.svg)
		return
	event.preventDefault()
	const factor = Math.exp(-event.deltaY * (event.ctrlKey ? 0.01 : 0.0015))
	zoomAround(event.clientX, event.clientY, zoom.value * factor)
}

function onPointerDown(event: PointerEvent) {
	if (event.pointerType === 'mouse' && event.button !== 0)
		return
	if (!props.svg)
		return
	try {
		viewport.value?.setPointerCapture(event.pointerId)
	}
	catch {
		// 某些浏览器在快速连点时可能拒绝捕获，忽略即可
	}
	pointers.set(event.pointerId, { x: event.clientX, y: event.clientY })
	if (pointers.size === 1) {
		dragStart = { x: event.clientX, y: event.clientY }
		dragOffset = { ...offset.value }
	}
	else if (pointers.size === 2) {
		const [a, b] = [...pointers.values()]
		pinchDistance = Math.hypot(a!.x - b!.x, a!.y - b!.y)
		pinchZoom = zoom.value
	}
}

function onPointerMove(event: PointerEvent) {
	if (!pointers.has(event.pointerId))
		return
	pointers.set(event.pointerId, { x: event.clientX, y: event.clientY })
	if (pointers.size >= 2) {
		const [a, b] = [...pointers.values()]
		const distance = Math.hypot(a!.x - b!.x, a!.y - b!.y)
		zoomAround((a!.x + b!.x) / 2, (a!.y + b!.y) / 2, pinchZoom * (distance / Math.max(1, pinchDistance)))
		return
	}
	if (pointers.size === 1) {
		offset.value = {
			x: dragOffset.x + event.clientX - dragStart.x,
			y: dragOffset.y + event.clientY - dragStart.y,
		}
		userAdjusted.value = true
	}
}

function onPointerUp(event: PointerEvent) {
	pointers.delete(event.pointerId)
	if (pointers.size === 1) {
		const [remaining] = [...pointers.values()]
		dragStart = { x: remaining!.x, y: remaining!.y }
		dragOffset = { ...offset.value }
	}
	else if (pointers.size === 0) {
		pinchDistance = 0
	}
}

watch(() => props.svg, (svg) => {
	if (!import.meta.client)
		return
	if (blobUrl.value)
		URL.revokeObjectURL(blobUrl.value)
	blobUrl.value = svg ? createBlobDiagramUrl(svg) : ''
	const match = svg.match(/<svg[^>]*\swidth="(\d+)"[^>]*\sheight="(\d+)"/)
	if (match)
		naturalSize.value = { width: Number(match[1]), height: Number(match[2]) }
	userAdjusted.value = false
	if (svg)
		nextTick(fitToView)
}, { immediate: true })

let resizeObserver: ResizeObserver | undefined
onMounted(() => {
	if (!viewport.value)
		return
	resizeObserver = new ResizeObserver(() => {
		if (!userAdjusted.value)
			fitToView()
	})
	resizeObserver.observe(viewport.value)
})

onBeforeUnmount(() => {
	resizeObserver?.disconnect()
	if (blobUrl.value)
		URL.revokeObjectURL(blobUrl.value)
})
</script>

<template>
<div class="rich-block-anchor" :data-block-id="resolvedBlockId">
	<figure class="blob-diagram">
		<div
			ref="viewport"
			class="blob-diagram-viewport"
			:class="{ 'is-draggable': Boolean(svg), 'is-hover-zoom': isHover }"
			role="region"
			aria-label="可拖动缩放的 Blob 结构图"
			tabindex="0"
			@mouseenter="isHover = true"
			@mouseleave="isHover = false"
			@wheel="onWheel"
			@pointerdown="onPointerDown"
			@pointermove="onPointerMove"
			@pointerup="onPointerUp"
			@pointercancel="onPointerUp"
		>
			<!-- 内联 SVG 继承页面 --font-basic，保证画布文字与博客正文同字体；blobUrl 仍提供导出 -->
			<div
				v-if="svg"
				class="blob-diagram-canvas"
				:style="canvasStyle"
				role="img"
				:aria-label="title || label"
				v-html="svg"
			/>
			<div v-else-if="error" class="blob-diagram-state is-error" role="alert">
				{{ error }}
			</div>
			<div v-else-if="loading" class="blob-diagram-state">
				正在加载结构图…
			</div>
			<ul v-else-if="fallbackItems.length" class="blob-diagram-fallback">
				<li
					v-for="(item, index) in fallbackItems"
					:key="index"
					:style="{ '--depth': item.depth }"
				>
					<span class="fallback-label">{{ item.label }}</span>
					<span v-if="item.desc" class="fallback-desc">{{ item.desc }}</span>
				</li>
			</ul>
			<div v-else class="blob-diagram-state">
				暂无结构数据
			</div>

			<div
				v-if="svg"
				class="blob-diagram-controls"
				@pointerdown.stop
				@wheel.stop
			>
				<button type="button" aria-label="缩小" title="缩小" @click="zoomBy(1 / STEP)">
					<Icon name="ph:magnifying-glass-minus-bold" />
				</button>
				<span class="blob-diagram-percent">{{ Math.round(zoom * 100) }}%</span>
				<button type="button" aria-label="放大" title="放大" @click="zoomBy(STEP)">
					<Icon name="ph:magnifying-glass-plus-bold" />
				</button>
				<button type="button" aria-label="适应容器" title="适应容器" @click="resetView">
					<Icon name="ph:arrow-clockwise-bold" />
				</button>
				<a
					v-if="blobUrl"
					class="blob-diagram-export"
					:href="blobUrl"
					:download="`${title || label}.svg`"
					title="导出 SVG"
				>
					<Icon name="ph:arrow-square-out-bold" />
				</a>
			</div>
		</div>
	</figure>
</div>
</template>

<style scoped>
.rich-block-anchor {
	display: block;
}

.blob-diagram {
	margin: 1.2em 0;
	background: var(--c-bg);
	font-family: var(--font-basic);
}

.blob-diagram-viewport {
	position: relative;
	overflow: hidden;
	height: clamp(320px, 56vh, 620px);
	border: 1px solid transparent;
	border-radius: 0.9em;
	background: var(--c-bg);
	transition: border-color 0.18s ease;
	touch-action: none;
	user-select: none;
}

.blob-diagram-viewport:hover,
.blob-diagram-viewport:focus-within {
	border-color: var(--c-border);
}

.blob-diagram-viewport.is-draggable {
	cursor: grab;
}

.blob-diagram-viewport.is-draggable:active {
	cursor: grabbing;
}

.blob-diagram-controls {
	display: flex;
	align-items: center;
	gap: 0.12em;
	position: absolute;
	opacity: 0;
	right: 0.75em;
	bottom: 0.75em;
	padding: 0.22em 0.3em;
	border: 1px solid var(--c-border);
	border-radius: 0.6em;
	box-shadow: 0 2px 10px rgb(0 0 0 / 8%);
	background: var(--c-bg-1);
	font-size: 0.85em;
	color: var(--c-text-2);
	transform: translateY(0.3em);
	transition: opacity 0.18s ease, transform 0.18s ease;
	pointer-events: none;
	z-index: 2;
}

.blob-diagram-viewport:hover .blob-diagram-controls,
.blob-diagram-viewport:focus-within .blob-diagram-controls {
	opacity: 1;
	transform: translateY(0);
	pointer-events: auto;
}

.blob-diagram-controls button,
.blob-diagram-export {
	display: inline-grid;
	place-items: center;
	width: 1.9em;
	height: 1.9em;
	border-radius: 0.4em;
	background: transparent;
	text-decoration: none;
	color: inherit;
	transition: background-color 0.15s ease, color 0.15s ease;
	cursor: pointer;
}

.blob-diagram-controls button:hover,
.blob-diagram-export:hover {
	background: var(--c-primary-soft);
	color: var(--c-primary);
}

.blob-diagram-controls :deep(svg) {
	width: 1.05em;
	height: 1.05em;
}

.blob-diagram-percent {
	min-width: 3.2em;
	font-size: 0.95em;
	text-align: center;
	color: var(--c-text-1);
	font-variant-numeric: tabular-nums;
}

.blob-diagram-canvas {
	max-width: none;
	transform-origin: 0 0;
	pointer-events: none;
}

.blob-diagram-canvas :deep(svg) {
	display: block;
	width: 100%;
	height: 100%;
}

.blob-diagram-state {
	display: grid;
	place-items: center;
	height: 100%;
	padding: 1.5em;
	font-size: 0.85em;
	text-align: center;
	color: var(--c-text-2);
}

.blob-diagram-state.is-error {
	color: var(--c-error, var(--c-primary));
}

.blob-diagram-fallback {
	overflow: auto;
	height: 100%;
	margin: 0;
	padding: 1em 1.2em;
	font-size: 0.85em;
	list-style: none;
}

.blob-diagram-fallback li {
	padding: 0.25em 0.5em 0.25em calc(0.5em + var(--depth, 0) * 1.2em);
	border-inline-start: 2px solid var(--c-border);
	color: var(--c-text-1);
}

.blob-diagram-fallback li + li {
	margin-top: 0.15em;
}

.fallback-label {
	font-weight: 600;
}

.fallback-desc {
	margin-inline-start: 0.5em;
	font-size: 0.9em;
	color: var(--c-text-2);
}

@media (max-width: 768px) {
	.blob-diagram-viewport {
		height: clamp(280px, 52vh, 440px);
	}
}

/* 触屏无 hover 态，缩放控件常驻；双指缩放由 pointer 事件处理 */
@media (hover: none) {
	.blob-diagram-controls {
		opacity: 1;
		transform: none;
		pointer-events: auto;
	}
}
</style>
