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

	<p v-if="tree?.error" class="novel-warn">
		{{ tree.error }}
	</p>

	<div v-if="!novels.length" class="novel-empty">
		<p>书库还空着。</p>
		<p class="novel-empty-hint">
			在 <code>content/novel/</code> 下新建一个文件夹（文件夹名就是书名），再放 <code>index.md</code> 与卷目录即可。
		</p>
	</div>

	<!-- 小说卡片 -->
	<div v-else class="novel-grid">
		<NuxtLink
			v-for="novel in novels"
			:key="novel.slug"
			:to="`/novel/${encodeURIComponent(novel.slug)}`"
			class="novel-card"
		>
			<div class="novel-cover" :class="{ 'has-image': !!novel.cover }">
				<img v-if="novel.cover" :src="novel.cover" :alt="novel.name" loading="lazy">
				<span v-else class="novel-cover-fallback">{{ novel.name.slice(0, 1) }}</span>
			</div>

			<div class="novel-card-body">
				<h2 class="novel-card-title">
					{{ novel.name }}
				</h2>
				<p v-if="novel.summary" class="novel-card-summary">
					{{ novel.summary }}
				</p>
				<p v-else class="novel-card-summary is-muted">
					暂无简介
				</p>

				<div class="novel-card-meta">
					<span><Icon name="ph:stack-bold" />{{ novel.counts.volumes }} 卷</span>
					<span><Icon name="ph:file-text-bold" />{{ novel.counts.docs }} 篇</span>
					<span v-if="novel.counts.wiki"><Icon name="ph:bookmarks-bold" />{{ novel.counts.wiki }} 条设定</span>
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

/* 卡片网格 */
.novel-grid {
	display: grid;
	grid-template-columns: repeat(auto-fill, minmax(min(100%, 17rem), 1fr));
	gap: 1rem;
}

.novel-card {
	display: flex;
	flex-direction: column;
	overflow: hidden;
	border: 1px solid color-mix(in srgb, var(--c-text) 10%, transparent);
	border-radius: 14px;
	background: var(--c-bg-1);
	transition: border-color 0.2s ease, transform 0.2s ease, box-shadow 0.2s ease;

	&:hover {
		border-color: color-mix(in srgb, var(--c-primary) 45%, transparent);
		box-shadow: 0 8px 24px -12px color-mix(in srgb, var(--c-primary) 40%, transparent);
		transform: translateY(-2px);
	}
}

.novel-cover {
	display: flex;
	align-items: center;
	justify-content: center;
	position: relative;
	overflow: hidden;
	aspect-ratio: 3 / 2;
	background:
		radial-gradient(circle at 70% 20%, color-mix(in srgb, var(--c-primary) 26%, transparent), transparent 60%),
		color-mix(in srgb, var(--c-primary) 8%, var(--c-bg-2, var(--c-bg-1)));

	img {
		width: 100%;
		height: 100%;
		object-fit: cover;
	}
}

.novel-cover-fallback {
	font-size: 2.6rem;
	font-weight: 800;
	letter-spacing: 0.1em;
	color: color-mix(in srgb, var(--c-primary) 60%, transparent);
}

.novel-card-body {
	display: flex;
	flex: 1;
	flex-direction: column;
	gap: 0.35rem;
	padding: 0.9rem 1rem 1rem;
}

.novel-card-title {
	margin: 0;
	font-size: 1.05rem;
	font-weight: 700;
	color: var(--c-text);
}

.novel-card-summary {
	display: -webkit-box;
	flex: 1;
	overflow: hidden;
	margin: 0;
	font-size: 0.82rem;
	-webkit-line-clamp: 2;
	line-height: 1.6;
	color: var(--c-text-2);
	-webkit-box-orient: vertical;

	&.is-muted {
		color: var(--c-text-3);
	}
}

.novel-card-meta {
	display: flex;
	flex-wrap: wrap;
	gap: 0.8rem;
	margin-top: 0.3rem;
	padding-top: 0.55rem;
	border-top: 1px solid color-mix(in srgb, var(--c-text) 7%, transparent);
	font-size: 0.75rem;
	color: var(--c-text-3);

	span {
		display: inline-flex;
		align-items: center;
		gap: 0.25em;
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
