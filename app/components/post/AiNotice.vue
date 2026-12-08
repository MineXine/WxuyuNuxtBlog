<script setup lang="ts">
/**
 * PostAiNotice — AI 辅助创作提示条
 *
 * 文章里写：
 * ```yaml
 * AiNotice:
 *   type: 腾讯元宝
 * ```
 * 标题下方就会出现「{图标} 本篇文章使用 腾讯元宝 辅助创作，请注意甄别。」，
 * 图标由 type 自动匹配（见 app/utils/aiIcons.ts）；没配置时不渲染。
 */
import type { AiNoticeSchema } from '~~/content.config'
import { getAiIcon } from '~/utils/aiIcons'

const props = defineProps<{
	/** 文章里的 AiNotice 配置 */
	aiNotice?: AiNoticeSchema | null
}>()

/** AI 名称 */
const aiType = computed(() => props.aiNotice?.type?.trim() || '')

/** 图标（由名称自动匹配） */
const aiIcon = computed(() => getAiIcon(aiType.value))
</script>

<template>
<div v-if="aiType" class="ai-notice">
	<Icon :name="aiIcon" class="ai-notice-icon" />
	<span class="ai-notice-text">
		本篇文章使用 <strong class="ai-notice-name">{{ aiType }}</strong> 辅助创作，请注意甄别。
	</span>
</div>
</template>

<style lang="scss" scoped>
.ai-notice {
	display: flex;
	align-items: center;
	gap: 0.45em;
	padding: 0.4em 0.7em;
	border: 1px solid color-mix(in srgb, var(--c-primary) 24%, transparent);
	border-radius: 8px;
	background: color-mix(in srgb, var(--c-primary) 8%, transparent);
	font-size: 0.78rem;
	line-height: 1.5;
	color: var(--c-text-2);
}

.ai-notice-icon {
	flex: none;
	font-size: 1.05em;
	color: var(--c-primary);
}

.ai-notice-text {
	min-width: 0;
}

.ai-notice-name {
	font-weight: 600;
	color: var(--c-primary);
}
</style>
