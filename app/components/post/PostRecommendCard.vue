<script setup lang="ts">
/**
 * PostRecommendCard — 文章末尾的推荐卡片，供相关文章 / 随机文章共用。
 *
 * 版式与 PostSurround 对齐：标题 + 右侧小徽标；下面是「序号 + 标题 + 分类标签 + 日期 + 摘要 + 箭头」。
 */
import type { ArticleProps } from '~/types/article'

withDefaults(defineProps<{
	/** 卡片标题 */
	title: string
	/** 右侧小徽标文字 */
	badge?: string
	/** 标题前的图标 */
	icon?: string
	/** 推荐的文章 */
	posts: ArticleProps[]
}>(), {
	badge: '',
	icon: 'ph:bookmarks-bold',
})
</script>

<template>
<section class="recommend-card">
	<header class="recommend-head">
		<span class="recommend-head-title">
			<Icon :name="icon" />
			{{ title }}
		</span>
		<span v-if="badge" class="recommend-badge">{{ badge }}</span>
	</header>

	<ul class="recommend-list">
		<li v-for="(post, index) in posts" :key="post.path">
			<UtilLink :to="post.path" class="recommend-item" :data-transition-key="post.path">
				<span class="recommend-index">{{ index + 1 }}</span>
				<span class="recommend-item-body">
					<span class="recommend-item-title" :class="getPostTypeClassName(post.type)">
						{{ post.title }}
					</span>
					<span class="recommend-item-meta">
						<span v-if="post.categories?.length" class="recommend-cat">{{ post.categories[0] }}</span>
						<UtilDate v-if="post.date" class="recommend-date" :date="post.date" />
						<span v-if="post.description" class="recommend-desc">{{ post.description }}</span>
					</span>
				</span>
				<Icon name="ph:caret-right-bold" class="recommend-arrow" />
			</UtilLink>
		</li>
	</ul>
</section>
</template>

<style scoped>
.recommend-card {
	display: flex;
	flex-direction: column;
	min-width: 0;
	padding: 0.9rem 1rem 0.7rem;
	border: 1px solid color-mix(in srgb, var(--c-text) 9%, transparent);
	border-radius: 10px;
	background: var(--c-bg-1);
}

.recommend-head {
	display: flex;
	align-items: center;
	justify-content: space-between;
	gap: 0.6em;
	margin-bottom: 0.45rem;
}

.recommend-head-title {
	display: inline-flex;
	align-items: center;
	gap: 0.3em;
	font-size: 0.9rem;
	font-weight: 700;
	color: var(--c-text);
}

.recommend-badge {
	flex: none;
	padding: 0.12em 0.55em;
	border-radius: 999px;
	background: color-mix(in srgb, var(--c-primary) 13%, transparent);
	font-size: 0.68rem;
	white-space: nowrap;
	color: var(--c-primary);
}

.recommend-list {
	display: flex;
	flex-direction: column;
	margin: 0;
	padding: 0;
	list-style: none;
}

.recommend-item {
	display: flex;
	align-items: flex-start;
	gap: 0.65rem;
	padding: 0.45rem 0.25rem;
	border-radius: 6px;
	transition: background-color 0.18s ease;

	&:hover {
		background: color-mix(in srgb, var(--c-text) 4%, transparent);

		.recommend-item-title {
			color: var(--c-primary);
		}

		.recommend-arrow {
			opacity: 0.9;
			transform: translateX(2px);
		}
	}
}

.recommend-index {
	flex: none;
	width: 1.1rem;
	font-size: 1rem;
	font-weight: 800;
	line-height: 1.35;
	text-align: center;
	color: color-mix(in srgb, var(--c-primary) 52%, transparent);
}

.recommend-item-body {
	display: flex;
	flex: 1;
	flex-direction: column;
	gap: 0.12rem;
	min-width: 0;
}

.recommend-item-title {
	overflow: hidden;
	font-size: 0.83rem;
	font-weight: 600;
	white-space: nowrap;
	text-overflow: ellipsis;
	color: var(--c-text);
	transition: color 0.18s ease;
}

.recommend-item-meta {
	display: flex;
	align-items: center;
	gap: 0.35rem;
	min-width: 0;
}

.recommend-cat,
.recommend-date {
	flex: none;
	font-size: 0.66rem;
	white-space: nowrap;
	color: var(--c-text-3);
}

.recommend-cat {
	padding: 0.02em 0.4em;
	border-radius: 4px;
	background: color-mix(in srgb, var(--c-text) 8%, transparent);
}

.recommend-desc {
	flex: 1;
	overflow: hidden;
	min-width: 0;
	font-size: 0.72rem;
	white-space: nowrap;
	text-overflow: ellipsis;
	color: var(--c-text-3);
}

.recommend-arrow {
	flex: none;
	opacity: 0.45;
	margin-top: 0.15rem;
	font-size: 0.8rem;
	color: var(--c-text-3);
	transition: opacity 0.18s ease, transform 0.18s ease;
}
</style>
