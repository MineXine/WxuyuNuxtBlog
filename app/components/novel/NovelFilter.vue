<script setup lang="ts">
import type { NovelFilterTab } from '~/types/novel'

defineProps<{
	tabs: NovelFilterTab[]
}>()

const active = defineModel<string>({ required: true })
</script>

<template>
<nav class="novel-filter scrollcheck-x" aria-label="小说筛选">
	<button
		v-for="tab in tabs"
		:key="tab.value"
		type="button"
		class="filter-tab"
		:class="{ active: tab.value === active }"
		:aria-current="tab.value === active ? 'page' : undefined"
		@click="active = tab.value"
	>
		{{ tab.label }}
	</button>
</nav>
</template>

<style scoped>
.novel-filter {
	display: flex;
	gap: 0.4em;
	position: sticky;
	top: 0;
	margin: 1rem 0;
	padding: 0.4em;
	border: 1px solid var(--c-border);
	border-radius: 0.8em;
	background-color: var(--c-bg-a80);
	backdrop-filter: blur(0.5rem);
	scrollbar-width: none;
	z-index: 1;

	&::-webkit-scrollbar {
		display: none;
	}
}

.filter-tab {
	flex-shrink: 0;
	padding: 0.35em 0.8em;
	border-radius: 0.5em;
	font-size: 0.85em;
	white-space: nowrap;
	color: var(--c-text-2);
	transition: color 0.2s, background-color 0.2s;

	&:hover {
		background-color: var(--c-bg-soft);
		color: var(--c-text);
	}

	&.active {
		background-color: var(--c-primary-soft);
		color: var(--c-primary);
	}
}
</style>
