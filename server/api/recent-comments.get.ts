import blogConfig from '~~/blog.config'

/** Artalk `/stats/latest_comments` 返回的最近评论字段 */
interface ArtalkRecentComment {
	id: number
	nick: string
	content: string
	content_marked?: string
	email_encrypted: string
	page_key: string
	page_url?: string
	date: string
}

interface ConsoleRecentComment {
	id: string
	nick: string
	avatar: string
	text: string
	url: string
	created: number
}

/** 控制台卡片只显示纯文本摘要，去掉 Markdown 与 HTML 标记。 */
function plainText(comment: ArtalkRecentComment) {
	return (comment.content || comment.content_marked || '')
		.replace(/!\[[^\]]*\]\([^)]*\)/g, '[图片]')
		.replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
		.replace(/<br\s*\/?>/gi, ' ')
		.replace(/<[^>]+>/g, ' ')
		.replace(/[`*_~>#]/g, '')
		.replace(/\s+/g, ' ')
		.trim()
}

function absoluteUrl(path: string) {
	try {
		return new URL(path || '/', blogConfig.url).toString()
	}
	catch {
		return blogConfig.url
	}
}

export default defineCachedEventHandler(async (event) => {
	const limit = Math.min(Math.max(Number(getQuery(event).limit) || 8, 1), 20)
	const endpoint = blogConfig.artalk.server

	if (!endpoint)
		return []

	try {
		const url = new URL('/api/v2/stats/latest_comments', endpoint)
		url.searchParams.set('limit', String(limit))
		url.searchParams.set('site_name', blogConfig.artalk.site)

		const result = await $fetch<{ data?: ArtalkRecentComment[] | { comments?: ArtalkRecentComment[] } }>(url.toString(), {
			timeout: 8000,
		})

		const data = result.data
		const list = Array.isArray(data)
			? data
			: (data && 'comments' in data && Array.isArray(data.comments) ? data.comments : [])

		return list
			.map((comment): ConsoleRecentComment => ({
				id: String(comment.id),
				nick: comment.nick || '匿名访客',
				avatar: comment.email_encrypted
					? `https://weavatar.com/avatar/${comment.email_encrypted}?d=identicon`
					: '',
				text: plainText(comment),
				url: absoluteUrl(comment.page_url || comment.page_key || '/'),
				created: Date.parse(comment.date) || 0,
			}))
			.filter(comment => comment.text)
			.slice(0, limit)
	}
	catch (error) {
		console.warn('[console] Artalk 最近评论获取失败：', String(error).slice(0, 200))
		return []
	}
}, {
	maxAge: 60 * 5,
	staleMaxAge: 60 * 30,
})
