import type { BlobDiagramData, BlobDiagramTheme, BlobNode } from '~/utils/blobDiagram'
import {
	buildBranchCanvas,
	buildMindMapCanvas,
	DEFAULT_BLOB_THEME,
	normalizeBlobData,
	parseBlobPayload,
	readBlobDiagramTheme,
	renderBlobDiagramSvg,
} from '~/utils/blobDiagram'

export interface UseBlobDiagramOptions {
	blob: MaybeRefOrGetter<unknown>
	blobUrl?: MaybeRefOrGetter<string | undefined>
	title?: MaybeRefOrGetter<unknown>
	description?: MaybeRefOrGetter<unknown>
	mode: 'branch' | 'mindmap'
	columns?: MaybeRefOrGetter<number | 'auto' | undefined>
	heads?: MaybeRefOrGetter<'auto' | 'single' | 'multi' | undefined>
}

function asText(value: unknown): string {
	return typeof value === 'string' ? value.trim() : ''
}

/** 统一处理 blob 数据属性、远程 blobUrl 接口与主题色，输出可直接转 Blob URL 的 SVG。 */
export function useBlobDiagram(options: UseBlobDiagramOptions) {
	const colorMode = useColorMode()
	const data = shallowRef<BlobDiagramData>({ nodes: [] })
	const remoteSvg = ref('')
	const theme = shallowRef<BlobDiagramTheme>(DEFAULT_BLOB_THEME)
	const error = ref('')
	const pending = ref(false)

	const resolvedTitle = computed(() => asText(toValue(options.title)) || asText(data.value.title))
	const resolvedDescription = computed(() => asText(toValue(options.description)) || asText(data.value.description))
	const fallbackNodes = computed<BlobNode[]>(() => data.value.nodes)

	async function loadRemote(url: string) {
		if (!import.meta.client)
			return
		pending.value = true
		error.value = ''
		try {
			const response = await fetch(url)
			if (!response.ok)
				throw new Error(`HTTP ${response.status}`)
			const payload = parseBlobPayload(await response.text(), response.headers.get('content-type') || '')
			if (payload.svg) {
				remoteSvg.value = payload.svg
				data.value = { nodes: [] }
			}
			else {
				remoteSvg.value = ''
				data.value = payload.data ?? { nodes: [] }
			}
		}
		catch (cause) {
			error.value = `远程 Blob 接口加载失败：${cause instanceof Error ? cause.message : String(cause)}`
		}
		finally {
			pending.value = false
		}
	}

	watch(() => toValue(options.blob), (blob) => {
		if (toValue(options.blobUrl))
			return
		remoteSvg.value = ''
		data.value = normalizeBlobData(blob)
	}, { immediate: true })

	watch(() => toValue(options.blobUrl), (rawUrl) => {
		const url = asText(rawUrl)
		if (!url) {
			remoteSvg.value = ''
			return
		}
		loadRemote(url)
	}, { immediate: true })

	const svg = computed(() => {
		if (remoteSvg.value)
			return remoteSvg.value
		if (!data.value.nodes.length)
			return ''
		const canvas = options.mode === 'branch'
			? buildBranchCanvas(data.value, theme.value)
			: buildMindMapCanvas(data.value, {
					columns: toValue(options.columns),
					heads: toValue(options.heads),
					theme: theme.value,
				})
		return renderBlobDiagramSvg(canvas, theme.value, resolvedTitle.value || 'Blob 结构图', {
			title: resolvedTitle.value,
			description: resolvedDescription.value,
		}).svg
	})

	function refreshTheme() {
		if (!import.meta.client)
			return
		theme.value = readBlobDiagramTheme()
	}

	onMounted(() => {
		refreshTheme()
		document.fonts?.ready.then(refreshTheme)
		watch(colorMode, () => nextTick(refreshTheme))
	})

	return {
		data,
		svg,
		resolvedTitle,
		resolvedDescription,
		fallbackNodes,
		error,
		pending,
	}
}
