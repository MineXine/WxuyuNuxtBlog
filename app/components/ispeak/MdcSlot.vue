<script setup lang="ts">
/**
 * MdcSlot — 渲染 MDC 块里的一个插槽
 *
 * 插槽内容有两种来源（由后台配置的 `slots[].kind` 决定）：
 * - `markdown`：走 @nuxt/content 的 MDC 解析，能嵌套 `:badge[]`、`**粗体**` 等
 * - `text`：当纯文本原样输出
 */
import { useMdcRender } from '~/composables/useMdc'

const props = withDefaults(defineProps<{
	/** 插槽内容 */
	text: string
	/** 是否按 markdown 解析 */
	markdown?: boolean
}>(), {
	markdown: false,
})

/** markdown 文本 → hast AST（复用博客的 MDC 渲染链路） */
const { body, loading } = useMdcRender(() => (props.markdown ? props.text : ''))
</script>

<template>
<ContentRenderer v-if="markdown && body" :value="body" />
<template v-else-if="!markdown">
	{{ text }}
</template>
<template v-else-if="!loading">
	{{ text }}
</template>
</template>
