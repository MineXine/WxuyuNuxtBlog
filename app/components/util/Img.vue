<script setup lang="ts">
import ImageComponent from '#build/mdc-image-component.mjs'
import { joinURL, withLeadingSlash, withTrailingSlash } from 'ufo'

export interface UtilImgProps {
	src: string
	width?: string | number
	height?: string | number
	alt?: string
	densities?: string
	mirror?: ImgService
	filter?: string
	/** 响应式宽度提示：让 image 模块按组件里的显示尺寸下发 */
	sizes?: string
	/** 首屏关键图：eager + fetchpriority=high + preload，避免 LCP 卡在加载延迟上 */
	priority?: boolean
	/** 手动指定加载策略（priority 为 true 时强制 eager） */
	loading?: 'lazy' | 'eager'
	/** 解码策略，默认 async（priority 用 sync 以尽快参与渲染） */
	decoding?: 'sync' | 'async' | 'auto'
}

const props = withDefaults(defineProps<UtilImgProps>(), {
	alt: '',
})

const src = computed(() => {
	if (props.src.startsWith('/') && !props.src.startsWith('//')) {
		const _base = withLeadingSlash(withTrailingSlash(useRuntimeConfig().app.baseURL))
		if (_base !== '/' && !props.src.startsWith(_base))
			return joinURL(_base, props.src)
	}
	if (props.mirror)
		return getImgUrl(props.src, props.mirror)
	return props.src
})
</script>

<template>
<component
	:is="ImageComponent"
	:src :alt :width :height :densities :sizes
	:loading="priority ? 'eager' : loading"
	:preload="priority || undefined"
	:fetchpriority="priority ? 'high' : undefined"
	:decoding="decoding ?? (priority ? 'sync' : 'async')"
	:style="{ filter }"
	:referrerpolicy="mirror ? 'no-referrer' : undefined"
/>
</template>
