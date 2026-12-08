<script setup lang="ts">
import type { ArticleProps } from '~/types/article'

const route = useRoute()

const { data: surrounds } = await useAsyncData(
	`surround-${route.path}`,
	() => queryCollectionItemSurroundings('content', route.path, { fields: ['date', 'title', 'type'] })
		.order('date', 'ASC')
		.where('stem', 'LIKE', `posts/%`),
)

const [prev = null, next = null] = surrounds.value ?? []

/** 内容路径（解码后，与库里的 path 对齐） */
const contentPath = computed(() => {
	try {
		return decodeURI(route.path)
	}
	catch {
		return route.path
	}
})

/** 当前文章：拿分类与标签算相关度 */
const { data: currentPost } = await useAsyncData(
	`surround-current-${route.path}`,
	() => queryCollection('content')
		.path(contentPath.value)
		.select('path', 'categories', 'tags')
		.first(),
)

/** 站内文章池（推荐用，排除自身） */
const { data: postPool } = await useAsyncData(
	'surround-pool',
	() => queryCollection('content')
		.where('stem', 'LIKE', 'posts/%')
		.select('path', 'title', 'description', 'categories', 'tags', 'date')
		.all(),
	{ default: () => [] },
)

/** 除自己以外的候选 */
const candidates = computed(() => (postPool.value ?? [])
	.filter(post => post.path !== currentPost.value?.path))

/**
 * 字符串哈希（FNV-1a），用于稳定打散
 *
 * @param input 文本
 * @returns 非负整数
 */
function hashSeed(input: string): number {
	let hash = 2166136261
	for (let index = 0; index < input.length; index += 1) {
		hash ^= input.charCodeAt(index)
		hash = Math.imul(hash, 16777619)
	}
	return Math.abs(hash)
}

/** 相关文章：共同分类 ×3、共同标签 ×2 打分，取前 5 */
const relatedPosts = computed(() => {
	const current = currentPost.value
	if (!current)
		return []
	const categories = new Set(current.categories ?? [])
	const tags = new Set(current.tags ?? [])
	return candidates.value
		.map((post) => {
			let score = 0
			for (const category of post.categories ?? []) {
				if (categories.has(category))
					score += 3
			}
			for (const tag of post.tags ?? []) {
				if (tags.has(tag))
					score += 2
			}
			return { post, score }
		})
		// 不筛掉 0 分：同分类的文章少时，用零分的按日期补齐，保证始终有 5 条
		.sort((a, b) => b.score - a.score || String(b.post.date ?? '').localeCompare(String(a.post.date ?? '')))
		.slice(0, 5)
		.map(item => item.post)
})

/** 随机文章：以当前路径为种子打散，构建期稳定、每篇各不相同 */
const randomPosts = computed(() => {
	const seed = hashSeed(route.path)
	return candidates.value.toSorted((a, b) => hashSeed(a.path + seed) - hashSeed(b.path + seed))
		.slice(0, 5)
})

const [DefineTemplate, ReuseTemplate] = createReusableTemplate<{
	post: ArticleProps | null
	icon: string
	fallbackIcon: string
	fallbackText: string
	alignEnd?: boolean
}>({ inheritAttrs: false })
</script>

<template>
<DefineTemplate v-slot="{ post, icon, fallbackIcon, fallbackText, alignEnd }">
	<UtilLink :to="post?.path" class="surround-link" :align-end>
		<Icon :class="{ 'rtl-flip': post }" :name="post ? icon : fallbackIcon" />
		<div class="surround-text">
			<strong class="title" :class="getPostTypeClassName(post?.type)">
				{{ post?.title || fallbackText }}
			</strong>
			<UtilDate v-if="post?.date" class="date" :date="post.date" />
		</div>
	</UtilLink>
</DefineTemplate>

<div v-if="prev || next || relatedPosts.length || randomPosts.length" class="surround-post" dir="ltr">
	<ReuseTemplate
		:post="next" icon="solar:rewind-back-bold-duotone"
		fallback-icon="solar:document-add-bold-duotone" fallback-text="新故事即将发生"
	/>
	<ReuseTemplate
		:post="prev" icon="solar:rewind-forward-bold-duotone"
		fallback-icon="solar:reel-bold-duotone" fallback-text="已抵达博客尽头"
		align-end
	/>

	<!-- 相关文章 / 随机文章 -->
	<div v-if="relatedPosts.length || randomPosts.length" class="recommend-grid">
		<PostRecommend
			v-if="relatedPosts.length"
			title="相关文章"
			badge="智能推荐"
			icon="ph:bookmarks-bold"
			:posts="relatedPosts"
		/>
		<PostRecommend
			v-if="randomPosts.length"
			title="随机文章"
			badge="随机推荐"
			icon="ph:shuffle-bold"
			:posts="randomPosts"
		/>
	</div>
</div>
</template>

<style lang="scss" scoped>
.surround-post {
	contain: layout;
	display: flex;
	flex-wrap: wrap;
	justify-content: space-between;
	gap: 1rem;
	margin: 3rem 1rem;
}

/* 相关 / 随机两块并排，独占一整行 */
.recommend-grid {
	display: grid;
	grid-template-columns: repeat(2, minmax(0, 1fr));
	gap: 1rem;
	width: 100%;
	margin-top: 0.6rem;
}

@media screen and (max-width: 760px) {
	.recommend-grid {
		grid-template-columns: minmax(0, 1fr);
	}
}

.surround-link {
	display: flex;
	align-items: center;
	gap: 0.5em;
	transition: color 0.2s;

	&:not([href]) {
		opacity: 0.4;
		user-select: none;
	}

	&[align-end] {
		// direction: rtl 会导致末尾标点居左
		flex-direction: row-reverse;
		text-align: end;
	}

	> .surround-text {
		transition: transform 0.2s;

		> .date {
			display: block;
			opacity: 0.6;
			font-size: 0.8rem;
		}
	}

	> .iconify {
		opacity: 0.5;
		font-size: 2rem;
		transition: transform 0.2s;
	}

	&[href]:hover {
		color: var(--c-primary);

		> .surround-text {
			transform: translateX(-1em);
		}

		&[align-end] > .surround-text {
			transform: translateX(1em);
		}

		> .iconify {
			opacity: 0.2;
			transform: scale(2);
		}
	}
}
</style>
