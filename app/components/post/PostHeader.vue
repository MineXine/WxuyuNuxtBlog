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
/** 文章类型中文名（技术 / 故事 / 模型…） */
const typeLabel = computed(() => getArticleTypeLabel(props.type))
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
	<!-- 渐变横幅：左上类型/分类胶囊 → 标题 → 元信息胶囊 -->
	<div class="post-header-content">
		<!-- 左列：信息栏（类型/分类 → 标题 → 副标题 → 元信息 + 分享） -->
		<div class="post-header-info">
			<div class="post-badges">
				<span v-if="typeLabel" class="post-badge">{{ typeLabel }}</span>
				<span v-if="categoryLabel" class="post-badge">
					<Icon :name="categoryIcon" />
					{{ categoryLabel }}
				</span>
			</div>

			<div class="post-header-main">
				<h1 class="post-title" :class="getPostTypeClassName(type)">
					{{ title }}
				</h1>
				<p v-if="subtitle" class="post-subtitle">
					{{ subtitle }}
				</p>
			</div>

			<div class="post-nav">
				<div class="post-info">
					<UtilDate
						v-if="date"
						v-tip
						class="post-chip"
						:tip-transform="d => `创建于${d}`"
						:date
						icon="ph:pencil-simple-line-bold"
					/>

					<UtilDate
						v-if="updated && isTimeDiffSignificant(date, updated, 1)"
						v-tip
						class="post-chip"
						:tip-transform="d => `修改于${d}`"
						:date="updated"
						icon="ph:clock-counter-clockwise-bold"
					/>

					<span class="post-chip">
						<Icon name="ph:paragraph-bold" />
						{{ formatNumber(readingTime?.words) }} 字
					</span>

					<!-- AI 辅助创作提示（胶囊化） -->
					<PostAiNotice v-if="aiNotice" class="post-chip-ai" :ai-notice="aiNotice" />
				</div>

				<button type="button" class="post-share" @click="openShare()">
					<Icon name="ph:share-bold" />
					分享文章
				</button>
			</div>
		</div>

		<!-- 右列：文章配图 -->
		<Pic v-if="image" class="post-cover" :src="image" :alt="title" :filter="coverFilter" />
	</div>
</div>
</template>

<style lang="scss" scoped>
/* 渐变横幅：主题色由深到亮 + 右上角光晕 */
.post-header {
	position: relative;
	overflow: hidden;
	margin: 0.5rem;
	padding: 1.15rem 1.3rem;
	border-radius: 1rem;
	box-shadow: 0 10px 30px -18px color-mix(in srgb, var(--c-primary) 70%, transparent);
	background:
		radial-gradient(circle at 88% 18%, rgb(255 255 255 / 20%), transparent 52%),
		linear-gradient(
			122deg,
			color-mix(in srgb, var(--c-primary) 62%, #1F2430) 0%,
			var(--c-primary) 52%,
			color-mix(in srgb, var(--c-primary) 68%, #FFF) 100%
		);
	color: #FFF;
	transition: box-shadow 0.2s ease;

	@media (max-width: $breakpoint-mobile) {
		margin: 0;
		padding: 1rem 1rem 0.9rem;
		border-radius: 0;
	}

	&:hover {
		box-shadow: 0 14px 34px -16px color-mix(in srgb, var(--c-primary) 75%, transparent);
	}
}

/* 左右两列：左信息栏可伸缩，右图片固定栏宽 */
.post-header-content {
	display: grid;
	grid-template-columns: minmax(0, 1fr) minmax(0, 16rem);
	align-items: center;
	gap: 1.1rem;
	position: relative;
}

/* 左列：纵向排布所有文字信息 */
.post-header-info {
	display: flex;
	flex-direction: column;
	gap: 0.5rem;
	min-width: 0;
}

/* 类型 / 分类胶囊 */
.post-badges {
	display: flex;
	flex-wrap: wrap;
	gap: 0.4rem;
}

.post-badge {
	display: inline-flex;
	align-items: center;
	gap: 0.25em;
	padding: 0.18em 0.6em;
	border: 1px solid rgb(255 255 255 / 24%);
	border-radius: 999px;
	background: rgb(255 255 255 / 16%);
	backdrop-filter: blur(4px);
	font-size: 0.72rem;
	line-height: 1.5;
	color: #FFF;
}

.post-header-main {
	display: flex;
	flex-direction: column;
	gap: 0.3rem;
	min-width: 0;
}

.post-title {
	margin: 0;
	font-size: 1.6rem;
	font-weight: 800;
	line-height: 1.32;
	text-shadow: 0 1px 14px rgb(0 0 0 / 18%);
	color: #FFF;
}

.post-subtitle {
	max-width: 100%;
	margin: 0;
	font-size: 0.92rem;
	line-height: 1.45;
	color: rgb(255 255 255 / 82%);
}

/* 右列：文章配图 */
.post-cover {
	align-self: center;
	overflow: hidden;
	width: 100%;
	aspect-ratio: 16 / 10;
	border: 1px solid rgb(255 255 255 / 32%);
	border-radius: 0.7rem;
	box-shadow: 0 8px 22px -10px rgb(0 0 0 / 40%);
	background: rgb(255 255 255 / 10%);

	> :deep(img) {
		width: 100%;
		height: 100%;
		object-fit: cover;
	}
}

/* 元信息行 */
.post-nav {
	display: flex;
	flex-wrap: wrap;
	align-items: center;
	justify-content: space-between;
	gap: 0.6rem;
	margin-top: 0.1rem;
}

.post-info {
	display: flex;
	flex-wrap: wrap;
	align-items: center;
	gap: 0.4rem;
	min-width: 0;
}

/* 半透明胶囊：日期 / 字数 / AI 提示 */
.post-chip,
.post-info :deep(.post-chip) {
	display: inline-flex;
	align-items: center;
	gap: 0.3em;
	padding: 0.22em 0.62em;
	border: 1px solid rgb(255 255 255 / 22%);
	border-radius: 999px;
	background: rgb(255 255 255 / 15%);
	backdrop-filter: blur(4px);
	font-size: 0.75rem;
	line-height: 1.5;
	color: #FFF;
}

/* AI 提示条在横幅里改用白系 */
.post-chip-ai {
	display: inline-flex;
	min-width: 0;

	:deep(.ai-notice) {
		padding: 0.22em 0.62em;
		border-color: rgb(255 255 255 / 22%);
		border-radius: 999px;
		background: rgb(255 255 255 / 15%);
		backdrop-filter: blur(4px);
		font-size: 0.75rem;
		color: #FFF;
	}

	:deep(.ai-notice-icon),
	:deep(.ai-notice-name) {
		color: #FFF;
	}
}

.post-share {
	display: inline-flex;
	flex: none;
	align-items: center;
	gap: 0.3em;
	padding: 0.25em 0.8em;
	border: 1px solid rgb(255 255 255 / 30%);
	border-radius: 999px;
	background: rgb(255 255 255 / 20%);
	backdrop-filter: blur(4px);
	font-size: 0.76rem;
	color: #FFF;
	transition: background-color 0.18s ease;
	cursor: pointer;

	&:hover {
		background: rgb(255 255 255 / 32%);
	}
}

/* 没封面时退化成单列 */
.post-header:not(.has-cover) .post-header-content {
	grid-template-columns: minmax(0, 1fr);
}

@media (max-width: $breakpoint-mobile) {
	/* 移动端单列：信息栏在上，图片在下 */
	.post-header-content {
		grid-template-columns: minmax(0, 1fr);
		gap: 0.7rem;
	}

	.post-header-info {
		gap: 0.45rem;
	}

	.post-title {
		font-size: 1.34rem;
	}

	.post-cover {
		width: 100%;
		aspect-ratio: 16 / 9;
	}

	.post-nav {
		flex-wrap: wrap;
	}

	.post-chip,
	.post-chip-ai :deep(.ai-notice) {
		font-size: 0.7rem;
	}

	/* AI 提示整行显示，圆角不再是胶囊 */
	.post-chip-ai {
		width: 100%;

		:deep(.ai-notice) {
			border-radius: 10px;
		}
	}
}
</style>
