/** 大模型 Token 统计的数据源配置与归一化工具。 */

export type TokenPlatform = 'workbuddy' | 'trae' | 'custom'

export interface TokenApiConfig {
	id: string
	name: string
	platform: TokenPlatform
	url: string
	/** 可选 Bearer Token，仅保存在浏览器本地 */
	token: string
	/** 可选：直接粘贴 JSON 内容作为数据源，优先于 url */
	inlineJson: string
	enabled: boolean
}

export interface ModelTokenUsage {
	model: string
	platform: TokenPlatform
	source: string
	input: number
	output: number
	cacheRead: number
	total: number
	requests: number
}

export interface TokenSourceResult {
	id: string
	name: string
	platform: TokenPlatform
	total: number
	error?: string
}

export interface TokenChartsSummary {
	total: number
	input: number
	output: number
	cacheRead: number
	requests: number
	models: ModelTokenUsage[]
	sources: TokenSourceResult[]
}

export const TOKEN_PLATFORM_LABEL: Record<TokenPlatform, string> = {
	workbuddy: 'WorkBuddy',
	trae: 'Trae',
	custom: '自定义',
}

export function createTokenApiConfig(platform: TokenPlatform = 'custom'): TokenApiConfig {
	const labels: Record<TokenPlatform, string> = {
		workbuddy: 'WorkBuddy 用量',
		trae: 'Trae 用量',
		custom: '自定义 API',
	}
	return {
		id: `api-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
		name: labels[platform],
		platform,
		url: '',
		token: '',
		inlineJson: '',
		enabled: true,
	}
}

const MODEL_KEYS = ['model', 'modelName', 'model_name', 'modelId', 'model_id', 'modelKey', 'model_key']
const TOTAL_KEYS = ['total_tokens', 'totalTokens', 'total', 'tokens', 'tokenTotal', 'token_total', 'sum']
const INPUT_KEYS = ['input_tokens', 'inputTokens', 'prompt_tokens', 'promptTokens', 'input', 'prompt']
const OUTPUT_KEYS = ['output_tokens', 'outputTokens', 'completion_tokens', 'completionTokens', 'output', 'completion']
const CACHE_READ_KEYS = ['cache_read_input_tokens', 'cacheReadInputTokens', 'cached_tokens', 'cachedTokens', 'cacheRead', 'cache_read']
const REQUEST_KEYS = ['requests', 'requestCount', 'request_count', 'count', 'calls', 'callCount']

type JsonObject = Record<string, unknown>

function isObject(value: unknown): value is JsonObject {
	return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function pickNumber(obj: JsonObject, keys: string[]): number | undefined {
	for (const key of keys) {
		const value = obj[key]
		if (typeof value === 'number' && Number.isFinite(value))
			return value
		if (typeof value === 'string' && value.trim() !== '' && Number.isFinite(Number(value)))
			return Number(value)
	}
	return undefined
}

function pickString(obj: JsonObject, keys: string[]): string | undefined {
	for (const key of keys) {
		const value = obj[key]
		if (typeof value === 'string' && value.trim())
			return value.trim()
	}
	return undefined
}

function readTokenFields(obj: JsonObject) {
	const input = pickNumber(obj, INPUT_KEYS) ?? 0
	const output = pickNumber(obj, OUTPUT_KEYS) ?? 0
	const cacheRead = pickNumber(obj, CACHE_READ_KEYS) ?? 0
	const total = pickNumber(obj, TOTAL_KEYS) ?? input + output
	const requests = pickNumber(obj, REQUEST_KEYS) ?? 1
	return { input, output, cacheRead, total, requests }
}

function hasTokenFields(obj: JsonObject): boolean {
	// 含数组子字段说明是容器节点，继续下钻，避免把分页 total 误判为 token
	if (Object.values(obj).some(value => Array.isArray(value)))
		return false
	const hasInputOrOutput = INPUT_KEYS.some(k => k in obj) || OUTPUT_KEYS.some(k => k in obj)
	if (hasInputOrOutput)
		return true
	return ['total_tokens', 'totalTokens', 'tokenTotal', 'token_total', 'tokens'].some(k => k in obj)
}

interface UsageNode {
	fields: ReturnType<typeof readTokenFields>
	model?: string
}

/** 深度遍历，只取最内层含 token 字段的对象，避免父子重复计数。 */
function collectUsageNodes(value: unknown, inheritedModel?: string): UsageNode[] {
	if (Array.isArray(value)) {
		return value.flatMap(item => collectUsageNodes(item, inheritedModel))
	}
	if (!isObject(value))
		return []

	const model = pickString(value, MODEL_KEYS) ?? inheritedModel
	if (hasTokenFields(value)) {
		return [{ fields: readTokenFields(value), model }]
	}
	return Object.values(value).flatMap(child => collectUsageNodes(child, model))
}

/**
 * 将 WorkBuddy / Trae / 自定义接口的 JSON 响应归一化为模型级用量列表。
 * 兼容常见结构：
 * - WorkBuddy: [{ providerData: { model, rawUsage: { input_tokens, output_tokens, ... } } }]
 * - Trae: { data: [{ model, usage: { prompt_tokens, completion_tokens, total_tokens } }] }
 * - 通用: { models: [{ model, total_tokens }] }
 */
export function normalizeTokenPayload(
	payload: unknown,
	platform: TokenPlatform,
	source: string,
): ModelTokenUsage[] {
	const map = new Map<string, ModelTokenUsage>()
	const fallback = TOKEN_PLATFORM_LABEL[platform]

	for (const node of collectUsageNodes(payload)) {
		const model = node.model || fallback
		const key = `${platform}::${model}`
		const existing = map.get(key)
		const { input, output, cacheRead, total, requests } = node.fields
		if (existing) {
			existing.input += input
			existing.output += output
			existing.cacheRead += cacheRead
			existing.total += total
			existing.requests += requests
		}
		else {
			map.set(key, { model, platform, source, input, output, cacheRead, total, requests })
		}
	}
	return [...map.values()]
}

/** 汇总多个数据源的模型用量，同平台同模型跨 API 合并。 */
export function summarizeTokenUsages(
	entries: ModelTokenUsage[],
	sources: TokenSourceResult[] = [],
): TokenChartsSummary {
	const map = new Map<string, ModelTokenUsage>()
	let total = 0
	let input = 0
	let output = 0
	let cacheRead = 0
	let requests = 0

	for (const entry of entries) {
		total += entry.total
		input += entry.input
		output += entry.output
		cacheRead += entry.cacheRead
		requests += entry.requests
		const key = `${entry.platform}::${entry.model}`
		const existing = map.get(key)
		if (existing) {
			existing.input += entry.input
			existing.output += entry.output
			existing.cacheRead += entry.cacheRead
			existing.total += entry.total
			existing.requests += entry.requests
			existing.source = existing.source === entry.source ? existing.source : `${existing.source}、${entry.source}`
		}
		else {
			map.set(key, { ...entry })
		}
	}
	return {
		total,
		input,
		output,
		cacheRead,
		requests,
		models: [...map.values()].sort((a, b) => b.total - a.total),
		sources,
	}
}

export type TokenRankOrder = 'most' | 'least'

/** 非总览视图排序：最多/最少，最多返回 5 个大模型。 */
export function rankTokenModels(models: ModelTokenUsage[], order: TokenRankOrder, limit = 5): ModelTokenUsage[] {
	const sorted = [...models].sort((a, b) =>
		order === 'most' ? b.total - a.total : a.total - b.total,
	)
	return sorted.slice(0, limit)
}

export function formatTokenCount(value: number): string {
	if (!Number.isFinite(value))
		return '0'
	if (value >= 1_000_000_000)
		return `${(value / 1_000_000_000).toFixed(2)}B`
	if (value >= 1_000_000)
		return `${(value / 1_000_000).toFixed(2)}M`
	if (value >= 1_000)
		return `${(value / 1_000).toFixed(1)}K`
	return String(Math.round(value))
}

/** 未配置 API 时展示的演示数据，便于直接预览页面效果。 */
export const TOKEN_DEMO_SUMMARY: TokenChartsSummary = summarizeTokenUsages([
	{ model: 'Claude Opus 4.5', platform: 'workbuddy', source: '演示数据', input: 8_420_000, output: 1_680_000, cacheRead: 4_120_000, total: 10_100_000, requests: 312 },
	{ model: 'Claude Sonnet 4.5', platform: 'workbuddy', source: '演示数据', input: 5_120_000, output: 1_280_000, cacheRead: 2_300_000, total: 6_400_000, requests: 486 },
	{ model: 'Kimi K2', platform: 'trae', source: '演示数据', input: 3_050_000, output: 620_000, cacheRead: 0, total: 3_670_000, requests: 164 },
	{ model: 'DeepSeek V3', platform: 'trae', source: '演示数据', input: 2_180_000, output: 540_000, cacheRead: 0, total: 2_720_000, requests: 203 },
	{ model: 'GPT-5', platform: 'custom', source: '演示数据', input: 1_120_000, output: 310_000, cacheRead: 0, total: 1_430_000, requests: 88 },
	{ model: 'Gemini 2.5 Pro', platform: 'custom', source: '演示数据', input: 640_000, output: 190_000, cacheRead: 0, total: 830_000, requests: 51 },
])
