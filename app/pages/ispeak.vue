<script setup lang="ts">
/**
 * ispeak 说说页
 *
 * 数据来自 ISPEAK（kkapi.open.minexine.com）：
 * - `/api/ispeak/list` 站内代理的说说列表（服务端缓存 1 分钟）
 * - `/api/mdc/public` 站内代理的 MDC 组件配置
 *
 * **MDC 配置只在本页面注入**（provideIspeakMdc）：
 * 说说里 `mdc.blocks` 的 props 缺字段时，用后台配置的默认值补齐；
 * 文章页走 @nuxt/content 自己的 MDC 渲染，不受影响。
 */
import type { SpeakType } from '~/data/essay/ispeak/ispeakTypes'

const appConfig = useAppConfig()
useSeoMeta({
	title: '说说',
	description: `随手记录与碎碎念 — ${appConfig.title}`,
})

const layoutStore = useLayoutStore()
layoutStore.setAside(['blog-stats', 'blog-tech', 'blog-log'])

/* ---------------- MDC 配置：仅本页面注入 ---------------- */
const { data: mdcConfig } = await useAsyncData(
	'ispeak_mdc_config',
	() => fetchIspeakMdcConfig(),
	{ default: () => ({ version: 0, byKey: new Map(), list: [], error: '' }) },
)
// 注入给本页面的 MdcBlocks 消费（页面级，离开本页即失效）
provideIspeakMdc(mdcConfig)

/* ---------------- 说说列表 ---------------- */
const list = ref<SpeakType[]>([])
const total = ref(0)
const page = ref(1)
const loadingMore = ref(false)
const loadError = ref('')

const { data: firstPage, error: firstError } = await useAsyncData(
	'ispeak_list_first',
	() => $fetch<{ data?: { total?: number, items?: SpeakType[] } }>('/api/ispeak/list', { query: { page: 1 } }),
	{ default: () => null },
)

watchEffect(() => {
	if (!firstPage.value)
		return
	list.value = firstPage.value.data?.items ?? []
	total.value = firstPage.value.data?.total ?? 0
})

if (firstError.value)
	loadError.value = '说说加载失败，请稍后重试'

/** 还有没有下一页 */
const hasMore = computed(() => list.value.length < total.value)

/**
 * 加载下一页（追加）
 */
async function loadMore(): Promise<void> {
	if (loadingMore.value || !hasMore.value)
		return
	loadingMore.value = true
	loadError.value = ''
	try {
		const next = page.value + 1
		const response = await $fetch<{ data?: { total?: number, items?: SpeakType[] } }>('/api/ispeak/list', { query: { page: next } })
		const items = response.data?.items ?? []
		if (items.length) {
			list.value = [...list.value, ...items]
			page.value = next
		}
		total.value = response.data?.total ?? total.value
	}
	catch {
		loadError.value = '加载更多失败，请稍后重试'
	}
	finally {
		loadingMore.value = false
	}
}
</script>

<template>
<BlogHeader class="mobile-only" to="/" tag="h1" />

<div class="ispeak-page">
	<header class="ispeak-page-head">
		<h1>说说</h1>
		<span class="ispeak-count">{{ total }} 条</span>
	</header>

	<!-- 复用的 MDC 配置不可用时给个轻提示，不影响说说正文 -->
	<p v-if="mdcConfig?.error" class="ispeak-mdc-warn">
		{{ mdcConfig.error }}（MDC 组件将使用默认值渲染）
	</p>

	<p v-if="loadError" class="ispeak-error">
		{{ loadError }}
	</p>

	<div v-if="!list.length && !loadError" class="ispeak-empty">
		还没有说说
	</div>

	<article v-for="item in list" :key="item._id" class="ispeak-card">
		<div class="ispeak-card-head">
			<UtilDate :date="item.createdAt" class="ispeak-time" />
			<span
				v-if="item.tag?.name"
				class="ispeak-tag"
				:style="{ '--tag-bg': item.tag.bgColor || 'var(--c-primary)' }"
			>
				{{ item.tag.name }}
			</span>
		</div>

		<h2 v-if="item.title" class="ispeak-title">
			{{ item.title }}
		</h2>

		<IspeakMdcBlocks v-if="item.mdc?.blocks?.length" :blocks="item.mdc.blocks" class="ispeak-blocks" />

		<p v-if="item.content" class="ispeak-content">
			{{ item.content }}
		</p>
	</article>

	<button
		v-if="hasMore"
		type="button"
		class="ispeak-more"
		:disabled="loadingMore"
		@click="loadMore"
	>
		{{ loadingMore ? '加载中…' : '加载更多' }}
	</button>
</div>
</template>

<style lang="scss" scoped>
.ispeak-page {
	display: flex;
	flex-direction: column;
	gap: 1em;

	/* 内容少时也撑住高度，别让页脚往上挤 */
	min-height: 60vh;
}

.ispeak-page-head {
	display: flex;
	align-items: baseline;
	gap: 0.6em;

	h1 {
		margin: 0;
		font-size: 1.4em;
	}

	.ispeak-count {
		font-size: 0.85em;
		color: var(--c-text-3);
	}
}

.ispeak-mdc-warn,
.ispeak-error {
	margin: 0;
	font-size: 0.8em;
	color: var(--c-text-3);
}

.ispeak-error {
	color: #E66;
}

.ispeak-empty {
	padding: 2em 0;
	text-align: center;
	color: var(--c-text-3);
}

.ispeak-card {
	display: flex;
	flex-direction: column;
	gap: 0.6em;
	padding: 1em;
	border: 1px solid color-mix(in srgb, var(--c-text) 10%, transparent);
	border-radius: 12px;
	background: var(--c-bg-1);
	transition: border-color 0.2s ease;

	&:hover {
		border-color: color-mix(in srgb, var(--c-primary) 40%, transparent);
	}
}

.ispeak-card-head {
	display: flex;
	align-items: center;
	gap: 0.6em;
}

.ispeak-time {
	font-size: 0.8em;
	color: var(--c-text-3);
}

.ispeak-tag {
	padding: 0.1em 0.5em;
	border-radius: 999px;
	background: color-mix(in srgb, var(--tag-bg, var(--c-primary)) 18%, transparent);
	font-size: 0.75em;
	color: var(--tag-bg, var(--c-primary));
}

.ispeak-title {
	margin: 0;
	font-size: 1.05em;
}

.ispeak-blocks {
	/* MDC 组件自带的间距 */
	margin: 0.1em 0;
}

.ispeak-content {
	overflow-wrap: anywhere;
	margin: 0;
	line-height: 1.7;
	white-space: pre-wrap;
}

.ispeak-more {
	align-self: center;
	padding: 0.5em 1.4em;
	border: 1px solid color-mix(in srgb, var(--c-text) 14%, transparent);
	border-radius: 999px;
	background: transparent;
	font-size: 0.85em;
	color: var(--c-text-2);
	transition: all 0.2s ease;
	cursor: pointer;

	&:hover:not(:disabled) {
		border-color: var(--c-primary);
		color: var(--c-primary);
	}

	&:disabled {
		opacity: 0.6;
		cursor: default;
	}
}
</style>
