<script setup lang="ts">
/**
 * ::mind-map —— 横向思维导图。
 * 单头为单一中心向右展开，多头支持单一横向带（columns=1）或多列横向网格（columns>=2）。
 */
const props = defineProps<{
	title?: unknown
	description?: unknown
	blob?: unknown
	blobUrl?: unknown
	columns?: unknown
	heads?: unknown
	blockId?: string
}>()

const normalizedColumns = computed<number | 'auto' | undefined>(() => {
	const raw = props.columns
	if (raw === undefined || raw === 'auto')
		return raw
	const parsed = typeof raw === 'number' ? raw : Number(raw)
	return Number.isFinite(parsed) ? parsed : 'auto'
})

const normalizedHeads = computed<'auto' | 'single' | 'multi' | undefined>(() => {
	const raw = props.heads
	return raw === 'single' || raw === 'multi' || raw === 'auto' ? raw : undefined
})

const { svg, resolvedTitle, resolvedDescription, fallbackNodes, error, pending } = useBlobDiagram({
	blob: () => props.blob,
	blobUrl: () => props.blobUrl,
	title: () => props.title,
	description: () => props.description,
	mode: 'mindmap',
	columns: normalizedColumns,
	heads: normalizedHeads,
})
</script>

<template>
<UtilBlobDiagramStage
	:svg
	:title="resolvedTitle || '思维导图'"
	:description="resolvedDescription"
	:fallback-nodes="fallbackNodes"
	:error
	:loading="pending"
	:block-id="blockId"
	label="思维导图"
/>
</template>
