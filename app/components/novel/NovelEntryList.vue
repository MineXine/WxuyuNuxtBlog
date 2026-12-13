<script setup lang="ts">
import type { NovelEntry } from '~/types/novel'

defineProps<{
	entries: NovelEntry[]
}>()

const emit = defineEmits<{
	select: [entry: NovelEntry]
}>()
</script>

<template>
<menu v-if="entries.length" class="novel-entry-list">
	<li v-for="entry in entries" :key="entry.slug">
		<button type="button" class="novel-entry" @click="emit('select', entry)">
			<Icon class="entry-icon" name="tabler:file-text" />
			<span class="entry-main">
				<span class="entry-title">{{ entry.title }}</span>
				<span v-if="entry.description" class="entry-desc">{{ entry.description }}</span>
			</span>
			<UtilDate v-if="entry.date" class="entry-date" :date="entry.date" />
			<Icon class="entry-arrow rtl-flip" name="tabler:chevron-right" />
		</button>
	</li>
</menu>

<p v-else class="novel-empty">
	这一部分还没有内容。
</p>
</template>

<style scoped>
.novel-entry-list {
	display: grid;
	gap: 0.2em;
}

.novel-entry {
	display: flex;
	align-items: center;
	gap: 0.6em;
	width: 100%;
	padding: 0.55em 0.7em;
	border-radius: 0.5em;
	text-align: start;
	color: var(--c-text-1);
	transition: background-color 0.2s, color 0.2s;

	&:hover,
	&:focus-visible {
		background-color: var(--c-bg-soft);
		color: var(--c-text);
	}

	> .entry-icon {
		flex-shrink: 0;
		color: var(--c-text-3);
	}

	> .entry-main {
		display: grid;
		flex-grow: 1;
		min-width: 0;
	}

	> .entry-title {
		overflow: hidden;
		white-space: nowrap;
		text-overflow: ellipsis;
	}

	> .entry-desc {
		overflow: hidden;
		font-size: 0.8em;
		white-space: nowrap;
		text-overflow: ellipsis;
		color: var(--c-text-3);
	}

	> .entry-date {
		flex-shrink: 0;
		font-size: 0.75em;
		color: var(--c-text-3);
	}

	> .entry-arrow {
		flex-shrink: 0;
		font-size: 0.9em;
		color: var(--c-text-3);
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
