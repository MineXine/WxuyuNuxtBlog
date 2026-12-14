<script setup lang="ts">
import type { ConsoleTagCount } from '~/types/console'

defineProps<{
	tags: ConsoleTagCount[]
}>()
</script>

<template>
<div class="tag-cloud">
	<span
		v-for="tag in tags"
		:key="tag.name"
		class="tag-pill"
		:title="`${tag.name}：${tag.count} 篇文章`"
	>
		<span class="tag-name">{{ tag.name }}</span>
		<sup class="tag-count">{{ tag.count }}</sup>
	</span>
</div>
</template>

<style scoped>
.tag-cloud {
	display: flex;
	flex-wrap: wrap;
	align-content: flex-start;
	gap: 7px;
}

.tag-pill {
	display: inline-flex;
	align-items: baseline;
	gap: 4px;
	padding: 4px 8px;
	border: 1px solid rgb(137 164 255 / 9%);
	border-radius: 5px;
	background: rgb(20 31 54 / 56%);
	font-size: 10.5px;
	line-height: 1.35;
	color: rgb(179 193 219 / 82%);
	transition:
		color 0.2s,
		border-color 0.2s,
		background 0.2s;
}

.tag-pill:hover {
	border-color: rgb(137 164 255 / 24%);
	background: rgb(31 48 82 / 72%);
	color: #DBE6FF;
}

.tag-count {
	margin-left: 1px;
	font-size: 8.5px;
	color: #7F9FFF;
	font-variant-numeric: tabular-nums;
}

@media (max-width: 900px) {
	.tag-cloud {
		gap: 6px;
	}
}
</style>
