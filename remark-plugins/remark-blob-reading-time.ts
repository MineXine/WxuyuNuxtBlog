import type { Root, RootContent } from 'mdast'
import type { VFile } from 'vfile'
import getReadingTime from 'reading-time'
import { visit } from 'unist-util-visit'
import { parse as parseYaml } from 'yaml'

interface MdcComponentNode {
	type: 'containerComponent' | 'textComponent' | 'leafComponent'
	name?: string
	attributes?: Record<string, unknown>
	rawData?: string
	children?: RootContent[]
}

/** 需要把组件内绘制文本计入字数的 MDC 组件 */
const BLOB_DIAGRAM_COMPONENTS = new Set(['branch-tree', 'mind-map'])
const PIPELINE_COMPONENTS = new Set(['pipeline-machine'])

/** 会实际绘制到 SVG 的字段；忽略 tone / color / columns / heads 等结构配置 */
const VISIBLE_TEXT_KEYS = [
	'title',
	'description',
	'desc',
	'label',
	'name',
	'note',
	'group',
	'detailLabel',
	'flowDown',
	'flowUp',
]

/** pipeline-machine 实际显示的文字字段；忽略 tone/state/weight/symbol 等结构或符号 */
const PIPELINE_TEXT_KEYS = new Set([
	'eyebrow',
	'title',
	'footerLeft',
	'footerRight',
	'replayLabel',
	'nextLabel',
	'num',
	'label',
	'badge',
	'gaugeMain',
	'gaugeSub',
	'summary',
	'intakeRight',
	'k',
	'v',
	'text',
	'name',
	'meta',
	'detail',
	'metric',
	'strikeMetric',
	'status',
	'note',
	'tag',
])

function isRecord(value: unknown): value is Record<string, unknown> {
	return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

function parseObject(value: unknown): Record<string, unknown> {
	if (isRecord(value))
		return value
	if (typeof value !== 'string')
		return {}
	const trimmed = value.trim()
	if (!trimmed)
		return {}
	try {
		if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
			const json = JSON.parse(trimmed)
			return isRecord(json) ? json : {}
		}
		const parsed = parseYaml(trimmed)
		return isRecord(parsed) ? parsed : {}
	}
	catch {
		return {}
	}
}

/** 递归收集真正会显示在图上的文字，不统计 YAML 键名与结构标记。 */
function collectVisibleText(value: unknown, output: string[]): void {
	if (typeof value === 'string') {
		const trimmed = value.trim()
		if (trimmed)
			output.push(trimmed)
		return
	}
	if (Array.isArray(value)) {
		for (const item of value)
			collectVisibleText(item, output)
		return
	}
	if (!isRecord(value))
		return
	for (const key of VISIBLE_TEXT_KEYS) {
		const field = value[key]
		if (typeof field === 'string' && field.trim())
			output.push(field.trim())
	}
	for (const key of ['blob', 'nodes', 'roots', 'root', 'children']) {
		if (value[key] !== undefined)
			collectVisibleText(value[key], output)
	}
}

/** 从 MDC 组件的 rawData(YAML) 与内联属性中提取可见文本。 */
function extractBlobDiagramText(node: MdcComponentNode): string[] {
	const data = parseObject(node.rawData?.replace(/\s-+$/, ''))
	const attributes = node.attributes ?? {}
	const merged: Record<string, unknown> = { ...attributes, ...data }
	const output: string[] = []
	collectVisibleText(merged, output)
	return output
}

/** pipeline-machine 按字段名递归收集可见文本（cases / items / intakeLeft 等嵌套结构）。 */
function collectPipelineText(value: unknown, output: string[]): void {
	if (typeof value === 'string') {
		const parsed = value.trim().startsWith('{') ? parseObject(value) : null
		if (parsed)
			collectPipelineText(parsed, output)
		return
	}
	if (Array.isArray(value)) {
		for (const item of value)
			collectPipelineText(item, output)
		return
	}
	if (!isRecord(value))
		return
	for (const [key, field] of Object.entries(value)) {
		if (typeof field === 'string') {
			const trimmed = field.trim()
			if (trimmed && PIPELINE_TEXT_KEYS.has(key))
				output.push(trimmed)
			else if (trimmed.startsWith('{'))
				collectPipelineText(trimmed, output)
			continue
		}
		if (field && typeof field === 'object')
			collectPipelineText(field, output)
	}
}

function extractPipelineText(node: MdcComponentNode): string[] {
	const data = parseObject(node.rawData?.replace(/\s-+$/, ''))
	const attributes = node.attributes ?? {}
	const merged: Record<string, unknown> = { ...attributes, ...data }
	const output: string[] = []
	collectPipelineText(merged, output)
	return output
}

/**
 * 与 remark-reading-time 统计口径一致，额外把 branch-tree / mind-map
 * 组件内绘制到 SVG 的文字，以及 pipeline-machine 的可见文字计入文章字数。
 */
export default function remarkBlobReadingTime() {
	return (tree: Root, file: VFile) => {
		let text = ''
		visit(tree, ['text', 'code'], (node) => {
			text += node.value
		})
		visit(tree, ['containerComponent', 'textComponent'], (node) => {
			const mdc = node as MdcComponentNode
			if (!mdc.name)
				return
			let parts: string[] = []
			if (BLOB_DIAGRAM_COMPONENTS.has(mdc.name))
				parts = extractBlobDiagramText(mdc)
			else if (PIPELINE_COMPONENTS.has(mdc.name))
				parts = extractPipelineText(mdc)
			if (parts.length)
				text += ` ${parts.join(' ')} `
		})
		file.data.readingTime = getReadingTime(text)
	}
}
