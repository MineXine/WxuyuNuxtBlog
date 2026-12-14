import blogConfig from '~~/blog.config'

interface TwikooRecentComment {
	id?: string
	url?: string
	nick?: string
	avatar?: string
	mailMd5?: string
	created?: number
	comment?: string
	commentText?: string
}

interface ConsoleRecentComment {
	id: string
	nick: string
	avatar: string
	text: string
	url: string
	created: number
}

/** Twikoo 的 HTML 作为兜底，正常优先用纯文本字段 */
function plainText(comment: TwikooRecentComment) {
	const text = comment.commentText || comment.comment || ''
	return text
		.replace(/<br\s*\/?>/gi, ' ')
		.replace(/<[^>]+>/g, ' ')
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
	const endpoint = blogConfig.twikoo?.envId

	if (!endpoint)
		return []

	try {
		const result = await $fetch<{ data?: TwikooRecentComment[] }>(endpoint, {
			method: 'POST',
			body: { event: 'GET_RECENT_COMMENTS', pageSize: limit },
			timeout: 8000,
		})

		return (result.data ?? [])
			.map((comment): ConsoleRecentComment => ({
				id: comment.id || `${comment.nick}-${comment.created}`,
				nick: comment.nick || '匿名访客',
				avatar: comment.avatar || `https://weavatar.com/avatar/${comment.mailMd5}?d=identicon`,
				text: plainText(comment),
				url: absoluteUrl(comment.url || '/'),
				created: Number(comment.created) || 0,
			}))
			.filter(comment => comment.text)
			.slice(0, limit)
	}
	catch (error) {
		console.warn('[console] 最近评论获取失败：', String(error).slice(0, 200))
		return []
	}
}, {
	maxAge: 60 * 5,
	staleMaxAge: 60 * 30,
})
