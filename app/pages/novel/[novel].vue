<script setup lang="ts">
import type { NovelEntry, NovelFilterTab } from '~/types/novel'

definePageMeta({
	key: route => `novel:${route.params.novel}`,
})

const route = useRoute()
const slug = computed(() => {
	const value = route.params.novel
	return Array.isArray(value) ? value.join('/') : String(value ?? '')
})

const { data: detail } = await useAsyncData(
	`novel:${slug.value}`,
	() => queryNovelDocs(slug.value).then(docs => buildNovelDetail(slug.value, docs)),
)

if (!detail.value) {
	const event = useRequestEvent()
	event && setResponseStatus(event, 404)
}

useSeoMeta({
	title: () => detail.value?.title ?? '小说',
	description: () => detail.value?.description ?? '',
	ogType: 'article',
	ogImage: () => detail.value?.image,
})

const tabs = computed<NovelFilterTab[]>(() => [
	{ value: 'wiki', label: 'Wiki' },
	...(detail.value?.chapters ?? []).map(chapter => ({ value: chapter.slug, label: chapter.title })),
])

const tab = useHydratedQuery('novel-tab', useRouteQuery('tab', 'wiki'))
const entrySlug = useHydratedQuery('novel-entry', useRouteQuery('entry', ''))

const activeTab = computed({
	get: () => tabs.value.some(item => item.value === tab.value) ? tab.value : 'wiki',
	set: (value: string) => {
		tab.value = value
		entrySlug.value = ''
	},
})

const activeChapter = computed(() => detail.value?.chapters.find(chapter => chapter.slug === activeTab.value))
const selectedDoc = computed(() => entrySlug.value ? detail.value?.docMap[entrySlug.value] : undefined)
const selectedLabel = computed(() => selectedDoc.value?.title ?? '')
const chapterIntro = computed(() => {
	const indexSlug = activeChapter.value?.indexSlug
	return indexSlug ? detail.value?.docMap[indexSlug] : undefined
})

function openEntry(entry: NovelEntry) {
	entrySlug.value = entry.slug
}

function closeEntry() {
	entrySlug.value = ''
}
</script>

<template>
<template #aside>
	<WidgetBlogLog />
</template>

<div v-if="detail" class="novel-detail">
	<header class="novel-header card">
		<div class="novel-header-cover">
			<UtilImg
				v-if="detail.image"
				class="novel-header-img"
				:src="detail.image"
				:alt="detail.title"
				display-width="160"
				sizes="160px"
			/>
			<span v-else class="novel-header-mark text-creative">{{ detail.title.slice(0, 1) }}</span>
		</div>

		<div class="novel-header-main">
			<UtilLink class="novel-back" to="/novel">
				<Icon class="rtl-flip" name="tabler:arrow-left" />
				全部小说
			</UtilLink>

			<h1 class="novel-name text-creative">
				{{ detail.title }}
			</h1>

			<p v-if="detail.description" class="novel-intro">
				{{ detail.description }}
			</p>

			<div class="novel-meta">
				<span class="novel-status" :class="detail.status">{{ getNovelStatusLabel(detail.status) }}</span>
				<span><Icon name="tabler:book-2" />{{ detail.chapterCount }} 章</span>
				<span><Icon name="tabler:notebook" />{{ detail.wikiCount }} 条 wiki</span>
				<span><Icon name="tabler:files" />{{ detail.entryCount }} 篇</span>
				<UtilDate v-if="detail.updated" :date="detail.updated" icon="tabler:clock-edit" />
			</div>

			<div v-if="detail.tags.length" class="novel-tags">
				<span v-for="tag in detail.tags" :key="tag">#{{ tag }}</span>
			</div>
		</div>
	</header>

	<NovelFilter v-model="activeTab" :tabs="tabs" />

	<section id="novel-content" class="novel-content">
		<NovelReader
			v-if="selectedDoc"
			:doc="selectedDoc"
			:label="selectedLabel"
			@back="closeEntry"
		/>

		<NovelWikiPanel
			v-else-if="activeTab === 'wiki'"
			:sections="detail.wiki"
			@select="openEntry"
		/>

		<section v-else-if="activeChapter" class="novel-chapter">
			<header class="chapter-header">
				<h2 class="chapter-title text-creative">
					{{ activeChapter.title }}
				</h2>
			<p v-if="activeChapter.description" class="chapter-desc">
				{{ activeChapter.description }}
			</p>
			<UtilDate v-if="activeChapter.date" class="chapter-date" :date="activeChapter.date" />
		</header>

			<ContentRenderer
				v-if="chapterIntro"
				:value="chapterIntro"
				class="article chapter-intro"
				tag="article"
			/>

			<NovelEntryList :entries="activeChapter.entries" @select="openEntry" />
		</section>

		<ZError
			v-else
			icon="line-md:document-delete-twotone"
			title="没有可显示的内容"
		/>
	</section>
</div>

<ZError
	v-else
	icon="line-md:document-delete-twotone"
	title="小说不存在"
/>
</template>

<style scoped>
.novel-detail {
	margin: 1rem;
}

.novel-header {
	display: flex;
	gap: 1.2em;
	padding: 1em;
}

.novel-header-cover {
	display: grid;
	flex-shrink: 0;
	place-items: center;
	overflow: hidden;
	width: 7.5em;
	aspect-ratio: 2 / 3;
	border-radius: 0.6em;
	background-image: linear-gradient(160deg, var(--c-primary-soft), var(--c-bg-2) 70%);

	> .novel-header-img {
		display: block;
		width: 100%;
		height: 100%;
		object-fit: cover;
	}

	> .novel-header-mark {
		font-size: 3em;
		color: var(--c-primary);
	}
}

.novel-header-main {
	display: flex;
	flex-direction: column;
	gap: 0.4em;
	min-width: 0;
}

.novel-back {
	display: inline-flex;
	align-items: center;
	gap: 0.3em;
	width: fit-content;
	font-size: 0.75em;
	color: var(--c-text-3);
	transition: color 0.2s;

	&:hover {
		color: var(--c-primary);
	}
}

.novel-name {
	font-size: clamp(1.5rem, 4vw, 2.1rem);
	line-height: 1.2;
	color: var(--c-text);
}

.novel-intro {
	max-width: 40em;
	font-size: 0.88em;
	line-height: 1.6;
	color: var(--c-text-2);
}

.novel-meta {
	display: flex;
	flex-wrap: wrap;
	align-items: center;
	gap: 0.3em 0.9em;
	font-size: 0.78em;
	color: var(--c-text-3);
}

.novel-status {
	padding: 0.1em 0.5em;
	border-radius: 1em;
	background-color: var(--c-bg-soft);

	&.ongoing {
		background-color: var(--c-primary-soft);
		color: var(--c-primary);
	}

	&.completed {
		background-color: var(--c-success-soft);
		color: var(--c-success);
	}
}

.novel-tags {
	display: flex;
	flex-wrap: wrap;
	gap: 0.3em 0.6em;
	font-size: 0.75em;
	color: var(--c-primary);
}

.novel-content {
	min-height: 40vh;
}

.chapter-header {
	padding: 0.5em 0 0.8em;
}

.chapter-title {
	font-size: 1.3em;
	color: var(--c-text);
}

.chapter-date {
	display: block;
	margin-top: 0.3em;
	font-size: 0.78em;
	color: var(--c-text-3);
}

.chapter-desc {
	margin-top: 0.3em;
	font-size: 0.88em;
	color: var(--c-text-2);
}

.chapter-intro {
	margin: 0 0 1rem;
	font-size: 0.95em;
	color: var(--c-text-1);
}

@media (max-width: 528px) {
	.novel-header {
		gap: 0.8em;
		padding: 0.8em;
	}

	.novel-header-cover {
		width: 5.5em;
	}
}
</style>
