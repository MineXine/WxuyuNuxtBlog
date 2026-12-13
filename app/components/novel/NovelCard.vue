<script setup lang="ts">
import type { NovelSummary } from '~/types/novel'

defineProps<NovelSummary>()
</script>

<template>
<UtilLink
	class="novel-card card upraise"
	:to="`/novel/${slug}`"
>
	<div class="novel-cover">
		<UtilImg
			v-if="image"
			class="novel-cover-img"
			:src="image"
			:alt="title"
			display-width="160"
			sizes="(max-width: 528px) 30vw, 160px"
		/>
		<span v-else class="novel-cover-text text-creative" v-text="title" />
	</div>

	<div class="novel-info">
		<h2 class="novel-title text-creative">
			{{ title }}
		</h2>

		<p v-if="description" class="novel-desc">
			{{ description }}
		</p>

		<div class="novel-metrics">
			<span><Icon name="tabler:book-2" />{{ chapterCount }} 章</span>
			<span><Icon name="tabler:notebook" />{{ wikiCount }} 条 wiki</span>
			<span><Icon name="tabler:files" />{{ entryCount }} 篇</span>
		</div>

		<div class="novel-foot">
			<span class="novel-status" :class="status">{{ getNovelStatusLabel(status) }}</span>
			<UtilDate v-if="updated" class="novel-updated" :date="updated" />
		</div>
	</div>
</UtilLink>
</template>

<style scoped>
.novel-card {
	display: flex;
	flex: 1;
	gap: 1em;
	height: 100%;
	padding: 0.8em;
	color: var(--c-text);
}

.novel-cover {
	display: grid;
	flex-shrink: 0;
	place-items: center;
	overflow: hidden;
	width: 6.5em;
	aspect-ratio: 2 / 3;
	border-radius: 0.5em;
	background-image: linear-gradient(160deg, var(--c-primary-soft), var(--c-bg-2) 70%);

	> .novel-cover-img {
		display: block;
		width: 100%;
		height: 100%;
		object-fit: cover;
	}

	> .novel-cover-text {
		padding: 0.6em;
		font-size: 1.05em;
		line-height: 1.3;
		text-align: center;
		text-wrap: balance;
		color: var(--c-primary);
	}
}

.novel-info {
	display: flex;
	flex-direction: column;
	gap: 0.35em;
	min-width: 0;
}

.novel-title {
	font-size: 1.15em;
	line-height: 1.3;
	color: var(--c-text);
}

.novel-desc {
	display: -webkit-box;
	overflow: hidden;
	font-size: 0.85em;
	-webkit-line-clamp: 2;
	line-clamp: 2;
	line-height: 1.5;
	color: var(--c-text-2);
	-webkit-box-orient: vertical;
}

.novel-metrics {
	display: flex;
	flex-wrap: wrap;
	gap: 0.2em 0.8em;
	margin-top: auto;
	font-size: 0.75em;
	color: var(--c-text-3);
}

.novel-foot {
	display: flex;
	align-items: center;
	justify-content: space-between;
	gap: 0.5em;
	font-size: 0.75em;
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
</style>
