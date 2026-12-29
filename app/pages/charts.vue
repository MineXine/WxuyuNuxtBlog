<script setup lang="ts">
import type { ModelTokenUsage, TokenApiConfig, TokenChartsSummary, TokenPlatform, TokenRankOrder, TokenSourceResult } from '~/utils/tokenCharts'
import {
	createTokenApiConfig,
	formatTokenCount,
	normalizeTokenPayload,
	rankTokenModels,
	summarizeTokenUsages,
	TOKEN_DEMO_SUMMARY,
	TOKEN_PLATFORM_LABEL,
} from '~/utils/tokenCharts'

useSeoMeta({
	title: 'Token 统计',
	description: '汇总 WorkBuddy、Trae 与自定义 API 的大模型 Token 消耗',
})

const STORAGE_KEY = 'charts-token-apis-v1'
const FETCH_TIMEOUT = 12000

type ViewMode = 'overview' | 'rank'

const viewMode = ref<ViewMode>('overview')
const rankOrder = ref<TokenRankOrder>('most')
const showConfig = ref(false)
const loading = ref(false)
const isDemo = ref(true)
const apis = ref<TokenApiConfig[]>([])
const summary = ref<TokenChartsSummary>(TOKEN_DEMO_SUMMARY)

const totalModels = computed(() => summary.value.models.length)
const maxModelTotal = computed(() => Math.max(1, ...summary.value.models.map(m => m.total)))
const rankedModels = computed(() => rankTokenModels(summary.value.models, rankOrder.value, 5))
const platformTotals = computed(() => {
	const map: Record<TokenPlatform, number> = { workbuddy: 0, trae: 0, custom: 0 }
	for (const model of summary.value.models)
		map[model.platform] += model.total
	return (['workbuddy', 'trae', 'custom'] as TokenPlatform[]).map(platform => ({
		platform,
		label: TOKEN_PLATFORM_LABEL[platform],
		total: map[platform],
		percent: summary.value.total > 0 ? Math.round(map[platform] / summary.value.total * 100) : 0,
	}))
})

function barWidth(total: number) {
	return `${Math.max(2, Math.round(total / maxModelTotal.value * 100))}%`
}

function saveConfig() {
	if (!import.meta.client)
		return
	try {
		localStorage.setItem(STORAGE_KEY, JSON.stringify(apis.value))
	}
	catch {
		// 隐私模式或存储受限时忽略
	}
}

function loadConfig() {
	if (!import.meta.client)
		return
	try {
		const raw = localStorage.getItem(STORAGE_KEY)
		if (!raw)
			return
		const parsed = JSON.parse(raw)
		if (!Array.isArray(parsed))
			return
		apis.value = parsed
			.filter(item => item && typeof item === 'object')
			.map((item) => {
				const platform: TokenPlatform = ['workbuddy', 'trae', 'custom'].includes(item.platform) ? item.platform : 'custom'
				return {
					id: typeof item.id === 'string' ? item.id : createTokenApiConfig(platform).id,
					name: typeof item.name === 'string' ? item.name : TOKEN_PLATFORM_LABEL[platform],
					platform,
					url: typeof item.url === 'string' ? item.url : '',
					token: typeof item.token === 'string' ? item.token : '',
					inlineJson: typeof item.inlineJson === 'string' ? item.inlineJson : '',
					enabled: item.enabled !== false,
				}
			})
	}
	catch {
		apis.value = []
	}
}

async function fetchApi(api: TokenApiConfig): Promise<{ rows: ModelTokenUsage[], error?: string }> {
	try {
		let payload: unknown
		if (api.inlineJson.trim()) {
			payload = JSON.parse(api.inlineJson)
		}
		else if (api.url.trim()) {
			const headers: Record<string, string> = { Accept: 'application/json' }
			if (api.token.trim())
				headers.Authorization = `Bearer ${api.token.trim()}`
			const response = await fetch(api.url.trim(), {
				headers,
				signal: AbortSignal.timeout(FETCH_TIMEOUT),
			})
			if (!response.ok)
				return { rows: [], error: `HTTP ${response.status}` }
			payload = await response.json()
		}
		else {
			return { rows: [], error: '未填写 API 地址或 JSON 数据' }
		}
		return { rows: normalizeTokenPayload(payload, api.platform, api.name || TOKEN_PLATFORM_LABEL[api.platform]) }
	}
	catch (error) {
		const message = error instanceof Error ? error.message : String(error)
		return { rows: [], error: message.includes('timeout') ? '请求超时' : message }
	}
}

async function refreshAll() {
	const active = apis.value.filter(api => api.enabled && (api.url.trim() || api.inlineJson.trim()))
	if (!active.length) {
		summary.value = TOKEN_DEMO_SUMMARY
		isDemo.value = true
		return
	}
	loading.value = true
	try {
		const results = await Promise.all(active.map(async api => ({ api, ...await fetchApi(api) })))
		const rows = results.flatMap(result => result.rows)
		const sources: TokenSourceResult[] = results.map(({ api, rows: apiRows, error }) => ({
			id: api.id,
			name: api.name || TOKEN_PLATFORM_LABEL[api.platform],
			platform: api.platform,
			total: apiRows.reduce((sum, row) => sum + row.total, 0),
			error,
		}))
		if (!rows.length) {
			summary.value = TOKEN_DEMO_SUMMARY
			isDemo.value = true
			return
		}
		summary.value = summarizeTokenUsages(rows, sources)
		isDemo.value = false
	}
	finally {
		loading.value = false
	}
}

function addApi(platform: TokenPlatform) {
	apis.value.push(createTokenApiConfig(platform))
	showConfig.value = true
	saveConfig()
}

function removeApi(id: string) {
	apis.value = apis.value.filter(api => api.id !== id)
	saveConfig()
	if (!apis.value.some(api => api.enabled && (api.url.trim() || api.inlineJson.trim()))) {
		summary.value = TOKEN_DEMO_SUMMARY
		isDemo.value = true
	}
}

function resetDemo() {
	apis.value = []
	summary.value = TOKEN_DEMO_SUMMARY
	isDemo.value = true
	saveConfig()
}

watch(apis, saveConfig, { deep: true })

onMounted(() => {
	loadConfig()
	if (apis.value.some(api => api.enabled && (api.url.trim() || api.inlineJson.trim())))
		refreshAll()
})
</script>

<template>
<div class="token-charts">
	<header class="token-charts__head">
		<div class="token-charts__title">
			<h1>大模型 Token 统计</h1>
			<p>聚合 WorkBuddy、Trae 与自定义 API 的用量数据，按模型汇总 Token 消耗</p>
		</div>
		<div class="token-charts__actions">
			<button type="button" class="token-charts__btn" @click="showConfig = !showConfig">
				{{ showConfig ? '收起配置' : '配置 API' }}
			</button>
			<button type="button" class="token-charts__btn token-charts__btn--primary" :disabled="loading" @click="refreshAll">
				{{ loading ? '获取中…' : '刷新数据' }}
			</button>
		</div>
	</header>

	<p v-if="isDemo" class="token-charts__notice">
		当前展示的是演示数据。点击「配置 API」填入 WorkBuddy / Trae 的用量接口或直接粘贴 JSON 后，即可查看真实统计。
	</p>

	<section v-if="showConfig" class="token-charts__config">
		<div class="token-charts__config-head">
			<h2>数据源配置</h2>
			<span>配置仅保存在当前浏览器，不会写入仓库或上传</span>
		</div>

		<div v-if="!apis.length" class="token-charts__config-empty">
			尚未添加数据源，可从下方预设快速添加。
		</div>

		<div v-for="api in apis" :key="api.id" class="token-charts__api">
			<div class="token-charts__api-row">
				<label class="token-charts__switch">
					<input v-model="api.enabled" type="checkbox">
					<span>启用</span>
				</label>
				<input v-model="api.name" class="token-charts__input" type="text" placeholder="数据源名称">
				<select v-model="api.platform" class="token-charts__input token-charts__select">
					<option value="workbuddy">
						WorkBuddy
					</option>
					<option value="trae">
						Trae
					</option>
					<option value="custom">
						自定义
					</option>
				</select>
				<button type="button" class="token-charts__btn token-charts__btn--danger" @click="removeApi(api.id)">
					删除
				</button>
			</div>
			<div class="token-charts__api-row">
				<input v-model="api.url" class="token-charts__input" type="url" placeholder="API 地址（返回 JSON，例如 https://.../usage）">
				<input v-model="api.token" class="token-charts__input" type="password" placeholder="Bearer Token（可选）" autocomplete="off">
			</div>
			<details class="token-charts__inline">
				<summary>或直接粘贴 JSON 数据（优先于 API 地址）</summary>
				<textarea v-model="api.inlineJson" class="token-charts__textarea" rows="4" placeholder="例如 [{&quot;model&quot;:&quot;claude-opus-4-5&quot;,&quot;usage&quot;:{&quot;input_tokens&quot;:1200,&quot;output_tokens&quot;:300}}]" />
			</details>
		</div>

		<div class="token-charts__config-foot">
			<button type="button" class="token-charts__btn" @click="addApi('workbuddy')">
				+ WorkBuddy
			</button>
			<button type="button" class="token-charts__btn" @click="addApi('trae')">
				+ Trae
			</button>
			<button type="button" class="token-charts__btn" @click="addApi('custom')">
				+ 自定义 API
			</button>
			<button type="button" class="token-charts__btn token-charts__btn--link" @click="resetDemo">
				清空并恢复演示
			</button>
		</div>
	</section>

	<nav class="token-charts__tabs" aria-label="统计视图">
		<button type="button" :class="{ 'is-active': viewMode === 'overview' }" @click="viewMode = 'overview'">
			总览
		</button>
		<button type="button" :class="{ 'is-active': viewMode === 'rank' }" @click="viewMode = 'rank'">
			模型排行
		</button>
		<div v-if="viewMode === 'rank'" class="token-charts__order">
			<button type="button" :class="{ 'is-active': rankOrder === 'most' }" @click="rankOrder = 'most'">
				使用最多
			</button>
			<button type="button" :class="{ 'is-active': rankOrder === 'least' }" @click="rankOrder = 'least'">
				使用最少
			</button>
		</div>
	</nav>

	<section class="token-charts__kpi" aria-label="汇总指标">
		<div class="token-charts__kpi-main">
			<span>大模型 Token 总数</span>
			<strong>{{ formatTokenCount(summary.total) }}</strong>
			<small>{{ summary.total.toLocaleString('zh-CN') }} tokens</small>
		</div>
		<div class="token-charts__kpi-item">
			<span>输入 Token</span>
			<strong>{{ formatTokenCount(summary.input) }}</strong>
		</div>
		<div class="token-charts__kpi-item">
			<span>输出 Token</span>
			<strong>{{ formatTokenCount(summary.output) }}</strong>
		</div>
		<div class="token-charts__kpi-item">
			<span>模型 / 请求</span>
			<strong>{{ totalModels }} / {{ summary.requests }}</strong>
		</div>
	</section>

	<section v-if="viewMode === 'overview'" class="token-charts__overview">
		<div class="token-charts__panel">
			<h2>平台分布</h2>
			<div class="token-charts__platforms">
				<div v-for="item in platformTotals" :key="item.platform" class="token-charts__platform" :data-platform="item.platform">
					<div class="token-charts__platform-head">
						<strong>{{ item.label }}</strong>
						<span>{{ formatTokenCount(item.total) }} · {{ item.percent }}%</span>
					</div>
					<div class="token-charts__track">
						<span :style="{ width: `${item.percent}%` }" />
					</div>
				</div>
			</div>
		</div>

		<div class="token-charts__panel">
			<h2>全部大模型用量（{{ totalModels }}）</h2>
			<div v-if="!summary.models.length" class="token-charts__empty">
				暂无数据
			</div>
			<div v-for="model in summary.models" :key="`${model.platform}:${model.model}`" class="token-charts__model" :data-platform="model.platform">
				<div class="token-charts__model-head">
					<strong>{{ model.model }}</strong>
					<span class="token-charts__badge">{{ TOKEN_PLATFORM_LABEL[model.platform] }}</span>
					<span class="token-charts__model-total">{{ formatTokenCount(model.total) }}</span>
				</div>
				<div class="token-charts__track">
					<span :style="{ width: barWidth(model.total) }" />
				</div>
				<div class="token-charts__model-meta">
					输入 {{ formatTokenCount(model.input) }} · 输出 {{ formatTokenCount(model.output) }}
					<template v-if="model.cacheRead">
						· 缓存命中 {{ formatTokenCount(model.cacheRead) }}
					</template>
					· {{ model.requests }} 次请求
				</div>
			</div>
		</div>

		<div v-if="summary.sources.length" class="token-charts__panel">
			<h2>数据源状态</h2>
			<div v-for="source in summary.sources" :key="source.id" class="token-charts__source">
				<span class="token-charts__badge">{{ TOKEN_PLATFORM_LABEL[source.platform] }}</span>
				<strong>{{ source.name }}</strong>
				<span class="token-charts__source-total">{{ formatTokenCount(source.total) }}</span>
				<span v-if="source.error" class="token-charts__source-error">{{ source.error }}</span>
				<span v-else class="token-charts__source-ok">正常</span>
			</div>
		</div>
	</section>

	<section v-else class="token-charts__panel token-charts__rank">
		<h2>使用{{ rankOrder === 'most' ? '最多' : '最少' }}的大模型（最多 5 个）</h2>
		<div v-if="!rankedModels.length" class="token-charts__empty">
			暂无数据
		</div>
		<div v-for="(model, index) in rankedModels" :key="`${model.platform}:${model.model}`" class="token-charts__rank-item" :data-platform="model.platform">
			<span class="token-charts__rank-no">{{ index + 1 }}</span>
			<div class="token-charts__rank-body">
				<div class="token-charts__model-head">
					<strong>{{ model.model }}</strong>
					<span class="token-charts__badge">{{ TOKEN_PLATFORM_LABEL[model.platform] }}</span>
					<span class="token-charts__model-total">{{ formatTokenCount(model.total) }}</span>
				</div>
				<div class="token-charts__track">
					<span :style="{ width: barWidth(model.total) }" />
				</div>
				<div class="token-charts__model-meta">
					输入 {{ formatTokenCount(model.input) }} · 输出 {{ formatTokenCount(model.output) }} · {{ model.requests }} 次请求 · 来源 {{ model.source }}
				</div>
			</div>
		</div>
	</section>
</div>
</template>

<style lang="scss" scoped>
.token-charts {
	--tc-surface: hsl(var(--thyuu--color-font) / 4%);
	--tc-border: hsl(var(--thyuu--color-font) / 12%);
	--tc-muted: hsl(var(--thyuu--color-font) / 62%);
	--tc-wb: #4f9cf9;
	--tc-trae: #a77bfa;
	--tc-custom: #48c79a;

	margin: 1rem;
	color: var(--thyuu--color-font-head);
	font-family: var(--font-basic);

	h1, h2 {
		margin: 0;
		color: inherit;
	}

	&__head {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 0.8rem;
		margin-bottom: 1rem;
	}

	&__title {
		h1 {
			font-size: 1.45rem;
			font-weight: 700;
		}

		p {
			margin: 0.3rem 0 0;
			color: var(--tc-muted);
			font-size: 0.82rem;
		}
	}

	&__actions {
		display: flex;
		gap: 0.5rem;
	}

	&__btn {
		padding: 0.42rem 0.85rem;
		border: 1px solid var(--tc-border);
		border-radius: 0.5rem;
		background: var(--tc-surface);
		color: inherit;
		font-size: 0.82rem;
		cursor: pointer;
		transition: border-color 0.15s, background 0.15s;

		&:hover:not(:disabled) {
			border-color: var(--tc-wb);
		}

		&:disabled {
			opacity: 0.55;
			cursor: not-allowed;
		}

		&--primary {
			border-color: transparent;
			background: var(--tc-wb);
			color: #fff;
		}

		&--danger:hover {
			border-color: #e46969;
			color: #e46969;
		}

		&--link {
			border-color: transparent;
			background: transparent;
			color: var(--tc-muted);
		}
	}

	&__notice {
		padding: 0.6rem 0.85rem;
		border: 1px dashed var(--tc-border);
		border-radius: 0.6rem;
		background: var(--tc-surface);
		color: var(--tc-muted);
		font-size: 0.8rem;
	}

	&__config {
		margin: 1rem 0;
		padding: 1rem;
		border: 1px solid var(--tc-border);
		border-radius: 0.8rem;
		background: var(--tc-surface);
	}

	&__config-head {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		justify-content: space-between;
		gap: 0.4rem;
		margin-bottom: 0.8rem;

		h2 {
			font-size: 1rem;
		}

		span {
			color: var(--tc-muted);
			font-size: 0.76rem;
		}
	}

	&__config-empty {
		padding: 0.6rem 0;
		color: var(--tc-muted);
		font-size: 0.82rem;
	}

	&__api {
		display: grid;
		gap: 0.5rem;
		margin-bottom: 0.75rem;
		padding: 0.75rem;
		border: 1px solid var(--tc-border);
		border-radius: 0.6rem;
	}

	&__api-row {
		display: flex;
		flex-wrap: wrap;
		gap: 0.45rem;

		> .token-charts__input {
			flex: 1 1 10rem;
			min-width: 0;
		}

		> .token-charts__select {
			flex: 0 1 8rem;
		}
	}

	&__switch {
		display: inline-flex;
		align-items: center;
		gap: 0.3rem;
		font-size: 0.8rem;
		cursor: pointer;
	}

	&__input, &__textarea {
		padding: 0.4rem 0.6rem;
		border: 1px solid var(--tc-border);
		border-radius: 0.45rem;
		background: var(--thyuu--color-back-white);
		color: inherit;
		font-family: inherit;
		font-size: 0.8rem;

		&:focus-visible {
			outline: 2px solid var(--tc-wb);
			outline-offset: 1px;
		}
	}

	&__textarea {
		width: 100%;
		margin-top: 0.45rem;
		resize: vertical;
		font-family: var(--font-monospace);
	}

	&__inline {
		color: var(--tc-muted);
		font-size: 0.76rem;

		summary {
			cursor: pointer;
		}
	}

	&__config-foot {
		display: flex;
		flex-wrap: wrap;
		gap: 0.45rem;
		margin-top: 0.8rem;
	}

	&__tabs {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.4rem;
		margin: 1rem 0;

		> button, .token-charts__order button {
			padding: 0.42rem 0.9rem;
			border: 1px solid var(--tc-border);
			border-radius: 999px;
			background: transparent;
			color: var(--tc-muted);
			font-size: 0.82rem;
			cursor: pointer;

			&.is-active {
				border-color: var(--tc-wb);
				background: hsl(var(--thyuu--color-font) / 8%);
				color: inherit;
				font-weight: 600;
			}
		}
	}

	&__order {
		display: inline-flex;
		gap: 0.3rem;
		margin-left: auto;
	}

	&__kpi {
		display: grid;
		grid-template-columns: 1.6fr repeat(3, 1fr);
		gap: 0.65rem;
		margin-bottom: 1rem;
	}

	&__kpi-main, &__kpi-item {
		display: flex;
		flex-direction: column;
		gap: 0.2rem;
		padding: 0.85rem 1rem;
		border: 1px solid var(--tc-border);
		border-radius: 0.7rem;
		background: var(--tc-surface);

		span {
			color: var(--tc-muted);
			font-size: 0.76rem;
		}

		strong {
			font-size: 1.35rem;
			font-variant-numeric: tabular-nums;
		}

		small {
			color: var(--tc-muted);
			font-size: 0.7rem;
		}
	}

	&__kpi-main strong {
		font-size: 1.85rem;
		color: var(--tc-wb);
	}

	&__overview {
		display: grid;
		gap: 0.85rem;
	}

	&__panel {
		padding: 1rem;
		border: 1px solid var(--tc-border);
		border-radius: 0.75rem;
		background: var(--tc-surface);

		h2 {
			margin-bottom: 0.8rem;
			font-size: 0.95rem;
		}
	}

	&__platforms {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: 0.75rem;
	}

	&__platform-head, &__model-head {
		display: flex;
		align-items: center;
		gap: 0.45rem;
		min-width: 0;
		font-size: 0.82rem;

		> strong {
			overflow: hidden;
			text-overflow: ellipsis;
			white-space: nowrap;
		}

		> span:last-child {
			margin-left: auto;
			white-space: nowrap;
		}
	}

	&__platform-head span {
		color: var(--tc-muted);
		font-size: 0.76rem;
	}

	&__track {
		overflow: hidden;
		height: 6px;
		margin: 0.4rem 0;
		border-radius: 999px;
		background: hsl(var(--thyuu--color-font) / 10%);

		> span {
			display: block;
			height: 100%;
			border-radius: inherit;
			background: var(--tc-custom);
			transition: width 0.25s ease;
		}
	}

	&__model, &__rank-item {
		padding: 0.55rem 0;
		border-bottom: 1px solid var(--tc-border);

		&:last-child {
			border-bottom: 0;
		}
	}

	[data-platform='workbuddy'] .token-charts__track > span {
		background: var(--tc-wb);
	}

	[data-platform='trae'] .token-charts__track > span {
		background: var(--tc-trae);
	}

	[data-platform='custom'] .token-charts__track > span {
		background: var(--tc-custom);
	}

	&__badge {
		padding: 0.1rem 0.4rem;
		border-radius: 0.35rem;
		background: hsl(var(--thyuu--color-font) / 10%);
		color: var(--tc-muted);
		font-size: 0.7rem;
		white-space: nowrap;
	}

	&__model-total, &__source-total {
		color: var(--tc-wb);
		font-variant-numeric: tabular-nums;
		font-weight: 600;
	}

	&__model-meta {
		color: var(--tc-muted);
		font-size: 0.74rem;
	}

	&__source {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.5rem;
		padding: 0.45rem 0;
		border-bottom: 1px solid var(--tc-border);
		font-size: 0.82rem;

		&:last-child {
			border-bottom: 0;
		}

		.token-charts__source-total {
			margin-left: auto;
		}
	}

	&__source-error {
		color: #e46969;
		font-size: 0.74rem;
	}

	&__source-ok {
		color: var(--tc-custom);
		font-size: 0.74rem;
	}

	&__rank-item {
		display: flex;
		gap: 0.8rem;
	}

	&__rank-no {
		display: grid;
		flex: 0 0 1.6rem;
		place-items: center;
		width: 1.6rem;
		height: 1.6rem;
		border-radius: 0.45rem;
		background: hsl(var(--thyuu--color-font) / 10%);
		color: var(--tc-muted);
		font-size: 0.8rem;
		font-weight: 700;
	}

	&__rank-body {
		flex: 1;
		min-width: 0;
	}

	&__empty {
		padding: 0.8rem 0;
		color: var(--tc-muted);
		font-size: 0.82rem;
	}

	@media (max-width: 768px) {
		&__kpi {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}

		&__kpi-main {
			grid-column: 1 / -1;
		}

		&__platforms {
			grid-template-columns: minmax(0, 1fr);
		}

		&__order {
			margin-left: 0;
		}
	}
}
</style>
