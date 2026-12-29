<script setup lang="ts">
/**
 * ::branch-tree —— 自上而下的单头分支树（类文件树）。
 * 通过 blob 数据接口或 blobUrl 远程接口提供结构，渲染为继承页面字体的可拖动缩放画布。
 */
const props = defineProps<{
	title?: unknown
	description?: unknown
	blob?: unknown
	blobUrl?: unknown
	blockId?: string
}>()

const { svg, resolvedTitle, resolvedDescription, fallbackNodes, error, pending } = useBlobDiagram({
	blob: () => props.blob,
	blobUrl: () => props.blobUrl,
	title: () => props.title,
	description: () => props.description,
	mode: 'branch',
})
</script>

<template>
<UtilBlobDiagramStage
	:svg
	:title="resolvedTitle || '分支结构'"
	:description="resolvedDescription"
	:fallback-nodes="fallbackNodes"
	:error
	:loading="pending"
	:block-id="blockId"
	label="分支结构图"
/>
</template>
