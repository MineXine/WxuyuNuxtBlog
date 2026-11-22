/**
 * /api/ispeak/list — ISPEAK 说说列表代理
 *
 * 上游：`GET {apiBase}/ispeak?author=xxx&page=&limit=`
 * 上游本身允许跨域，但走站内代理有两个好处：
 * 1. SSR / 客户端统一出口，第三方地址不进 runtimeConfig.public 暴露给浏览器
 * 2. 内存缓存，翻页回退时不重复打接口
 *
 * 参数：
 *   - page  页码（从 1 开始，默认 1）
 *   - limit 每页条数（默认取 runtimeConfig.ispeakDefault.limit）
 *   - author 覆盖默认作者（一般不用传）
 */

/** 单次请求上游的超时（毫秒） */
const UPSTREAM_TIMEOUT = 8000

/** 列表缓存时长（毫秒）—— 说说更新不频繁，1 分钟够用 */
const CACHE_TTL = 60 * 1000

/** 缓存上限 */
const CACHE_MAX = 60

/** 内存缓存：查询串 → { 数据, 时间戳 } */
const cache = new Map<string, { payload: unknown, timestamp: number }>()

/** 纯数字校验（页码 / 每页条数） */
const DIGITS_RE = /^\d+$/

export default defineEventHandler(async (event) => {
	const config = useRuntimeConfig(event)
	const ispeakConf = (config.public as { ispeakDefault?: { apiBase?: string, author?: string, limit?: number } }).ispeakDefault
	const apiBase = ispeakConf?.apiBase || 'https://kkapi.open.minexine.com/api'
	const defaultAuthor = ispeakConf?.author || ''
	const defaultLimit = ispeakConf?.limit ?? 10

	const query = getQuery(event)
	const page = DIGITS_RE.test(String(query.page ?? '')) ? Math.max(1, Number(query.page)) : 1
	const limit = DIGITS_RE.test(String(query.limit ?? '')) ? Math.min(50, Math.max(1, Number(query.limit))) : defaultLimit
	const author = String(query.author ?? defaultAuthor).trim()

	if (!author)
		throw createError({ statusCode: 400, statusMessage: '缺少 author 参数' })

	const cacheKey = `${author}|${page}|${limit}`
	const cached = cache.get(cacheKey)
	if (cached && Date.now() - cached.timestamp < CACHE_TTL)
		return cached.payload

	const controller = new AbortController()
	const timer = setTimeout(() => controller.abort(), UPSTREAM_TIMEOUT)

	try {
		const url = `${apiBase}/ispeak?author=${encodeURIComponent(author)}&page=${page}&limit=${limit}`
		const response = await fetch(url, {
			signal: controller.signal,
			headers: { Accept: 'application/json' },
		})

		if (!response.ok)
			throw createError({ statusCode: response.status, statusMessage: 'ISPEAK 接口返回异常' })

		const payload = await response.json()

		if (cache.size >= CACHE_MAX) {
			const oldest = cache.keys().next()
			if (!oldest.done)
				cache.delete(oldest.value)
		}
		cache.set(cacheKey, { payload, timestamp: Date.now() })

		return payload
	}
	catch (error) {
		// 已有旧缓存就先给旧的，别让页面空着
		if (cached)
			return cached.payload
		throw createError({
			statusCode: 502,
			statusMessage: `说说接口不可用：${String(error).slice(0, 80)}`,
		})
	}
	finally {
		clearTimeout(timer)
	}
})
