<script setup lang="ts">
/**
 * 小说书库（一级页）
 *
 * 数据来自 `/api/novel/tree`：扫描 `content/novel/` 的目录结构，
 * 每个子目录就是一部小说。点卡片进入 `/novel/{slug}` 看它的章节与 wiki。
 */
import type { NovelTree } from '~~/server/api/novel/tree.get'

const appConfig = useAppConfig()
useSeoMeta({
	title: '小说',
	description: `长篇与短篇的存放处 — ${appConfig.title}`,
})

const layoutStore = useLayoutStore()
layoutStore.setAside(['blog-stats', 'blog-tech', 'blog-log'])

const { data: tree } = await useAsyncData(
	'novel_tree',
	() => $fetch<NovelTree>('/api/novel/tree'),
	{ default: () => ({ novels: [], error: '' }) },
)

/** 小说列表 */
const novels = computed(() => tree.value?.novels ?? [])

/**
 * 字数格式化：过万折成「X万」
 *
 * @param count 字数
 * @returns 展示文本
 */
function formatWords(count: number): string {
	return count >= 10000 ? `${(count / 10000).toFixed(1)}万` : String(count)
}

/** 篇幅筛选（全部 / 长篇 / 短篇） */
const activeLength = ref<'all' | '长篇' | '短篇'>('all')

/** 筛选按钮（带各类计数） */
const lengthOptions = computed(() => {
	const all = novels.value
	return [
		{ value: 'all' as const, label: '全部', count: all.length },
		{ value: '长篇' as const, label: '长篇', count: all.filter(item => item.length === '长篇').length },
		{ value: '短篇' as const, label: '短篇', count: all.filter(item => item.length === '短篇').length },
	]
})

/** 当前筛选下的列表（后端已按置顶 + 日期排好序） */
const visibleNovels = computed(() => activeLength.value === 'all'
	? novels.value
	: novels.value.filter(item => item.length === activeLength.value))

/** 总统计 */
const stats = computed(() => ({
	novels: novels.value.length,
	volumes: novels.value.reduce((sum, novel) => sum + novel.counts.volumes, 0),
	docs: novels.value.reduce((sum, novel) => sum + novel.counts.docs + novel.counts.wiki, 0),
}))
</script>

<template>
<BlogHeader class="mobile-only" to="/" tag="h1" />

<div class="novel-page">
	<!-- Hero -->
	<section class="novel-hero">
		<div class="novel-hero-inner">
			<span class="novel-hero-eyebrow">
				<Icon name="ph:book-open-text-bold" />
				书库
			</span>
			<h1 class="novel-hero-title">
				小说
			</h1>
			<p class="novel-hero-desc">
				长篇与短篇，按卷按章慢慢读
			</p>
			<div class="novel-hero-stats">
				<span class="novel-stat">
					<Icon name="ph:books-bold" />
					<b>{{ stats.novels }}</b>
					<small>部作品</small>
				</span>
				<span class="novel-stat">
					<Icon name="ph:stack-bold" />
					<b>{{ stats.volumes }}</b>
					<small>个大章节</small>
				</span>
				<span class="novel-stat">
					<Icon name="ph:file-text-bold" />
					<b>{{ stats.docs }}</b>
					<small>篇内容</small>
				</span>
			</div>
		</div>
	</section>

	<!-- 篇幅筛选 -->
	<div v-if="novels.length" class="novel-filter" aria-label="篇幅筛选">
		<button
			v-for="option in lengthOptions"
			:key="option.value"
			type="button"
			class="novel-filter-item"
			:class="{ 'is-active': activeLength === option.value }"
			@click="activeLength = option.value"
		>
			{{ option.label }}
			<small>{{ option.count }}</small>
		</button>
	</div>

	<p v-if="tree?.error" class="novel-warn">
		{{ tree.error }}
	</p>

	<div v-if="novels.length && !visibleNovels.length" class="novel-empty">
		<p>这个分类下还没有作品</p>
	</div>

	<div v-if="!novels.length" class="novel-empty">
		<p>书库还空着。</p>
		<p class="novel-empty-hint">
			在 <code>content/novel/</code> 下新建一个文件夹（文件夹名就是书名），再放 <code>index.md</code> 与卷目录即可。
		</p>
	</div>

	<!-- 小说列表（横向卡片：左封面 + 右书名/最近更新/统计） -->
	<div v-else class="novel-list">
		<NuxtLink
			v-for="novel in visibleNovels"
			:key="novel.slug"
			:to="`/novel/${encodeURIComponent(novel.slug)}`"
			class="novel-item"
		>
			<div class="novel-cover" :class="{ 'has-image': !!novel.cover }">
				<img
					v-if="novel.cover"
					:src="novel.cover"
					:alt="novel.name"
					width="144"
					height="192"
					loading="lazy"
					decoding="async"
				>
				<span v-else class="novel-cover-fallback">{{ novel.name.slice(0, 1) }}</span>
			</div>

			<div class="novel-item-body">
				<div class="novel-item-head">
					<span v-if="novel.pinned" class="novel-item-pin">
						<Icon name="ph:push-pin-fill" />
						置顶
					</span>
					<h2 class="novel-item-title">
						{{ novel.name }}
					</h2>
					<span class="novel-item-length">{{ novel.length }}</span>
					<span v-if="novel.hidden" class="novel-item-badge">已隐藏</span>
				</div>

				<p v-if="novel.latest" class="novel-item-latest">
					最近更新：{{ novel.latest.title }}
				</p>
				<p v-else class="novel-item-latest is-muted">
					还没有章节
				</p>

				<p v-if="novel.summary" class="novel-item-summary">
					{{ novel.summary }}
				</p>

				<div class="novel-item-meta">
					<span>{{ novel.counts.docs }} 章</span>
					<span>{{ formatWords(novel.wordCount) }} 字</span>
					<span>{{ novel.counts.volumes }} 卷</span>
					<span class="novel-item-meta-status" :class="{ 'is-done': novel.status.includes('完结') }">{{ novel.status }}</span>
					<span v-if="novel.counts.wiki">{{ novel.counts.wiki }} 条设定</span>
				</div>
			</div>
		</NuxtLink>
	</div>
</div>
</template>

<style lang="scss" scoped>
.novel-page {
	display: flex;
	flex-direction: column;
	gap: 1.1rem;
	min-height: 60vh;
	margin: 1rem;
}

/* Hero —— 与说说页同一套版式，换成书系的靛蓝调 */
.novel-hero {
	display: flex;
	align-items: center;
	position: relative;
	overflow: hidden;
	min-height: 10.5rem;
	padding: 1.5rem 2rem;
	border: 1px solid color-mix(in srgb, var(--c-primary) 20%, transparent);
	border-radius: 16px;
	background:
		radial-gradient(circle at 88% 12%, color-mix(in srgb, var(--c-primary) 30%, transparent), transparent 58%),
		radial-gradient(circle at 8% 92%, color-mix(in srgb, var(--c-primary) 14%, transparent), transparent 62%),
		color-mix(in srgb, var(--c-primary) 6%, var(--c-bg-1));

	&::after {
		content: "";
		position: absolute;
		right: -3rem;
		bottom: -4rem;
		width: 14rem;
		height: 14rem;
		border-radius: 50%;
		background: color-mix(in srgb, var(--c-primary) 12%, transparent);
		pointer-events: none;
	}
}

.novel-hero-inner {
	display: flex;
	flex-direction: column;
	align-items: flex-start;
	gap: 0.5rem;
	position: relative;
	z-index: 1;
}

.novel-hero-eyebrow {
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

.novel-hero-title {
	margin: 0.1rem 0 0;
	font-size: 1.9rem;
	font-weight: 800;
	line-height: 1.2;
	color: var(--c-text);
}

.novel-hero-desc {
	margin: 0;
	font-size: 0.85rem;
	color: color-mix(in srgb, var(--c-text) 62%, transparent);
}

.novel-hero-stats {
	display: flex;
	flex-wrap: wrap;
	gap: 1.4rem;
	margin-top: 0.5rem;
	padding-top: 0.7rem;
	border-top: 1px dashed color-mix(in srgb, var(--c-primary) 26%, transparent);
}

.novel-stat {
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

.novel-warn {
	margin: 0;
	font-size: 0.8rem;
	color: #E66;
}

.novel-empty {
	padding: 2rem 0;
	text-align: center;
	color: var(--c-text-3);

	.novel-empty-hint {
		margin-top: 0.6em;
		font-size: 0.8em;

		code {
			padding: 0.1em 0.4em;
			border-radius: 4px;
			background: color-mix(in srgb, var(--c-text) 8%, transparent);
		}
	}
}

/* 篇幅筛选条 */
.novel-filter {
	display: flex;
	flex-wrap: wrap;
	gap: 0.4rem;
}

.novel-filter-item {
	display: inline-flex;
	align-items: center;
	gap: 0.35em;
	padding: 0.3em 0.9em;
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
		border-color: color-mix(in srgb, var(--c-primary) 55%, transparent);
		color: var(--c-primary);
	}

	&.is-active {
		border-color: transparent;
		background: var(--c-primary);
		color: #FFF;

		small {
			color: color-mix(in srgb, #FFF 80%, transparent);
		}
	}
}

/* 小说列表：一行一个的横向卡片 */
.novel-list {
	display: flex;
	flex-direction: column;
	gap: 0.7rem;
}

.novel-item {
	display: flex;
	gap: 1rem;
	padding: 0.95rem 1.1rem;
	border: 1px solid color-mix(in srgb, var(--c-text) 9%, transparent);
	border-radius: 12px;
	background: var(--c-bg-1);
	transition: border-color 0.2s ease, box-shadow 0.2s ease;

	&:hover {
		border-color: color-mix(in srgb, var(--c-primary) 42%, transparent);
		box-shadow: 0 6px 20px -14px color-mix(in srgb, var(--c-primary) 45%, transparent);

		.novel-item-title {
			color: var(--c-primary);
		}
	}
}

/* 竖版小封面（3:4） */
.novel-cover {
	display: flex;
	flex: none;
	align-items: center;
	justify-content: center;
	overflow: hidden;
	width: 4.5rem;
	aspect-ratio: 3 / 4;
	border-radius: 6px;
	background:
		radial-gradient(circle at 70% 20%, color-mix(in srgb, var(--c-primary) 24%, transparent), transparent 60%),
		color-mix(in srgb, var(--c-primary) 7%, var(--c-bg-2, var(--c-bg-1)));

	img {
		width: 100%;
		height: 100%;
		object-fit: cover;
	}
}

.novel-cover-fallback {
	font-size: 1.7rem;
	font-weight: 800;
	color: color-mix(in srgb, var(--c-primary) 55%, transparent);
}

.novel-item-body {
	display: flex;
	flex: 1;
	flex-direction: column;
	gap: 0.25rem;
	min-width: 0;
}

.novel-item-head {
	display: flex;
	flex-wrap: wrap;
	align-items: center;
	gap: 0.5em;
}

.novel-item-title {
	margin: 0;
	font-size: 1.02rem;
	font-weight: 700;
	color: var(--c-text);
	transition: color 0.18s ease;
}

.novel-item-pin {
	display: inline-flex;
	align-items: center;
	gap: 0.2em;
	padding: 0.05em 0.45em;
	border-radius: 4px;
	background: color-mix(in srgb, var(--c-primary) 16%, transparent);
	font-size: 0.68rem;
	color: var(--c-primary);
}

.novel-item-length {
	padding: 0.05em 0.45em;
	border-radius: 4px;
	background: color-mix(in srgb, var(--c-text) 8%, transparent);
	font-size: 0.68rem;
	color: var(--c-text-3);
}

.novel-item-badge {
	padding: 0.05em 0.45em;
	border-radius: 4px;
	background: color-mix(in srgb, var(--c-text) 10%, transparent);
	font-size: 0.68rem;
	color: var(--c-text-3);
}

.novel-item-status {
	padding: 0.05em 0.5em;
	border-radius: 999px;
	background: color-mix(in srgb, var(--c-primary) 14%, transparent);
	font-size: 0.68rem;
	color: var(--c-primary);

	&.is-done {
		background: color-mix(in srgb, var(--c-text) 10%, transparent);
		color: var(--c-text-3);
	}
}

.novel-item-latest {
	overflow: hidden;
	margin: 0;
	font-size: 0.8rem;
	white-space: nowrap;
	text-overflow: ellipsis;
	color: var(--c-text-2);

	&.is-muted {
		color: var(--c-text-3);
	}
}

.novel-item-summary {
	display: -webkit-box;
	overflow: hidden;
	margin: 0.1rem 0 0;
	font-size: 0.78rem;
	-webkit-line-clamp: 1;
	line-height: 1.55;
	color: var(--c-text-3);
	-webkit-box-orient: vertical;
}

.novel-item-meta {
	display: flex;
	flex-wrap: wrap;
	align-items: center;
	gap: 0.75rem;
	margin-top: 0.35rem;
	font-size: 0.74rem;
	color: var(--c-text-3);

	span {
		display: inline-flex;
		align-items: center;
		position: relative;
	}

	/* 竖线分隔，贴近参考稿 */
	span + span::before {
		content: "";
		position: absolute;
		left: -0.38rem;
		width: 1px;
		height: 0.7em;
		background: color-mix(in srgb, var(--c-text) 18%, transparent);
	}
}

@media screen and (max-width: 640px) {
	.novel-page {
		padding: 0 0.9rem;
	}

	.novel-hero {
		min-height: 9rem;
		padding: 1.2rem 1.1rem;
	}

	.novel-hero-title {
		font-size: 1.6rem;
	}
}
</style>
