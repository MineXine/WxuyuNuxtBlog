<script setup lang="ts">
import type { ImageFit, ImageFormat, ImageTransformConfig } from '~/types/image'
import { joinURL, withLeadingSlash, withTrailingSlash } from 'ufo'

export interface UtilImgProps {
	src: string
	width?: string | number
	height?: string | number
	alt?: string
	/** 兼容旧用法：预设像素密度描述；新代码用 displayWidth / sizes 控制 srcset */
	densities?: string
	mirror?: ImgService
	filter?: string
	/** 组件内图片的 1x 显示宽度（CSS px），用于生成 1x / 1.5x / 2x 候选 */
	displayWidth?: string | number
	sizes?: string
	fit?: ImageFit
	quality?: number
	format?: ImageFormat
	/** 首屏关键图：立即加载并提高优先级 */
	priority?: boolean
	loading?: 'lazy' | 'eager'
}

const props = withDefaults(defineProps<UtilImgProps>(), {
	alt: '',
})

const appConfig = useAppConfig()

const config = computed<ImageTransformConfig>(() => ({
	provider: import.meta.dev && !appConfig.image.devTransform ? 'none' : appConfig.image.provider,
	customBase: appConfig.image.customBase,
	baseUrl: appConfig.image.baseUrl || appConfig.url,
	quality: appConfig.image.quality,
	widths: appConfig.image.widths,
	maxWidth: appConfig.image.maxWidth,
}))

/** 站内相对路径补上 baseURL，镜像服务在此之后拼接。 */
const resolvedSrc = computed(() => {
	let src = props.src
	if (src.startsWith('/') && !src.startsWith('//')) {
		const base = withLeadingSlash(withTrailingSlash(useRuntimeConfig().app.baseURL))
		if (base !== '/' && !src.startsWith(base))
			src = joinURL(base, src)
	}
	if (props.mirror)
		src = getImgUrl(src, props.mirror)
	return src
})

function toPositiveNumber(value?: string | number) {
	const num = typeof value === 'number' ? value : Number(value)
	return Number.isFinite(num) && num > 0 ? num : undefined
}

const numericWidth = computed(() => toPositiveNumber(props.width))
const numericHeight = computed(() => toPositiveNumber(props.height))
// 未声明显示宽度时按正文宽度估算，避免为默认图拉取 4K 原图
const displayWidth = computed(() => toPositiveNumber(props.displayWidth) ?? numericWidth.value ?? 720)

const widths = computed(() => getImageWidths(displayWidth.value, config.value))
// 无 srcset 支持时用 1.5x 兜底，避免默认图偏糊
const fallbackWidth = computed(() => widths.value[1] ?? widths.value[0] ?? displayWidth.value)

/** 缩放服务不可用时回退原图，只回退一次，避免循环。 */
const transformFailed = ref(false)

const transformOptions = computed(() => ({
	fit: props.fit,
	quality: props.quality,
	format: props.format,
}))

const src = computed(() => transformFailed.value
	? resolvedSrc.value
	: getImageTransformUrl(
			resolvedSrc.value,
			{ ...transformOptions.value, width: fallbackWidth.value },
			config.value,
		))

const srcset = computed(() => transformFailed.value
	? ''
	: getImageSrcSet(
			resolvedSrc.value,
			widths.value,
			transformOptions.value,
			config.value,
		))

function onError() {
	if (!transformFailed.value && config.value.provider !== 'none')
		transformFailed.value = true
}

const style = computed(() => ({
	filter: props.filter,
	maxWidth: props.width && props.height ? `min(100%, ${ensurePx(props.width)})` : undefined,
	maxHeight: ensurePx(props.height),
	aspectRatio: numericWidth.value && numericHeight.value ? `${numericWidth.value} / ${numericHeight.value}` : undefined,
}))
</script>

<template>
<img
	:src
	:srcset="srcset || undefined"
	:sizes="srcset ? sizes : undefined"
	:alt
	:style
	:loading="priority ? 'eager' : loading ?? 'lazy'"
	:fetchpriority="priority ? 'high' : undefined"
	:referrerpolicy="mirror ? 'no-referrer' : undefined"
	decoding="async"
	@error="onError"
>
</template>
