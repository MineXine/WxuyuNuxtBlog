<script setup lang="ts">
/**
 * MdcBlocks — 渲染说说里挂载的 MDC 块列表
 *
 * 数据形状（由后台 MDC 编辑器写入）：
 * ```json
 * { "version": 1, "blocks": [{ "comp": "Badge", "props": { "text": "Nuxt" } }] }
 * ```
 *
 * 渲染要点：
 * 1. `comp` 直接对应 `app/components/content/` 下的组件（Badge → ContentBadge）
 * 2. props 先用页面注入的 MDC 配置补默认值，再交给组件
 * 3. 插槽按后台配置的 `slots[].kind` 决定走 markdown 还是纯文本
 * 4. 站内没有的组件给一条降级提示，不让整条说说渲染失败
 */
import type { Component } from 'vue'
import type { MdcBlock } from '~/composables/useIspeakMdc'
import { resolveBlockProps, useInjectedIspeakMdc } from '~/composables/useIspeakMdc'

const props = defineProps<{
	/** 说说里的 MDC 块 */
	blocks?: MdcBlock[] | null
}>()

/** 页面注入的配置 —— 只有 ispeak 页面 provide 过，这里才拿得到 */
const injectedConfig = useInjectedIspeakMdc()
const config = computed(() => injectedConfig?.value ?? null)

/**
 * 站内 MDC 组件表
 *
 * content/ 目录下的组件是编译期按需导入的，运行时查 vueApp.component() 查不到，
 * 这里用 glob 拿到懒加载函数，按组件名匹配。
 */
const CONTENT_MODULES = import.meta.glob('~/components/content/*.vue')

/** 组件名 → 懒加载组件（找不到返回 null） */
function resolveContentComponent(comp: string) {
	if (!comp)
		return null
	const pascal = comp.charAt(0).toUpperCase() + comp.slice(1)
	const key = Object.keys(CONTENT_MODULES).find(path =>
		path.endsWith(`/${comp}.vue`) || path.endsWith(`/${pascal}.vue`),
	)
	if (!key)
		return null
	return defineAsyncComponent(CONTENT_MODULES[key] as () => Promise<{ default: Component }>)
}

/** 解析每块：组件实例 / 补全后的 props / 插槽定义 */
const items = computed(() => (props.blocks ?? []).map((block, index) => {
	const cfg = config.value?.byKey.get(block.comp) ?? null
	const component = resolveContentComponent(block.comp)
	return {
		key: block.id ?? `${block.comp || 'block'}-${index}`,
		block,
		component,
		cfg,
		props: resolveBlockProps(block, config.value),
	}
}))
</script>

<template>
<div v-if="items.length" class="mdc-blocks">
	<template v-for="item in items" :key="item.key">
		<component :is="item.component" v-if="item.component" v-bind="item.props">
			<!-- 按配置里的插槽定义逐个渲染 -->
			<template v-for="slot in item.cfg?.slots ?? []" :key="slot.key" #[slot.key]>
				<IspeakMdcSlot
					v-if="item.block.slots?.[slot.key]"
					:text="item.block.slots[slot.key]"
					:markdown="slot.kind === 'markdown'"
				/>
			</template>
			<!-- 上游没给插槽定义时的兜底 -->
			<template v-if="!item.cfg?.slots?.length && item.block.slots?.default" #default>
				<IspeakMdcSlot :text="item.block.slots.default" markdown />
			</template>
		</component>
		<span v-else class="mdc-blocks-unknown" :title="`组件 ${item.block.comp} 未在站内注册`">
			[{{ item.cfg?.label || item.block.comp }}]
		</span>
	</template>
</div>
</template>

<style lang="scss" scoped>
.mdc-blocks {
	display: flex;
	flex-wrap: wrap;
	align-items: center;
	gap: 0.5em;
}

.mdc-blocks-unknown {
	padding: 0.15em 0.5em;
	border-radius: 6px;
	background: color-mix(in srgb, var(--c-text) 8%, transparent);
	font-size: 0.8em;
	color: var(--c-text-3);
}
</style>
