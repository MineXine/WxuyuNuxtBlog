<script setup lang="ts">
import type { NovelEntry, NovelFilterTab, NovelSection } from '~/types/novel'
import { joinURL, withLeadingSlash, withTrailingSlash } from 'ufo'

type WikiGroupKey = 'worldview' | 'character'

interface WikiGroup {
	key: WikiGroupKey
	title: string
	icon: string
	entries: NovelEntry[]
}

const props = defineProps<{
	sections: NovelSection[]
}>()

const emit = defineEmits<{
	select: [entry: NovelEntry]
}>()

const DEFAULT_FRAME = '/image/PageImageAssets/wiki/hongmengjie-card-border.design/assets/hongmengjie-card-border.jpg'
const VISIBLE_LIMIT = 5

const activeGroupModel = ref<string>('worldview')
const activeGroup = computed<WikiGroupKey>(() => activeGroupModel.value === 'character' ? 'character' : 'worldview')
const expanded = ref<Record<WikiGroupKey, boolean>>({
	worldview: false,
	character: false,
})

const baseURL = withTrailingSlash(withLeadingSlash(useRuntimeConfig().app.baseURL))

function assetUrl(path?: string) {
	return joinURL(baseURL, path || DEFAULT_FRAME)
}

function toWorldEntry(entry: NovelEntry, section: NovelSection): NovelEntry {
	return {
		...entry,
		world: entry.world || section.title,
	}
}

const worldviewEntries = computed<NovelEntry[]>(() => {
	const overviews = props.sections
		.filter(section => section.indexSlug)
		.map(section => ({
			slug: section.indexSlug!,
			path: '',
			title: `${section.title} · 概览`,
			description: section.description,
			order: -1,
			world: section.title,
		}))

	const entries = props.sections.flatMap(section => section.entries
		.filter(entry => (entry.kind ?? 'worldview') !== 'character')
		.map(entry => toWorldEntry(entry, section)))

	return [...overviews, ...entries].sort((a, b) => a.order - b.order || a.title.localeCompare(b.title, 'zh-CN'))
})

const characterEntries = computed<NovelEntry[]>(() => props.sections.flatMap(section => section.entries
	.filter(entry => entry.kind === 'character')
	.map(entry => ({
		...toWorldEntry(entry, section),
		frame: entry.frame || DEFAULT_FRAME,
	}))))

const groups = computed<WikiGroup[]>(() => [
	{
		key: 'worldview',
		title: '世界观',
		icon: 'tabler:book-2',
		entries: worldviewEntries.value,
	},
	{
		key: 'character',
		title: '角色',
		icon: 'tabler:cards',
		entries: characterEntries.value,
	},
])

const wikiTabs = computed<NovelFilterTab[]>(() => groups.value.map(group => ({
	value: group.key,
	label: `${group.title} · ${group.entries.length}`,
})))

const activeGroupData = computed(() => groups.value.find(group => group.key === activeGroup.value) ?? groups.value[0]!)
const visibleEntries = computed(() => expanded.value[activeGroup.value]
	? activeGroupData.value.entries
	: activeGroupData.value.entries.slice(0, VISIBLE_LIMIT))
const hasMore = computed(() => activeGroupData.value.entries.length > VISIBLE_LIMIT)

function toggleGroup() {
	expanded.value[activeGroup.value] = !expanded.value[activeGroup.value]
}
</script>

<template>
<div v-if="sections.length" class="novel-wiki">
	<NovelFilter v-model="activeGroupModel" :tabs="wikiTabs" />

	<section class="wiki-panel card">
		<header class="wiki-header">
			<Icon class="wiki-icon" :name="activeGroupData.icon" />
			<h2 class="wiki-title text-creative">
				{{ activeGroupData.title }}
			</h2>
			<span class="wiki-count">{{ activeGroupData.entries.length }} 条</span>
			<button
				v-if="hasMore"
				type="button"
				class="wiki-toggle"
				@click="toggleGroup"
			>
				{{ expanded[activeGroup] ? '收起' : '全部' }}
			</button>
		</header>

		<div v-if="activeGroupData.entries.length" class="wiki-grid">
			<template v-for="entry in visibleEntries" :key="entry.slug">
				<button
					v-if="activeGroup === 'character'"
					type="button"
					class="wiki-character-card"
					:aria-label="`查看角色：${entry.title}`"
					@click="emit('select', entry)"
				>
					<span
						class="character-frame"
						:style="{ backgroundImage: `url('${assetUrl(entry.frame)}')` }"
						aria-hidden="true"
					/>
					<span v-if="entry.image" class="character-portrait">
						<UtilImg
							class="character-image"
							:src="entry.image"
							:alt="entry.title"
							display-width="160"
						/>
					</span>
					<span v-else class="character-portrait character-portrait--fallback">
						{{ entry.title.slice(0, 1) }}
					</span>
					<span class="character-meta">
						<strong>{{ entry.title }}</strong>
						<small>{{ entry.world }}</small>
					</span>
				</button>

				<button
					v-else
					type="button"
					class="wiki-card"
					:aria-label="`查看：${entry.title}`"
					@click="emit('select', entry)"
				>
					<Icon class="wiki-card-icon" name="tabler:file-text" />
					<strong class="wiki-card-title">{{ entry.title }}</strong>
					<span v-if="entry.description" class="wiki-card-desc">{{ entry.description }}</span>
					<small v-if="entry.world" class="wiki-card-world">{{ entry.world }}</small>
				</button>
			</template>

			<button
				v-if="hasMore && !expanded[activeGroup]"
				type="button"
				class="wiki-more-card"
				@click="toggleGroup"
			>
				<Icon name="tabler:dots" />
				<strong>更多</strong>
				<small>还有 {{ activeGroupData.entries.length - VISIBLE_LIMIT }} 条</small>
			</button>
		</div>

		<p v-else class="novel-empty">
			{{ activeGroup === 'character' ? '这本小说还没有角色条目。' : '这本小说还没有世界观条目。' }}
		</p>
	</section>
</div>

<p v-else class="novel-empty">
	这本小说还没有 wiki 目录。在小说文件夹下新建 `wiki/` 并放入章节文件夹即可。
</p>
</template>

<style scoped>
.novel-wiki {
	display: grid;
	gap: 0.8rem;
}

.novel-wiki :deep(.novel-filter) {
	top: 3.2rem;
	margin: 0.8rem 0 0;
}

.wiki-panel {
	min-width: 0;
	padding: 0.9em 1em 1em;
}

.wiki-header {
	display: flex;
	align-items: center;
	gap: 0.5em;
	margin-bottom: 0.8em;
}

.wiki-icon {
	color: var(--c-primary);
}

.wiki-title {
	margin: 0;
	font-size: 1.05em;
	color: var(--c-text);
}

.wiki-count {
	font-size: 0.75em;
	color: var(--c-text-3);
}

.wiki-toggle {
	margin-inline-start: auto;
	padding: 0.15em 0.6em;
	border-radius: 1em;
	background-color: var(--c-primary-soft);
	font-size: 0.75em;
	color: var(--c-primary);
	transition: opacity 0.2s;

	&:hover {
		opacity: 0.8;
	}
}

.wiki-grid {
	display: grid;
	grid-template-columns: repeat(3, minmax(0, 1fr));
	gap: 0.6em;
}

.wiki-card,
.wiki-more-card,
.wiki-character-card {
	min-width: 0;
	aspect-ratio: 3 / 4;
	border-radius: 0.6em;
	text-align: start;
	transition:
		transform 0.2s,
		border-color 0.2s,
		background-color 0.2s;
	cursor: pointer;

	&:hover,
	&:focus-visible {
		transform: translateY(-2px);
	}
}

.wiki-card {
	display: flex;
	flex-direction: column;
	gap: 0.3em;
	overflow: hidden;
	padding: 0.65em;
	border: 1px solid var(--c-border);
	background-color: var(--c-bg-2);
	color: var(--c-text-1);

	&:hover,
	&:focus-visible {
		border-color: var(--c-primary);
	}
}

.wiki-card-icon {
	font-size: 1.1em;
	color: var(--c-primary);
}

.wiki-card-title {
	overflow: hidden;
	font-size: 0.88em;
	white-space: nowrap;
	text-overflow: ellipsis;
}

.wiki-card-desc {
	display: -webkit-box;
	overflow: hidden;
	font-size: 0.72em;
	-webkit-line-clamp: 3;
	line-height: 1.45;
	color: var(--c-text-3);
	-webkit-box-orient: vertical;
}

.wiki-card-world {
	margin-top: auto;
	font-size: 0.68em;
	color: var(--c-primary);
}

.wiki-character-card {
	display: block;
	position: relative;
	overflow: hidden;
	padding: 0;
	border: 0;
	background-color: #070C18;
}

.character-frame {
	position: absolute;
	inset: 0;
	background-position: center;
	background-repeat: no-repeat;
	background-size: 100% 100%;
	pointer-events: none;
	z-index: 2;
}

.character-portrait {
	display: grid;
	place-items: center;
	position: absolute;
	overflow: hidden;
	inset: 7% 8% 7%;
	border-radius: 0.35em;
	background: linear-gradient(135deg, #111D38, #060A14);
	z-index: 1;
}

.character-portrait--fallback {
	font-family: serif;
	font-size: 2.6em;
	color: rgb(255 255 255 / 78%);
}

.character-image {
	width: 100%;
	height: 100%;
	object-fit: cover;
}

.character-meta {
	display: grid;
	gap: 0.1em;
	position: absolute;
	inset: auto 12% 10%;
	padding: 0.35em 0.45em;
	border-radius: 0.35em;
	background-color: rgb(5 9 18 / 74%);
	backdrop-filter: blur(6px);
	z-index: 3;

	> strong {
		overflow: hidden;
		font-size: 0.8em;
		white-space: nowrap;
		text-overflow: ellipsis;
		color: #F4F7FF;
	}

	> small {
		overflow: hidden;
		font-size: 0.65em;
		white-space: nowrap;
		text-overflow: ellipsis;
		color: #9BB8FF;
	}
}

.wiki-more-card {
	display: grid;
	place-content: center;
	justify-items: center;
	gap: 0.25em;
	border: 1px dashed var(--c-primary);
	background-color: var(--c-primary-soft);
	color: var(--c-primary);

	> svg {
		font-size: 1.2em;
	}

	> strong {
		font-size: 0.85em;
	}

	> small {
		opacity: 0.8;
		font-size: 0.65em;
	}
}

.novel-empty {
	padding: 1.5em;
	border-radius: 0.5em;
	background-color: var(--c-bg-2);
	font-size: 0.9em;
	text-align: center;
	color: var(--c-text-3);
}
</style>
