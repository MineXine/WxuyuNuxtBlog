<script setup lang="ts">
import type { NovelDoc } from '~/types/novel'

defineProps<{
	doc: NovelDoc
	label?: string
}>()

defineEmits<{
	back: []
}>()
</script>

<template>
<section class="novel-reader">
	<div class="reader-bar">
		<button type="button" class="reader-back" @click="$emit('back')">
			<Icon class="rtl-flip" name="tabler:arrow-left" />
			返回目录
		</button>
		<span v-if="label" class="reader-label" v-text="label" />
	</div>

	<ContentRenderer :value="doc" class="article novel-article" tag="article" />
</section>
</template>

<style scoped>
.novel-reader {
	margin-top: 0.5rem;
}

.reader-bar {
	display: flex;
	align-items: center;
	gap: 0.6em;
	padding: 0.4em 0.2em 0.8em;
	border-bottom: 1px solid var(--c-border);
}

.reader-back {
	display: inline-flex;
	align-items: center;
	gap: 0.3em;
	padding: 0.3em 0.6em;
	border-radius: 0.4em;
	font-size: 0.85em;
	color: var(--c-text-2);
	transition: background-color 0.2s, color 0.2s;

	&:hover {
		background-color: var(--c-bg-soft);
		color: var(--c-text);
	}
}

.reader-label {
	overflow: hidden;
	font-size: 0.8em;
	white-space: nowrap;
	text-overflow: ellipsis;
	color: var(--c-text-3);
}

.novel-article {
	margin-inline: 0;
}
</style>
