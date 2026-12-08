<script setup lang="ts">
/**
 * PostHeader — 文章头部
 *
 * 相比旧版做了两处调整：
 * 1. 封面从「16:9 全宽大图」改成右侧缩略图（9rem 宽），
 *    头部整体高度不再被一张图顶满，首屏能多看到正文；
 * 2. 新增 AI 辅助创作提示（文章里写 `AiNotice.type` 即出现）。
 *
 * 其余功能保持不变：标题 / 副标题 / 创建与修改时间 / 分类 / 字数 / 分享。
 */
import type { ArticleProps } from '~/types/article'
import { LazyPopoverShare } from '#components'

defineOptions({ inheritAttrs: false })
const props = defineProps<ArticleProps>()

const appConfig = useAppConfig()

const coverFilter = computed(() => props.meta?.coverFilter || (props.meta?.coverDim && 'brightness(0.75)') || undefined)

/**
 * AI 声明
 *
 * defineProps<ArticleProps>() 对 import 的接口只生成部分运行时 props，
 * AiNotice 可能只出现在 attrs 里，因此 props 与 attrs 都兜一遍。
 */
const attrs = useAttrs()
const aiNotice = computed(() => {
	const fromAttrs = (attrs as { AiNotice?: { type?: string } }).AiNotice
	const fromProps = (props as { AiNotice?: { type?: string } }).AiNotice
	return fromAttrs ?? fromProps
})
const categoryLabel = computed(() => props.categories?.[0])
const categoryIcon = computed(() => getCategoryIcon(categoryLabel.value))
const subtitle = computed(() => props.subtitle || props.meta?.subtitle)
const articleUrl = computed(() => new URL(props.path!, appConfig.url).href)

const modalStore = useModalStore()
const {
	open: openShare,
	close: closeShare,
} = modalStore.use(() => h(LazyPopoverShare, {
	title: props.title,
	description: props.description,
	url: articleUrl.value,
	onClose: () => closeShare(),
}), {
	unique: true,
	duration: 200,
})
</script>

<template>
<div class="post-header" :class="{ 'has-cover': image }">
	<div class="post-header-content">
		<div class="post-header-main">
			<h1 class="post-title" :class="getPostTypeClassName(type)">
				{{ title }}
			</h1>

			<p v-if="subtitle" class="post-subtitle">
				{{ subtitle }}
			</p>
		</div>

		<!-- 封面缩略图：只在有图时占位 -->
		<Pic v-if="image" class="post-cover" :src="image" :alt="title" :filter="coverFilter" />

		<!-- AI 辅助创作提示（配了 AiNotice.type 才出现） -->
		<PostAiNotice class="post-ai-notice" :ai-notice="aiNotice" />

		<div class="post-nav">
			<div class="post-info">
				<UtilDate
					v-if="date"
					v-tip
					:tip-transform="d => `创建于${d}`"
					:date
					icon="ph:pencil-simple-line-bold"
				/>

				<UtilDate
					v-if="updated && isTimeDiffSignificant(date, updated, 1)"
					v-tip
					:tip-transform="d => `修改于${d}`"
					:date="updated"
					icon="ph:clock-counter-clockwise-bold"
				/>

				<span v-if="categoryLabel">
					<Icon :name="categoryIcon" />
					{{ categoryLabel }}
				</span>

				<span>
					<Icon name="ph:paragraph-bold" />
					{{ formatNumber(readingTime?.words) }} 字
				</span>
			</div>

			<div class="operations">
				<ZButton
					icon="ph:share-bold"
					@click="openShare()"
				>
					分享文章
				</ZButton>
			</div>
		</div>
	</div>
</div>
</template>

<style lang="scss" scoped>
.post-header {
	overflow: hidden;
	margin: 0.5rem;
	border-radius: 1rem;
	box-shadow: var(--shadow-elevation-2);
	background-color: var(--c-bg-2);
	color: var(--c-text);
	transition: box-shadow 0.2s ease;

	@media (max-width: $breakpoint-mobile) {
		margin: 0;
		border-radius: 0;
	}

	&:hover {
		box-shadow: var(--shadow-elevation-3, var(--shadow-elevation-2));
	}
}

.post-header-content {
	display: grid;

	/* 左内容 / 右封面；无封面时内容自动只占一列 */
	grid-template-columns: minmax(0, 1fr) auto;
	gap: 0.7rem 1.1rem;
	padding: 1rem 1.15rem;
}

.post-header-main {
	display: flex;
	flex-direction: column;

	/* 标题占满整行，不被封面挤窄 */
	grid-column: 1 / -1;
	gap: 0.35rem;
	min-width: 0;
}

.post-title {
	margin: 0;
	font-size: 1.55rem;
	font-weight: 700;
	line-height: 1.3;
	color: var(--c-text);
}

.post-subtitle {
	max-width: 100%;
	margin: 0;
	font-size: 0.95rem;
	line-height: 1.45;
	color: var(--c-text-2);
}

/* 封面：右侧缩略图，不再整行铺满 */
.post-cover {
	grid-column: 2;
	grid-row: 2 / span 2;
	align-self: start;
	overflow: hidden;
	width: 9rem;
	aspect-ratio: 16 / 10;
	border-radius: 0.6rem;
	background: var(--c-bg-1);

	> :deep(img) {
		width: 100%;
		height: 100%;
		object-fit: cover;
	}
}

.post-ai-notice {
	grid-column: 1;
}

.post-nav {
	display: flex;
	grid-column: 1;
	align-items: center;
	justify-content: space-between;
	gap: 0.75rem;
	font-size: 0.82rem;
	color: var(--c-text-1);
}

/* 没封面时，提示条与元信息占满整行 */
.post-header:not(.has-cover) {
	.post-ai-notice,
	.post-nav {
		grid-column: 1 / -1;
	}
}

.operations {
	flex-shrink: 0;
	opacity: 1;
}

.post-info {
	display: flex;
	flex-wrap: wrap;
	align-items: center;
	gap: 0.4rem 0.9rem;
}

.post-info span,
.post-info :deep(.icon) {
	display: inline-flex;
	align-items: center;
	gap: 0.25rem;
}

/* 移动端：封面再缩一档，标题字号下调 */
@media (max-width: $breakpoint-mobile) {
	.post-header-content {
		grid-template-columns: minmax(0, 1fr) 4.6rem;
		gap: 0.55rem 0.7rem;
		padding: 0.85rem 0.9rem;
	}

	.post-title {
		font-size: 1.3rem;
	}

	.post-cover {
		width: 4.6rem;
	}

	.post-nav {
		flex-wrap: wrap;
		gap: 0.5rem;
		font-size: 0.76rem;
	}
}
</style>
