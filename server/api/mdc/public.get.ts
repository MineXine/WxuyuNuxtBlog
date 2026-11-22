/**
 * /api/mdc/public — ISPEAK MDC 组件配置代理
 *
 * 上游：`GET {apiBase}/mdc/public`（公开接口，返回 39 个组件的渲染配置）
 *
 * 这份配置只在 ispeak 页面消费：页面拿到后 provide 给自己的 MDC 渲染器，
 * 用来给 `mdc.blocks[].props` 补齐默认值（fields[].default）、
 * 判断组件是否启用、取显示名等。**不注入全局**，文章页的 MDC 不受影响。
 *
 * 配置变化频率很低，缓存 10 分钟。
 */

/** 上游超时（毫秒） */
const UPSTREAM_TIMEOUT = 8000

/** 缓存时长（毫秒） */
const CACHE_TTL = 10 * 60 * 1000

/** 上一次成功的结果（代理失败时兜底） */
let cached: { payload: unknown, timestamp: number } | null = null

export default defineEventHandler(async (event) => {
	const config = useRuntimeConfig(event)
	const ispeakConf = (config.public as { ispeakDefault?: { apiBase?: string } }).ispeakDefault
	const apiBase = ispeakConf?.apiBase || 'https://kkapi.open.minexine.com/api'

	if (cached && Date.now() - cached.timestamp < CACHE_TTL)
		return cached.payload

	const controller = new AbortController()
	const timer = setTimeout(() => controller.abort(), UPSTREAM_TIMEOUT)

	try {
		const response = await fetch(`${apiBase}/mdc/public`, {
			signal: controller.signal,
			headers: { 'Accept': 'application/json' },
		})

		if (!response.ok)
			throw createError({ statusCode: response.status, statusMessage: 'MDC 配置接口返回异常' })

		const payload = await response.json()
		cached = { payload, timestamp: Date.now() }
		return payload
	}
	catch (error) {
		// 拿不到配置时返回空配置：页面仍能渲染 blocks，只是没有默认值兜底
		if (cached)
			return cached.payload
		return {
			data: { version: 0, components: [] },
			message: `MDC 配置不可用：${String(error).slice(0, 80)}`,
			type: 'error',
			code: -1,
		}
	}
	finally {
		clearTimeout(timer)
	}
})
