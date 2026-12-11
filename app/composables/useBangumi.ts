import type { BangumiApiResponse } from '~/types/bangumi'

export type ContentType = keyof typeof TYPE_SUBJECT_MAP
export type CollectionType = keyof typeof TYPE_ID_MAP
export const ITEMS_PER_PAGE = 20

/** 可选的第三方 bangumi 代理（当前固定走 bgmapi.anibt.net，保留参数以兼容调用方） */
export type FetchApiType = 'Default' | '桜色'

const TYPE_SUBJECT_MAP = {
	book: 1,
	anime: 2,
	music: 3,
	game: 4,
} as const

const TYPE_ID_MAP = {
	wish: 1,
	collect: 2,
	do: 3,
	on_hold: 4,
	dropped: 5,
} as const

export default function useBangumiCollection(
	contentType: Ref<ContentType> = ref('anime'),
	collectionType: Ref<CollectionType> = ref('wish'),
	page: Ref<number> = ref(1),
	_apiFetch: Ref<FetchApiType> = ref('桜色'),
) {
	const username = '1152095'
	const tags = ''
	const subjectType = computed(() => TYPE_SUBJECT_MAP[toValue(contentType)])
	const typeId = computed(() => TYPE_ID_MAP[toValue(collectionType)])
	const offset = computed(() => (page.value - 1) * ITEMS_PER_PAGE)

	const { data, status, error, refresh } = useFetch<BangumiApiResponse>(
		() => {
			return `https://bgmapi.anibt.net/v0/users/${username}/collections?subject_type=${subjectType.value}&type=${typeId.value}&limit=${ITEMS_PER_PAGE}&offset=${offset.value}&tags=${tags}`
		},
		{
			// key 必须用 toValue 取真实值：直接插值 ref 会变成 [object Object]，
			// 多个实例共用同一个 key，就会被 Nuxt 的去重机制 cancel
			// （日志里的 "AsyncData request cancelled by deduplication" 即此）
			key: () => `bangumi-${toValue(contentType)}-${toValue(collectionType)}-page-${toValue(page)}`,
			// 该接口在外部域名，构建 / SSR 环境常常不可达：
			// 关闭服务端预取，避免构建失败与「服务端失败→客户端再请求」的循环
			server: false,
			lazy: true,
			deep: false,
			// 请求完成前给稳定空结构，模板可安全访问 data.value.data
			default: () => ({ data: [], total: 0, limit: ITEMS_PER_PAGE, offset: 0 }),
			// 复用 payload 缓存，减少重复请求
			getCachedData: (key, nuxtApp) => nuxtApp.payload.data[key] ?? nuxtApp.static.data[key],
		},
	)

	const totalPages = computed(() =>
		data.value ? Math.ceil(data.value.total / ITEMS_PER_PAGE) : 0,
	)

	return {
		data,
		status,
		error,
		totalPages,
		refresh,
	}
}
