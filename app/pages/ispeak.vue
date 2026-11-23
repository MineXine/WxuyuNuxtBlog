<script setup lang="ts">
import type { SpeakType } from '~/data/essay/ispeak/ispeakTypes'
/**
 * ispeak 说说页
 *
 * 布局参考 note.minims.cn/moments 的 content-area：
 *   Hero（圆角渐变卡 + eyebrow 胶囊 + 标题 + 分行统计）
 *   → 工具栏（标签筛选 + 排序）
 *   → 流式卡片（48px 圆头像 + 作者/时间/标签 + MDC/正文 + 交互行）
 * 视觉变量换成博客自己的（--c-primary / --c-bg-1 / LXGW 字体）。
 *
 * 数据来自 ISPEAK（kkapi.open.minexine.com）：
 * - `/api/ispeak/list` 站内代理的说说列表（服务端缓存 1 分钟）
 * - `/api/mdc/public` 站内代理的 MDC 组件配置
 *
 * **MDC 配置只在本页面注入**（provideIspeakMdc）：
 * 说说里 `mdc.blocks` 的 props 缺字段时，用后台配置的默认值补齐；
 * 文章页走 @nuxt/content 自己的 MDC 渲染，不受影响。
 */
import { Temporal } from 'temporal-polyfill'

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

/* ---------------- 筛选 / 排序 ---------------- */
/** 当前标签（空串表示全部） */
const activeTag = ref('')
/** 排序方向：true = 最新在前 */
const sortDesc = ref(true)

/** 标签聚合（含条数） */
const tagStats = computed(() => {
	const counter = new Map<string, { name: string, color: string, count: number }>()
	for (const item of list.value) {
		const name = item.tag?.name
		if (!name)
			continue
		const current = counter.get(name)
		if (current)
			current.count += 1
		else
			counter.set(name, { name, color: item.tag.bgColor || 'var(--c-primary)', count: 1 })
	}
	// Map.values() 是迭代器（没有 toSorted），先转成数组再用 Array.prototype.toSorted
	return [...counter.values()].toSorted((a, b) => b.count - a.count)
})

/** 过滤 + 排序后的列表 */
const visibleList = computed(() => {
	const filtered = activeTag.value
		? list.value.filter(item => item.tag?.name === activeTag.value)
		: [...list.value]
	return filtered.sort((a, b) => {
		const left = a.createdAt ?? ''
		const right = b.createdAt ?? ''
		return sortDesc.value ? right.localeCompare(left) : left.localeCompare(right)
	})
})

/* ---------------- Hero 统计 ---------------- */
/** 把 ISO 时间转成站点时区的日期 */
function toPlainDate(iso?: string): Temporal.PlainDate | null {
	if (!iso)
		return null
	try {
		return Temporal.Instant.from(iso).toZonedDateTimeISO(Temporal.Now.timeZoneId()).toPlainDate()
	}
	catch {
		return null
	}
}

const stats = computed(() => {
	const today = Temporal.Now.plainDateISO()
	let todayCount = 0
	let monthCount = 0
	for (const item of list.value) {
		const date = toPlainDate(item.createdAt)
		if (!date)
			continue
		if (date.equals(today))
			todayCount += 1
		if (date.year === today.year && date.month === today.month)
			monthCount += 1
	}
	return {
		today: todayCount,
		month: monthCount,
		all: total.value,
		tags: tagStats.value.length,
	}
})

/** 头像 / 昵称兜底用站点作者 */
const fallbackAvatar = computed(() => appConfig.author?.avatar || appConfig.header.logo)
const fallbackName = computed(() => appConfig.author?.name || appConfig.title)

/** 刚刚复制过链接的说说 id */
const copiedId = ref('')

/**
 * 复制单条说说的链接
 *
 * @param id 说说 id（同时是页面锚点）
 */
async function copyLink(id: string): Promise<void> {
	try {
		await navigator.clipboard.writeText(`${window.location.origin}/ispeak#${id}`)
		copiedId.value = id
		setTimeout(() => {
			if (copiedId.value === id)
				copiedId.value = ''
		}, 1600)
	}
	catch {
		// 剪贴板不可用时静默失败
	}
}
</script>

<template>
<BlogHeader class="mobile-only" to="/" tag="h1" />

<div class="ispeak-page">
	<!-- Hero -->
	<section class="ispeak-hero">
		<div class="ispeak-hero-inner">
			<span class="ispeak-hero-eyebrow">
				<Icon name="ph:chat-teardrop-text-bold" />
				说说
			</span>
			<h1 class="ispeak-hero-title">
				闲言碎语
			</h1>
			<p class="ispeak-hero-desc">
				记录生活点滴，分享此刻灵感
			</p>
			<div class="ispeak-hero-stats">
				<span class="ispeak-stat">
					<Icon name="ph:calendar-check-bold" />
					<b>{{ stats.today }}</b>
					<small>今日</small>
				</span>
				<span class="ispeak-stat">
					<Icon name="ph:calendar-blank-bold" />
					<b>{{ stats.month }}</b>
					<small>本月</small>
				</span>
				<span class="ispeak-stat">
					<Icon name="ph:chat-circle-dots-bold" />
					<b>{{ stats.all }}</b>
					<small>总条数</small>
				</span>
				<span class="ispeak-stat">
					<Icon name="ph:tag-bold" />
					<b>{{ stats.tags }}</b>
					<small>标签</small>
				</span>
			</div>
		</div>
	</section>

	<!-- 工具栏 -->
	<div class="ispeak-toolbar">
		<div class="ispeak-tags">
			<button
				type="button"
				class="ispeak-tag-item"
				:class="{ 'is-active': !activeTag }"
				@click="activeTag = ''"
			>
				全部
				<small>{{ total }}</small>
			</button>
			<button
				v-for="tag in tagStats"
				:key="tag.name"
				type="button"
				class="ispeak-tag-item"
				:class="{ 'is-active': activeTag === tag.name }"
				:style="{ '--tag-color': tag.color }"
				@click="activeTag = activeTag === tag.name ? '' : tag.name"
			>
				{{ tag.name }}
				<small>{{ tag.count }}</small>
			</button>
		</div>

		<div class="ispeak-sort">
			<button type="button" class="ispeak-sort-item" :class="{ 'is-active': sortDesc }" @click="sortDesc = true">
				最新
			</button>
			<button type="button" class="ispeak-sort-item" :class="{ 'is-active': !sortDesc }" @click="sortDesc = false">
				最早
			</button>
		</div>
	</div>

	<!-- 提示 -->
	<p v-if="mdcConfig?.error" class="ispeak-warn">
		{{ mdcConfig.error }}（MDC 组件将使用默认值渲染）
	</p>
	<p v-if="loadError" class="ispeak-warn is-error">
		{{ loadError }}
	</p>

	<div v-if="!visibleList.length && !loadError" class="ispeak-empty">
		{{ activeTag ? `「${activeTag}」下还没有说说` : '还没有说说' }}
	</div>

	<!-- 流 -->
	<div class="ispeak-feed">
		<article v-for="item in visibleList" :id="item._id" :key="item._id" class="ispeak-card">
			<a class="ispeak-avatar" :href="`#${item._id}`" :aria-label="item.author?.nickName || fallbackName">
				<img :src="item.author?.avatar || fallbackAvatar" :alt="item.author?.nickName || fallbackName">
			</a>

			<div class="ispeak-body">
				<div class="ispeak-head">
					<span class="ispeak-author">{{ item.author?.nickName || fallbackName }}</span>
					<span
						v-if="item.tag?.name"
						class="ispeak-tag"
						:style="{ '--tag-color': item.tag.bgColor || 'var(--c-primary)' }"
					>
						{{ item.tag.name }}
					</span>
					<UtilDate :date="item.createdAt" class="ispeak-time" />
				</div>

				<h2 v-if="item.title" class="ispeak-title">
					{{ item.title }}
				</h2>

				<IspeakMdcBlocks v-if="item.mdc?.blocks?.length" :blocks="item.mdc.blocks" class="ispeak-blocks" />

				<p v-if="item.content" class="ispeak-content">
					{{ item.content }}
				</p>

				<div class="ispeak-actions">
					<button type="button" class="ispeak-action" :title="copiedId === item._id ? '已复制' : '复制链接'" @click="copyLink(item._id)">
						<Icon :name="copiedId === item._id ? 'ph:check-bold' : 'ph:link-bold'" />
						<span>{{ copiedId === item._id ? '已复制' : '分享' }}</span>
					</button>
					<span v-if="item.showComment === '1'" class="ispeak-action is-static">
						<Icon name="ph:chat-circle-bold" />
						<span>可评论</span>
					</span>
				</div>
			</div>
		</article>
	</div>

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
	gap: 1.1rem;
	min-height: 60vh;
}

/* ---------------- Hero ---------------- */
.ispeak-hero {
	display: flex;
	align-items: center;
	position: relative;
	overflow: hidden;

	/* 内容少时也保持参考页那种横幅感 */
	min-height: 10.5rem;
	padding: 1.5rem 2rem;
	border: 1px solid color-mix(in srgb, var(--c-primary) 22%, transparent);
	border-radius: 16px;
	background:
		radial-gradient(circle at 88% 12%, color-mix(in srgb, var(--c-primary) 34%, transparent), transparent 58%),
		radial-gradient(circle at 8% 92%, color-mix(in srgb, var(--c-primary) 16%, transparent), transparent 62%),
		color-mix(in srgb, var(--c-primary) 7%, var(--c-bg-1));

	/* 右下角装饰光斑 */
	&::after {
		content: "";
		position: absolute;
		right: -3rem;
		bottom: -4rem;
		width: 14rem;
		height: 14rem;
		border-radius: 50%;
		background: color-mix(in srgb, var(--c-primary) 12%, transparent);
		filter: blur(2px);
		pointer-events: none;
	}
}

.ispeak-hero-inner {
	display: flex;
	flex-direction: column;
	align-items: flex-start;
	gap: 0.5rem;
	position: relative;
	z-index: 1;
}

.ispeak-hero-eyebrow {
	display: inline-flex;
	align-items: center;
	gap: 0.3em;
	padding: 0.25em 0.8em;
	border-radius: 999px;
	background: var(--c-primary);
	font-size: 0.75rem;
	letter-spacing: 0.04em;
	color: #FFF;
}

.ispeak-hero-title {
	margin: 0.1rem 0 0;
	font-size: 1.9rem;
	font-weight: 800;
	line-height: 1.2;
	color: var(--c-text);
}

.ispeak-hero-desc {
	margin: 0;
	font-size: 0.85rem;
	color: color-mix(in srgb, var(--c-text) 62%, transparent);
}

.ispeak-hero-stats {
	display: flex;
	flex-wrap: wrap;
	gap: 1.4rem;
	margin-top: 0.5rem;
	padding-top: 0.7rem;
	border-top: 1px dashed color-mix(in srgb, var(--c-primary) 26%, transparent);
}

.ispeak-stat {
	display: inline-flex;
	align-items: center;
	gap: 0.35em;
	font-size: 0.85rem;
	color: var(--c-text-2);

	b {
		font-size: 1.05rem;
		color: var(--c-text);
	}

	small {
		font-size: 0.75rem;
		color: var(--c-text-3);
	}
}

/* ---------------- 工具栏 ---------------- */
.ispeak-toolbar {
	display: flex;
	flex-wrap: wrap;
	align-items: center;
	justify-content: space-between;
	gap: 0.8rem;
}

.ispeak-tags {
	display: flex;
	flex-wrap: wrap;
	gap: 0.4rem;
}

.ispeak-tag-item {
	display: inline-flex;
	align-items: center;
	gap: 0.35em;
	padding: 0.3em 0.85em;
	border: 1px solid color-mix(in srgb, var(--c-text) 12%, transparent);
	border-radius: 999px;
	background: transparent;
	font-size: 0.8rem;
	color: var(--c-text-2);
	transition: all 0.18s ease;
	cursor: pointer;

	small {
		font-size: 0.72em;
		color: var(--c-text-3);
	}

	&:hover {
		border-color: color-mix(in srgb, var(--tag-color, var(--c-primary)) 55%, transparent);
		color: var(--tag-color, var(--c-primary));
	}

	&.is-active {
		border-color: transparent;
		background: var(--tag-color, var(--c-primary));
		color: #FFF;

		small {
			color: color-mix(in srgb, #FFF 82%, transparent);
		}
	}
}

.ispeak-sort {
	display: inline-flex;
	padding: 0.15em;
	border-radius: 999px;
	background: color-mix(in srgb, var(--c-text) 6%, transparent);
}

.ispeak-sort-item {
	padding: 0.25em 0.9em;
	border: none;
	border-radius: 999px;
	background: transparent;
	font-size: 0.78rem;
	color: var(--c-text-3);
	transition: all 0.18s ease;
	cursor: pointer;

	&.is-active {
		box-shadow: 0 1px 4px rgb(0 0 0 / 8%);
		background: var(--c-bg-1);
		color: var(--c-primary);
	}
}

.ispeak-warn {
	margin: 0;
	font-size: 0.78rem;
	color: var(--c-text-3);

	&.is-error {
		color: #E66;
	}
}

.ispeak-empty {
	padding: 2.5em 0;
	text-align: center;
	color: var(--c-text-3);
}

/* ---------------- 流 ---------------- */
.ispeak-feed {
	display: flex;
	flex-direction: column;
}

.ispeak-card {
	display: flex;
	gap: 0.9rem;
	padding: 1.1rem 1rem;
	border-radius: 12px;
	transition: background-color 0.2s ease;
	scroll-margin-top: 5rem;

	&:hover {
		background: color-mix(in srgb, var(--c-text) 3%, transparent);
	}

	/* 用一条极细的分隔线代替卡片边框，贴近参考页的流式观感 */
	& + & {
		border-top: 1px solid color-mix(in srgb, var(--c-text) 8%, transparent);
	}
}

.ispeak-avatar {
	flex: none;
	overflow: hidden;
	width: 48px;
	height: 48px;
	border: 1px solid color-mix(in srgb, var(--c-primary) 30%, transparent);
	border-radius: 50%;
	background: var(--c-bg-1);

	img {
		width: 100%;
		height: 100%;
		object-fit: cover;
	}
}

.ispeak-body {
	display: flex;
	flex: 1;
	flex-direction: column;
	min-width: 0;
}

.ispeak-head {
	display: flex;
	flex-wrap: wrap;
	align-items: center;
	gap: 0.5em;
	font-size: 0.85rem;
}

.ispeak-author {
	font-weight: 600;
	color: var(--c-text);
}

.ispeak-tag {
	padding: 0.05em 0.55em;
	border-radius: 999px;
	background: color-mix(in srgb, var(--tag-color, var(--c-primary)) 16%, transparent);
	font-size: 0.72rem;
	color: var(--tag-color, var(--c-primary));
}

.ispeak-time {
	font-size: 0.75rem;
	color: var(--c-text-3);

	&::before {
		content: "·";
		margin-right: 0.4em;
	}
}

.ispeak-title {
	margin: 0.45rem 0 0;
	font-size: 1rem;
	font-weight: 600;
}

.ispeak-blocks {
	margin-top: 0.4rem;
}

.ispeak-content {
	overflow-wrap: anywhere;
	margin: 0.5rem 0 0;
	font-size: 0.92rem;
	line-height: 1.75;
	white-space: pre-wrap;
	color: var(--c-text);
}

.ispeak-actions {
	display: flex;
	align-items: center;
	gap: 1rem;
	margin-top: 0.7rem;
}

.ispeak-action {
	display: inline-flex;
	align-items: center;
	gap: 0.3em;
	padding: 0;
	border: none;
	background: transparent;
	font-size: 0.78rem;
	color: var(--c-text-3);
	transition: color 0.18s ease;
	cursor: pointer;

	&:hover {
		color: var(--c-primary);
	}

	&.is-static {
		cursor: default;

		&:hover {
			color: var(--c-text-3);
		}
	}
}

.ispeak-more {
	align-self: center;
	margin-top: 0.4rem;
	padding: 0.5em 1.6em;
	border: 1px solid color-mix(in srgb, var(--c-text) 14%, transparent);
	border-radius: 999px;
	background: transparent;
	font-size: 0.85rem;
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

@media screen and (max-width: 640px) {
	/* 移动端没有外层留白，页面自己补出来 */
	.ispeak-page {
		padding: 0 0.9rem;
	}

	.ispeak-hero {
		padding: 1.2rem 1.1rem;
	}

	.ispeak-hero-title {
		font-size: 1.6rem;
	}

	.ispeak-hero-stats {
		gap: 0.9rem;
	}

	.ispeak-card {
		padding: 1rem 0.6rem;
	}
}
</style>
