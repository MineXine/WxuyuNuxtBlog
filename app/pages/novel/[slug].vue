<script setup lang="ts">
/**
 * 小说详情（二级页）
 *
 * 筛选条 = 「wiki」（固定）+ 该小说根目录下每个文件夹（大章节，名称即文件夹名）。
 * - 选 wiki：按 wiki 下的文件夹分组列出条目（分类名同样是文件夹名）
 * - 选某卷：列出该卷目录下的章节
 * 条目链接指向 `/novel/…` 的 md 路径，由 [...slug].vue 渲染正文。
 */
import type { NovelTree } from '~~/server/api/novel/tree.get'

const route = useRoute()
const appConfig = useAppConfig()

/** 路由里的 slug（中文目录名会被编码） */
const slug = computed(() => {
	const raw = route.params.slug
	const value = Array.isArray(raw) ? raw[0] : raw
	try {
		return decodeURIComponent(value ?? '')
	}
	catch {
		return value ?? ''
	}
})

const { data: tree } = await useAsyncData(
	'novel_tree',
	() => $fetch<NovelTree>('/api/novel/tree'),
	{ default: () => ({ novels: [], error: '' }) },
)

/** 当前小说 */
const novel = computed(() => tree.value?.novels.find(item => item.slug === slug.value) ?? null)

if (!novel.value && !tree.value?.error)
	throw createError({ statusCode: 404, statusMessage: '没有这部小说', fatal: true })

useSeoMeta({
	title: () => `${novel.value?.name ?? '小说'} — ${appConfig.title}`,
	description: () => novel.value?.summary ?? '',
})

const layoutStore = useLayoutStore()
layoutStore.setAside(['blog-stats', 'blog-tech', 'blog-log'])

/** 当前选中的筛选（'wiki' 或卷目录名） */
const activeKey = ref('wiki')

/** 有 wiki 时才显示 wiki 项 */
const hasWiki = computed(() => {
	const novelValue = novel.value
	if (!novelValue)
		return false
	return novelValue.wiki.length > 0 || novelValue.wikiLoose.length > 0
})

watch(novel, (value) => {
	if (!value)
		return
	// 默认落在 wiki；没有 wiki 时落在第一卷
	activeKey.value = (value.wiki.length || value.wikiLoose.length) ? 'wiki' : (value.volumes[0]?.slug ?? 'wiki')
}, { immediate: true })

/** 当前选中卷 */
const activeVolume = computed(() => novel.value?.volumes.find(volume => volume.slug === activeKey.value) ?? null)

/**
 * 只取年月日（frontmatter 的 date 可能带时分秒）
 *
 * @param value 日期字符串
 * @returns YYYY-MM-DD 或空串
 */
function shortDate(value?: string): string {
	if (!value)
		return ''
	return value.slice(0, 10)
}

/** 当前的 wiki 总条目数 */
const wikiCount = computed(() => {
	const novelValue = novel.value
	if (!novelValue)
		return 0
	return novelValue.wiki.reduce((sum, group) => sum + group.items.length, 0) + novelValue.wikiLoose.length
})
</script>

<template>
<BlogHeader class="mobile-only" to="/" tag="h1" />

<div v-if="novel" class="novel-detail">
	<!-- 顶部：返回 + 书名 -->
	<NuxtLink to="/novel" class="novel-back">
		<Icon name="ph:arrow-left-bold" />
		书库
	</NuxtLink>

	<header class="novel-head">
		<h1 class="novel-title">
			{{ novel.name }}
		</h1>
		<p v-if="novel.summary" class="novel-summary">
			{{ novel.summary }}
		</p>
		<div class="novel-head-meta">
			<span><Icon name="ph:stack-bold" />{{ novel.counts.volumes }} 个大章节</span>
			<span><Icon name="ph:file-text-bold" />{{ novel.counts.docs }} 篇正文</span>
			<span><Icon name="ph:bookmarks-bold" />{{ novel.counts.wiki }} 条设定</span>
		</div>
	</header>

	<!-- 筛选条 -->
	<nav class="novel-filter" aria-label="目录筛选">
		<button
			v-if="hasWiki"
			type="button"
			class="novel-filter-item"
			:class="{ 'is-active': activeKey === 'wiki' }"
			@click="activeKey = 'wiki'"
		>
			<Icon name="ph:bookmarks-bold" />
			wiki
			<small>{{ wikiCount }}</small>
		</button>
		<button
			v-for="volume in novel.volumes"
			:key="volume.slug"
			type="button"
			class="novel-filter-item"
			:class="{ 'is-active': activeKey === volume.slug }"
			@click="activeKey = volume.slug"
		>
			{{ volume.name }}
			<small>{{ volume.items.length }}</small>
		</button>
	</nav>

	<!-- wiki：按文件夹分组 -->
	<section v-if="activeKey === 'wiki'" class="novel-panel">
		<template v-if="novel.wiki.length || novel.wikiLoose.length">
			<div v-for="group in novel.wiki" :key="group.slug" class="novel-group">
				<header class="novel-group-head">
					<h2 class="novel-group-title">
						{{ group.name }}
					</h2>
					<span class="novel-group-count">{{ group.items.length }}</span>
				</header>

				<ul v-if="group.items.length" class="novel-doc-list">
					<li v-for="doc in group.items" :key="doc.path">
						<NuxtLink :to="doc.path" class="novel-doc">
							<span class="novel-doc-title">{{ doc.title }}</span>
							<span v-if="doc.description" class="novel-doc-desc">{{ doc.description }}</span>
						</NuxtLink>
					</li>
				</ul>
				<p v-else class="novel-doc-empty">
					这个分类还没有条目
				</p>
			</div>

			<!-- wiki 根目录下直接放的条目 -->
			<div v-if="novel.wikiLoose.length" class="novel-group">
				<header class="novel-group-head">
					<h2 class="novel-group-title">
						未分类
					</h2>
					<span class="novel-group-count">{{ novel.wikiLoose.length }}</span>
				</header>
				<ul class="novel-doc-list">
					<li v-for="doc in novel.wikiLoose" :key="doc.path">
						<NuxtLink :to="doc.path" class="novel-doc">
							<span class="novel-doc-title">{{ doc.title }}</span>
							<span v-if="doc.description" class="novel-doc-desc">{{ doc.description }}</span>
						</NuxtLink>
					</li>
				</ul>
			</div>
		</template>

		<p v-else class="novel-doc-empty">
			这部小说还没有 wiki 内容
		</p>
	</section>

	<!-- 某一大章节 -->
	<section v-else-if="activeVolume" class="novel-panel">
		<ul v-if="activeVolume.items.length" class="novel-doc-list is-chapter">
			<li v-for="(doc, index) in activeVolume.items" :key="doc.path">
				<NuxtLink :to="doc.path" class="novel-doc is-chapter-row">
					<span class="novel-doc-index">{{ String(index + 1).padStart(2, '0') }}</span>
					<span class="novel-doc-title">{{ doc.title }}</span>
					<span class="novel-doc-meta">
						<span>{{ doc.words }} 字</span>
						<span v-if="shortDate(doc.date)">{{ shortDate(doc.date) }}</span>
					</span>
					<Icon name="ph:caret-right-bold" class="novel-doc-arrow" />
				</NuxtLink>
			</li>
		</ul>
		<p v-else class="novel-doc-empty">
			这一卷还没有章节
		</p>
	</section>
</div>
</template>

<style lang="scss" scoped>
.novel-detail {
	display: flex;
	flex-direction: column;
	gap: 1rem;
	min-height: 60vh;
	margin: 1rem;
}

.novel-back {
	display: inline-flex;
	align-items: center;
	align-self: flex-start;
	gap: 0.3em;
	font-size: 0.82rem;
	color: var(--c-text-3);
	transition: color 0.18s ease;

	&:hover {
		color: var(--c-primary);
	}
}

.novel-head {
	display: flex;
	flex-direction: column;
	gap: 0.4rem;
}

.novel-title {
	margin: 0;
	font-size: 1.6rem;
	font-weight: 800;
	color: var(--c-text);
}

.novel-summary {
	max-width: 46rem;
	margin: 0;
	font-size: 0.88rem;
	line-height: 1.7;
	color: var(--c-text-2);
}

.novel-head-meta {
	display: flex;
	flex-wrap: wrap;
	gap: 1rem;
	font-size: 0.78rem;
	color: var(--c-text-3);

	span {
		display: inline-flex;
		align-items: center;
		gap: 0.3em;
	}
}

/* 筛选条 */
.novel-filter {
	display: flex;
	flex-wrap: wrap;
	gap: 0.45rem;
	padding: 0.55rem;
	border: 1px solid color-mix(in srgb, var(--c-text) 10%, transparent);
	border-radius: 12px;
	background: var(--c-bg-1);
}

.novel-filter-item {
	display: inline-flex;
	align-items: center;
	gap: 0.35em;
	padding: 0.35em 0.9em;
	border: 1px solid transparent;
	border-radius: 999px;
	background: transparent;
	font-size: 0.82rem;
	color: var(--c-text-2);
	transition: all 0.18s ease;
	cursor: pointer;

	small {
		font-size: 0.72em;
		color: var(--c-text-3);
	}

	&:hover {
		background: color-mix(in srgb, var(--c-primary) 10%, transparent);
		color: var(--c-primary);
	}

	&.is-active {
		border-color: transparent;
		background: var(--c-primary);
		color: #FFF;

		small {
			color: color-mix(in srgb, #FFF 78%, transparent);
		}
	}
}

/* 面板 */
.novel-panel {
	display: flex;
	flex-direction: column;
	gap: 1.2rem;
}

.novel-group {
	display: flex;
	flex-direction: column;
	gap: 0.5rem;
}

.novel-group-head {
	display: flex;
	align-items: center;
	gap: 0.5em;
	padding-bottom: 0.35rem;
	border-bottom: 1px dashed color-mix(in srgb, var(--c-text) 14%, transparent);
}

.novel-group-title {
	margin: 0;
	font-size: 0.95rem;
	font-weight: 700;
	color: var(--c-text);
}

.novel-group-count {
	padding: 0.05em 0.45em;
	border-radius: 999px;
	background: color-mix(in srgb, var(--c-primary) 14%, transparent);
	font-size: 0.7rem;
	color: var(--c-primary);
}

/* 文档列表 */
.novel-doc-list {
	display: flex;
	flex-direction: column;
	margin: 0;
	padding: 0;
	list-style: none;
}

.novel-doc {
	display: flex;
	align-items: center;
	gap: 0.7rem;
	padding: 0.55rem 0.6rem;
	border-radius: 8px;
	color: inherit;
	transition: background-color 0.18s ease;

	&:hover {
		background: color-mix(in srgb, var(--c-text) 4%, transparent);

		.novel-doc-title {
			color: var(--c-primary);
		}

		.novel-doc-arrow {
			opacity: 1;
			transform: translateX(2px);
		}
	}
}

.novel-doc-index {
	flex: none;
	width: 1.6rem;
	font-size: 0.78rem;
	color: color-mix(in srgb, var(--c-primary) 55%, transparent);
	font-variant-numeric: tabular-nums;
}

.novel-doc-main {
	display: flex;
	flex: 1;
	flex-direction: column;
	gap: 0.1rem;
	min-width: 0;
}

.novel-doc-title {
	font-size: 0.88rem;
	color: var(--c-text);
	transition: color 0.18s ease;
}

.novel-doc-desc {
	overflow: hidden;
	font-size: 0.75rem;
	white-space: nowrap;
	text-overflow: ellipsis;
	color: var(--c-text-3);
}

.novel-doc-arrow {
	flex: none;
	opacity: 0;
	color: var(--c-text-3);
	transition: opacity 0.18s ease, transform 0.18s ease;
}

/* 章节行：编号 + 标题 + 右侧字数/日期 */
.novel-doc.is-chapter-row {
	flex-wrap: nowrap;
	gap: 0.75rem;
}

.novel-doc.is-chapter-row .novel-doc-title {
	flex: 1;
	overflow: hidden;
	min-width: 0;
	white-space: nowrap;
	text-overflow: ellipsis;
}

.novel-doc-meta {
	display: inline-flex;
	flex: none;
	align-items: center;
	gap: 0.5rem;
	font-size: 0.72rem;
	color: var(--c-text-3);

	span + span::before {
		content: "·";
		opacity: 0.6;
		margin-right: 0.5em;
	}
}

/* wiki 目录下没有编号，标题直接占满 */
.novel-panel .novel-doc-list:not(.is-chapter) .novel-doc {
	flex-direction: column;
	align-items: flex-start;
	gap: 0.15rem;
}

.novel-doc-empty {
	margin: 0;
	padding: 1.2rem 0.6rem;
	font-size: 0.8rem;
	color: var(--c-text-3);
}

@media screen and (max-width: 640px) {
	.novel-detail {
		padding: 0 0.9rem;
	}

	.novel-title {
		font-size: 1.35rem;
	}

	.novel-filter {
		gap: 0.35rem;
		padding: 0.45rem;
	}

	.novel-filter-item {
		padding: 0.3em 0.7em;
		font-size: 0.78rem;
	}
}
</style>
