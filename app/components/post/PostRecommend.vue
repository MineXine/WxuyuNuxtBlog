<script setup lang="ts">
import type { ArticleProps } from '~/types/article'
import PostRecommendCard from './PostRecommendCard.vue'

const props = defineProps<{
	/** 由 PostSurround 透传当前内容路径，避免重复读取路由 */
	contentPath?: string
}>()

const routePath = useContentPath()
const contentPath = computed(() => props.contentPath || routePath.value)

type CurrentPost = Pick<ArticleProps, 'path' | 'categories' | 'tags'>

interface RecommendData {
	current: CurrentPost | null
	posts: ArticleProps[]
}

/** 当前文章与文章池合并查询，保持与 PostSurround 相同的单请求模式 */
const { data: recommendData } = await useAsyncData<RecommendData>(
	() => `recommend:${contentPath.value}`,
	async () => {
		const [current, posts] = await Promise.all([
			queryCollection('content')
				.path(contentPath.value)
				.select('path', 'categories', 'tags')
				.first() as Promise<CurrentPost | null>,
			queryCollection('content')
				.where('stem', 'LIKE', 'posts/%')
				.select('path', 'title', 'description', 'categories', 'tags', 'date', 'type')
				.all() as unknown as Promise<ArticleProps[]>,
		])
		return { current, posts }
	},
	{ default: () => ({ current: null, posts: [] }) },
)

const currentPost = computed(() => recommendData.value?.current ?? null)
const postPool = computed(() => recommendData.value?.posts ?? [])

/** 除自己以外的候选 */
const candidates = computed(() => (postPool.value ?? [])
	.filter(post => post.path !== currentPost.value?.path && post.path !== contentPath.value))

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
const relatedPosts = computed<ArticleProps[]>(() => {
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
		// 不筛掉 0 分：同分类文章少时，用零分文章按日期补齐，保证始终有 5 条
		.sort((a, b) => b.score - a.score || String(b.post.date ?? '').localeCompare(String(a.post.date ?? '')))
		.slice(0, 5)
		.map(item => item.post)
})

/** 随机文章：以当前路径为种子打散，构建期稳定、每篇各不相同 */
const randomPosts = computed<ArticleProps[]>(() => {
	const seed = hashSeed(contentPath.value)
	return candidates.value.toSorted((a, b) => hashSeed(a.path + seed) - hashSeed(b.path + seed))
		.slice(0, 5)
})

const [DefineRecommend, ReuseRecommend] = createReusableTemplate<{
	title: string
	badge: string
	icon: string
	posts: ArticleProps[]
}>({ inheritAttrs: false })
</script>

<template>
<DefineRecommend v-slot="{ title, badge, icon, posts }">
	<PostRecommendCard :title :badge :icon :posts />
</DefineRecommend>

<div v-if="relatedPosts.length || randomPosts.length" class="recommend-grid" dir="ltr">
	<ReuseRecommend
		v-if="relatedPosts.length"
		title="相关文章"
		badge="智能推荐"
		icon="ph:bookmarks-bold"
		:posts="relatedPosts"
	/>
	<ReuseRecommend
		v-if="randomPosts.length"
		title="随机文章"
		badge="随机推荐"
		icon="ph:shuffle-bold"
		:posts="randomPosts"
	/>
</div>
</template>

<style scoped>
.recommend-grid {
	contain: layout;
	display: grid;
	grid-template-columns: repeat(auto-fit, minmax(min(100%, 24rem), 1fr));
	gap: 1rem;
	margin: 1rem 1rem 3rem;
}

@media (max-width: 768px) {
	.recommend-grid {
		margin-inline: 0.5rem;
	}
}
</style>
