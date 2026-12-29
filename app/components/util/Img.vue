<script setup lang="ts">
import type { ImageFit, ImageFormat } from '~/types/image'
import { joinURL, withLeadingSlash, withTrailingSlash } from 'ufo'

export interface UtilImgProps {
	src: string
	width?: string | number
	height?: string | number
	alt?: string
	/** 兼容旧用法：预设像素密度描述 */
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
	/** 在 head 中预加载（仅 LCP 图使用，避免多个 preload 互相争抢） */
	preload?: boolean
	loading?: 'lazy' | 'eager'
}

const props = withDefaults(defineProps<UtilImgProps>(), {
	alt: '',
})

const appConfig = useAppConfig()

/** 站内相对路径补上 baseURL；镜像服务只用于外链回退。 */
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
const declaredWidth = computed(() => numericWidth.value ?? toPositiveNumber(props.displayWidth) ?? 720)

const isExternal = computed(() => /^(?:[a-z][\d+.a-z-]*:)?\/\//i.test(resolvedSrc.value)
	|| resolvedSrc.value.startsWith('data:')
	|| resolvedSrc.value.startsWith('blob:'))

/** 站内图片统一走 Nuxt Image 的 IPX 构建产物；外链和镜像图保持原图。 */
const useIpx = computed(() => !isExternal.value && !props.mirror && appConfig.image.provider !== 'none')

/** 若某个 _ipx 变体未随构建生成，回退原图，避免封面空白。 */
const transformFailed = ref(false)
function onImgError() {
	if (!transformFailed.value && useIpx.value)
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
<NuxtImg
	v-if="useIpx && !transformFailed"
	:src="resolvedSrc"
	:width="declaredWidth"
	:height="numericHeight"
	:densities="densities ?? '1x 1.5x 2x'"
	:fit="fit"
	:quality="quality"
	:format="format === 'auto' ? undefined : format"
	:alt
	:style
	:loading="priority ? 'eager' : loading ?? 'lazy'"
	:fetchpriority="priority ? 'high' : undefined"
	:preload="preload"
	:referrerpolicy="mirror ? 'no-referrer' : undefined"
	decoding="async"
	@error="onImgError"
/>
<img
	v-else
	:src="resolvedSrc"
	:alt
	:style
	:loading="priority ? 'eager' : loading ?? 'lazy'"
	:fetchpriority="priority ? 'high' : undefined"
	:referrerpolicy="mirror ? 'no-referrer' : undefined"
	decoding="async"
>
</template>
