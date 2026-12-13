<script setup lang="ts">
import type { NovelEntry, NovelSection } from '~/types/novel'

defineProps<{
	sections: NovelSection[]
}>()

const emit = defineEmits<{
	select: [entry: NovelEntry]
}>()

function openOverview(section: NovelSection) {
	if (!section.indexSlug)
		return
	emit('select', {
		slug: section.indexSlug,
		path: '',
		title: section.title,
		description: section.description,
		order: section.order,
	})
}
</script>

<template>
<div v-if="sections.length" class="novel-wiki">
	<section v-for="section in sections" :key="section.slug" class="wiki-section card">
		<header class="wiki-header">
			<h2 class="wiki-title text-creative">
				{{ section.title }}
			</h2>
			<span class="wiki-count">{{ section.entries.length }} 条</span>
			<UtilDate v-if="section.date" class="wiki-date" :date="section.date" />
			<button
				v-if="section.indexSlug"
				type="button"
				class="wiki-overview"
				@click="openOverview(section)"
			>
				概览
			</button>
		</header>

		<p v-if="section.description" class="wiki-desc">
			{{ section.description }}
		</p>

		<NovelEntryList :entries="section.entries" @select="emit('select', $event)" />
	</section>
</div>

<p v-else class="novel-empty">
	这本小说还没有 wiki 目录。在小说文件夹下新建 `wiki/` 并放入章节文件夹即可。
</p>
</template>

<style scoped>
.novel-wiki {
	display: grid;
	gap: 1rem;
}

.wiki-section {
	padding: 0.8em 1em;
}

.wiki-header {
	display: flex;
	align-items: center;
	gap: 0.6em;
	margin-bottom: 0.4em;
}

.wiki-title {
	font-size: 1.05em;
	color: var(--c-text);
}

.wiki-count {
	font-size: 0.75em;
	color: var(--c-text-3);
}

.wiki-date {
	font-size: 0.75em;
	color: var(--c-text-3);
}

.wiki-overview {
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

.wiki-desc {
	margin-bottom: 0.4em;
	font-size: 0.85em;
	color: var(--c-text-2);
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
