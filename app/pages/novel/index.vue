<script setup lang="ts">
const appConfig = useAppConfig()

useSeoMeta({
	title: '小说',
	description: `${appConfig.title}的连载小说与设定集。`,
})

const { data: novels } = await useAsyncData(
	'novel:catalog',
	() => queryNovelCatalog().then(buildNovelCatalog),
	{ default: () => [] },
)
</script>

<template>
<template #aside>
	<WidgetBlogStats />
	<WidgetBlogLog />
</template>

<div class="novel-index proper-height">
	<header class="novel-index-header">
		<p class="novel-eyebrow">
			FICTION
		</p>
		<h1 class="novel-index-title text-creative">
			小说
		</h1>
		<p class="novel-index-desc">
			连载中的长篇与它们的设定集。选择一本，从 wiki 或章节开始读。
		</p>
	</header>

	<menu v-if="novels.length" class="novel-grid">
		<li v-for="novel in novels" :key="novel.slug">
			<NovelCard v-bind="novel" />
		</li>
	</menu>

	<ZError
		v-else
		icon="line-md:document-delete-twotone"
		title="还没有小说"
	/>
</div>
</template>

<style scoped>
.novel-index {
	margin: 1rem;
}

.novel-index-header {
	padding: 1rem 0.2rem 1.5rem;
}

.novel-eyebrow {
	font-size: 0.7rem;
	letter-spacing: 0.3em;
	color: var(--c-text-3);
}

.novel-index-title {
	margin-top: 0.2em;
	font-size: clamp(2.6rem, 8vw, 4rem);
	line-height: 1;
	color: var(--c-text);
}

.novel-index-desc {
	max-width: 34em;
	margin-top: 0.6em;
	font-size: 0.9em;
	line-height: 1.6;
	color: var(--c-text-2);
}

.novel-grid {
	display: grid;
	grid-template-columns: repeat(auto-fill, minmax(min(100%, 22rem), 1fr));
	gap: 1rem;

	> li {
		display: flex;
	}
}
</style>
