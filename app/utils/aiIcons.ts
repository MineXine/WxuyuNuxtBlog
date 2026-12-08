/**
 * aiIcons.ts — AI 名称 → 图标名映射
 *
 * 文章只写 `AiNotice.type`（如「腾讯元宝」「Claude」），图标由这里按关键词匹配，
 * 匹配不到时统一用通用的机器人/闪光图标，保证任何名字都有图标可显示。
 *
 * 说明：iconify 的 `simple-icons:` 集合里收录了主流服务的官方标志；
 * 国内部分产品没有官方标志，落到通用图标。
 */

/** 兜底图标 */
export const AI_FALLBACK_ICON = 'ph:sparkle-bold'

/** 关键词 → 图标（按顺序匹配，先命中先返回） */
const AI_ICON_RULES: { keywords: string[], icon: string }[] = [
	{ keywords: ['chatgpt', 'gpt', 'openai'], icon: 'simple-icons:openai' },
	{ keywords: ['claude', 'anthropic'], icon: 'simple-icons:anthropic' },
	{ keywords: ['gemini', 'bard', '谷歌', 'google'], icon: 'simple-icons:googlegemini' },
	{ keywords: ['deepseek', '深度求索'], icon: 'simple-icons:deepseek' },
	{ keywords: ['copilot', 'github'], icon: 'simple-icons:githubcopilot' },
	{ keywords: ['grok', 'xai'], icon: 'simple-icons:x' },
	{ keywords: ['llama', 'meta'], icon: 'simple-icons:meta' },
	{ keywords: ['mistral'], icon: 'simple-icons:mistralai' },
	{ keywords: ['huggingface', 'hugging face'], icon: 'simple-icons:huggingface' },
	{ keywords: ['perplexity'], icon: 'simple-icons:perplexity' },
	{ keywords: ['qwen', '通义', '千问'], icon: 'simple-icons:alibabacloud' },
	{ keywords: ['ernie', '文心', '百度'], icon: 'simple-icons:baidu' },
	{ keywords: ['moonshot', 'kimi', '月之暗面'], icon: 'ph:moon-stars-bold' },
	{ keywords: ['doubao', '豆包', '字节', 'bytedance'], icon: 'ph:music-notes-bold' },
	{ keywords: ['yuanbao', '元宝', '腾讯', 'hunyuan', '混元'], icon: 'ph:chat-circle-dots-bold' },
	{ keywords: ['glm', 'chatglm', '智谱'], icon: 'ph:brain-bold' },
	{ keywords: ['bing'], icon: 'simple-icons:bing' },
]

/**
 * 根据 AI 名称取图标
 *
 * @param type AI 名称（大小写、中英文均可）
 * @returns iconify 图标名
 */
export function getAiIcon(type?: string): string {
	if (!type)
		return AI_FALLBACK_ICON
	const normalized = type.toLowerCase()
	for (const rule of AI_ICON_RULES) {
		if (rule.keywords.some(keyword => normalized.includes(keyword)))
			return rule.icon
	}
	return AI_FALLBACK_ICON
}
