import type { ContentCollectionItem } from '@nuxt/content'
import type { MetaSlotsTree } from '~~/remark-plugins/rehype-meta-slots'

/** 获取已加载的文章内容/元信息 */
export function useArticle(path?: MaybeRefOrGetter<string | undefined>) {
	const contentPath = useContentPath(path)
	const dataKey = computed(() => `content:${contentPath.value}`)
	const post = computed(() => useNuxtData<ContentCollectionItem | null | undefined>(dataKey.value).data.value)

	return {
		dataKey,
		post,
		toc: computed(() => post.value?.body.toc),
		metaSlots: computed(() => post.value?.meta.slots as Record<string, MetaSlotsTree> | undefined),
	}
}

/**
 * 模型文章（type: model）列表查询
 *
 * 数据在构建期由 queryCollection 取好并随页面一起静态化（SSG），
 * 因此模型浏览页无需在客户端再发请求。
 */
export function useModelIndexOptions() {
	return queryCollection('content')
		.where('type', '=', 'model')
		.select('categories', 'date', 'description', 'image', 'path', 'tags', 'title', 'type', 'updated')
		.all()
}

/** 文档（wiki）列表查询，构建期取数后随页面静态化 */
export function useWikiIndexOptions() {
	return queryCollection('content')
		.where('type', '=', 'wiki')
		.select('categories', 'date', 'description', 'image', 'path', 'tags', 'title', 'type', 'updated')
		.all()
}
