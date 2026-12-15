<script setup lang="ts">
import type Artalk from 'artalk'
import { joinURL, withLeadingSlash, withTrailingSlash } from 'ufo'
import { LazyPopoverLightbox } from '#components'
import 'artalk/Artalk.css'

type ArtalkInstance = InstanceType<typeof Artalk>

const props = defineProps<{
	/** 自定义页面标识；默认使用当前路由路径 */
	pageKey?: string
}>()

const appConfig = useAppConfig()
const route = useRoute()
const colorMode = useColorMode()
const modalStore = useModalStore()

const mountEl = useTemplateRef<HTMLDivElement>('mount')
const activeImage = shallowRef<HTMLImageElement | null>(null)
const status = ref<'loading' | 'ready' | 'error'>('loading')
const errorText = ref('')

let instance: ArtalkInstance | null = null
let observer: MutationObserver | undefined
let initToken = 0

const pageKey = computed(() => props.pageKey || route.path)
const server = computed(() => (appConfig.artalk?.server || '').replace(/\/+$/, ''))

/** 本地表情包清单：避免依赖 Artalk 后端或远程 CDN 的表情配置。 */
const emoticonUrl = computed(() => joinURL(
	withLeadingSlash(withTrailingSlash(useRuntimeConfig().app.baseURL)),
	'emoji/artalk/local.json',
))

const { open: openLightbox } = modalStore.use(
	() => h(LazyPopoverLightbox, {
		el: activeImage.value!,
		caption: '',
	}),
	{ unique: true },
)

/** 为 Artalk 渲染出的评论图片接入站内灯箱。 */
function enhanceImages() {
	const root = mountEl.value
	if (!root)
		return

	root.querySelectorAll<HTMLImageElement>('.atk-content img').forEach((image) => {
		if (image.dataset.blogLightbox === 'done')
			return
		image.dataset.blogLightbox = 'done'
		image.style.cursor = 'zoom-in'
		image.addEventListener('click', (event) => {
			event.preventDefault()
			activeImage.value = image
			openLightbox()
		})
	})
}

function watchComments() {
	observer?.disconnect()
	if (!mountEl.value)
		return

	observer = new MutationObserver(enhanceImages)
	observer.observe(mountEl.value, { childList: true, subtree: true })
	enhanceImages()
}

function destroy() {
	observer?.disconnect()
	observer = undefined
	try {
		instance?.destroy()
	}
	catch {
		// Artalk 在页面快速切换时可能已自行卸载
	}
	instance = null
}

async function init() {
	const token = ++initToken
	destroy()

	if (!server.value) {
		status.value = 'error'
		errorText.value = '未配置 Artalk 服务地址，请在构建时设置 NUXT_PUBLIC_ARTALK_SERVER。'
		return
	}

	status.value = 'loading'
	errorText.value = ''
	await nextTick()

	try {
		const { default: ArtalkClient } = await import('artalk')
		if (token !== initToken || !mountEl.value)
			return

		const config: Parameters<typeof ArtalkClient.init>[0] = {
			el: mountEl.value,
			pageKey: pageKey.value,
			pageTitle: document.title.split(/\s+\|\s+/)[0] || document.title,
			server: server.value,
			site: appConfig.artalk.site,
			locale: 'zh-CN',
			// 强制使用前端配置，避免后端/远程表情包配置覆盖本地清单
			preferRemoteConf: false,
			darkMode: colorMode.value === 'dark',
			imgLazyLoad: 'native',
			emoticons: [emoticonUrl.value],
		}

		instance = ArtalkClient.init(config)
		instance.on('list-loaded', () => {
			nextTick(enhanceImages)
		})
		watchComments()
		status.value = 'ready'
	}
	catch (error) {
		if (token !== initToken)
			return
		status.value = 'error'
		errorText.value = error instanceof Error ? error.message : '评论系统加载失败'
	}
}

onMounted(() => {
	void init()
})

watch(pageKey, () => {
	void init()
})

watch(() => colorMode.value, (mode) => {
	instance?.setDarkMode(mode === 'dark')
})

onBeforeUnmount(() => {
	initToken++
	destroy()
})
</script>

<template>
<section class="z-comment">
	<h3 class="text-creative">
		评论区
	</h3>

	<div v-if="status === 'error'" class="comment-error" role="alert">
		<Icon name="ph:warning-circle-bold" />
		<span>{{ errorText }}</span>
	</div>

	<div id="artalk" ref="mount" class="artalk-mount" />

	<p v-if="status === 'loading'" class="comment-loading" aria-live="polite">
		<Icon name="line-md:loading-twotone-loop" />
		<span>评论加载中...</span>
	</p>
</section>
</template>

<style scoped>
.z-comment {
	margin: 3rem 1rem;

	> h3 {
		margin-top: 3rem;
		font-size: 1.25rem;
	}
}

.artalk-mount {
	min-height: 6rem;
	margin-top: 1rem;
}

.comment-loading,
.comment-error {
	display: flex;
	align-items: center;
	gap: 0.5em;
	margin: 1rem 0;
	font-size: 0.9em;
	color: var(--c-text-3);
}

.comment-error {
	color: var(--c-warning);
}

:deep(.atk-main-editor) {
	border: 0 !important;
	border-radius: 0.8rem !important;
	box-shadow: 0 0.1em 0.2em var(--ld-shadow);
	background-color: var(--ld-bg-card);
	transition:
		box-shadow 0.2s,
		transform 0.2s;

	&:hover {
		box-shadow: 0 0.5em 1em var(--ld-shadow);
		transform: translateY(-2px);
	}
}

:deep(.atk-textarea) {
	background-color: var(--ld-bg-card);
	font-family: var(--font-monospace);
	color: var(--c-text);
}

:deep(.atk-send-btn) {
	border-radius: 1rem !important;
	background-color: var(--c-primary) !important;
	transition: opacity 0.2s;
}

:deep(.atk-comment-wrap) {
	margin: 0.6rem 0;
	padding: 0;
	border-radius: 0.8rem;
	box-shadow: 0 0.1em 0.2em var(--ld-shadow);
	background-color: var(--ld-bg-card);
}

:deep(.atk-comment-wrap .atk-comment) {
	padding: 0.75rem;
}

:deep(.atk-comment-children > .atk-comment-wrap) {
	margin: 0.6rem 0 0;
	border-radius: 0;
	box-shadow: none;
	background-color: transparent;
}

:deep(.atk-avatar img) {
	border-radius: 50%;
}

:deep(.atk-nick a) {
	font-family: var(--font-basic);
	font-weight: 600;
	color: var(--c-primary);
}

:deep(.atk-time) {
	color: var(--c-text-3);
	font-variant-numeric: tabular-nums;
}

:deep(.atk-header),
:deep(.atk-actions) {
	display: flex;
	flex-wrap: wrap;
	align-items: center;
	gap: 0.5rem;
}

:deep(.atk-content) {
	overflow-wrap: anywhere;

	img {
		max-width: 100%;
		border-radius: 0.5em;
	}

	pre {
		overflow: auto;
		border-radius: 0.5rem;
		font-size: 0.85em;
	}

	p {
		margin: 0.2em 0;
	}

	menu, ol, ul:not(.atk-dropdown) {
		margin: 0.5em 0;
		padding-inline-start: 1.5em;
		list-style: revert;

		> li {
			margin: 0.2em 0;

			&::marker {
				color: var(--c-primary);
			}
		}
	}

	blockquote {
		margin: 0.5em 0;
		padding: 0.2em 0.5em;
		border-inline-start: 4px solid var(--c-border);
		border-radius: 4px;
		background-color: var(--c-bg-2);
		font-size: 0.9em;
	}

	a {
		padding: 0.05em 0.2em;
		background: linear-gradient(var(--c-primary-soft), var(--c-primary-soft)) no-repeat center bottom / 100% 0.1em;
		color: var(--c-primary);
		transition: background-size 0.2s;

		&:hover {
			background-size: 100% 100%;
		}
	}
}

:deep(.atk-emotion) {
	width: auto;
	height: 1.4em;
	vertical-align: text-bottom;
}
</style>
