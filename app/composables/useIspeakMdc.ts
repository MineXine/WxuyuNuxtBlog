/**
 * useIspeakMdc — ISPEAK 说说的 MDC 配置注入
 *
 * 后台（kkadmin.open.minexine.com/mdc）给 39 个 MDC 组件各配了一份「配置项」：
 * 每个字段的类型与默认值（`fields[].default`）、插槽说明、示例等。
 * 公开接口 `/mdc/public` 可以取到这份配置。
 *
 * 这里的职责：
 * 1. `fetchIspeakMdcConfig()` 拉配置并整理成按组件名索引的 Map
 * 2. `provideIspeakMdc()` / `useInjectedIspeakMdc()` 做**页面级注入**
 *    —— 只有 ispeak 页面 provide，渲染器 inject 得到配置；
 *    文章页走 @nuxt/content 的 MDC 渲染，拿不到这份配置，互不影响
 * 3. `resolveBlockProps()` 用配置里的默认值给 `mdc.blocks[].props` 补齐缺省字段
 */
import type { InjectionKey, Ref } from 'vue'

/** 单个配置字段（后台配置面板里的一项） */
export interface MdcField {
	/** 字段名（对应组件 prop） */
	key: string
	/** 面板里显示的中文名 */
	label: string
	/** 控件类型 */
	type: string
	/** 默认值 —— 注入时用它补 props */
	default?: unknown
	/** 占位提示 */
	placeholder?: string
	/** select 的可选项 */
	options?: { label: string, value: unknown }[]
}

/** 插槽定义 */
export interface MdcSlot {
	/** 插槽名 */
	key: string
	/** 面板里显示的中文名 */
	label: string
	/** markdown 需要走 MDC 渲染，text 当纯文本 */
	kind: 'markdown' | 'text'
	/** 是否必填 */
	required?: boolean
	/** 面板提示 */
	hint?: string
}

/** 单个 MDC 组件的配置 */
export interface MdcComponentConfig {
	/** 组件名，与 content/ 目录下的文件名对应（Badge → ContentBadge） */
	key: string
	/** 中文名 */
	label: string
	/** 分类（提示 / 排版 / 媒体 …） */
	category: string
	/** 是否原始渲染（hero 系列等特殊组件） */
	raw: boolean
	fields: MdcField[]
	slots: MdcSlot[]
	example?: { props?: Record<string, unknown>, slots?: Record<string, string> }
}

/** 说说上挂载的一个 MDC 块 */
export interface MdcBlock {
	id?: string
	/** 组件名 */
	comp: string
	/** 组件属性 */
	props?: Record<string, unknown>
	/** 插槽内容（markdown / 纯文本） */
	slots?: Record<string, string>
}

/** 页面级注入的配置集合 */
export interface IspeakMdcConfig {
	/** 配置版本号 */
	version: number
	/** 组件名 → 配置 */
	byKey: Map<string, MdcComponentConfig>
	/** 组件配置列表（按上游顺序） */
	list: MdcComponentConfig[]
	/** 上游不可用时的说明（空串表示正常） */
	error: string
}

/** 注入键：用 Symbol 避免和站内其他 provide 撞名 */
export const ISPEAK_MDC_KEY: InjectionKey<Ref<IspeakMdcConfig>> = Symbol('ispeak-mdc-config')

/** 上游返回体的形状 */
interface MdcPublicResponse {
	data?: { version?: number, components?: MdcComponentConfig[] }
	message?: string
	code?: number
}

/**
 * 拉取并整理 MDC 配置
 *
 * @returns 配置集合（上游失败时返回空集合 + error 说明）
 */
export async function fetchIspeakMdcConfig(): Promise<IspeakMdcConfig> {
	try {
		const response = await $fetch<MdcPublicResponse>('/api/mdc/public')
		const components = response.data?.components ?? []
		const byKey = new Map<string, MdcComponentConfig>()
		for (const item of components) {
			if (item?.key)
				byKey.set(item.key, item)
		}
		return {
			version: response.data?.version ?? 0,
			byKey,
			list: components,
			error: byKey.size ? '' : (response.message ?? 'MDC 配置为空'),
		}
	}
	catch (error) {
		return {
			version: 0,
			byKey: new Map(),
			list: [],
			error: `MDC 配置加载失败：${String(error).slice(0, 80)}`,
		}
	}
}

/**
 * 在 ispeak 页面注入配置（仅该页面的子孙组件可读取）
 *
 * @param config 配置集合
 * @returns 同一个配置（方便链式使用）
 */
export function provideIspeakMdc(config: Ref<IspeakMdcConfig> | IspeakMdcConfig): Ref<IspeakMdcConfig> {
	const state = isRef(config) ? config : ref(config)
	provide(ISPEAK_MDC_KEY, state)
	return state
}

/**
 * 读取页面注入的配置
 *
 * 非 ispeak 页面调用会拿到 null —— 这正是「仅在 ispeak 页面生效」的实现方式。
 *
 * @returns 配置集合或 null
 */
export function useInjectedIspeakMdc(): Ref<IspeakMdcConfig> | null {
	return inject(ISPEAK_MDC_KEY, null)
}

/**
 * 用配置补全一个 MDC 块的 props
 *
 * 规则：块里显式给了值就用块里的；没给才用配置的 `default`。
 * 空字符串默认值不补（避免把 Badge.text 之类清空）。
 *
 * @param block 说说里的 MDC 块
 * @param config 页面注入的配置（可为 null）
 * @returns 补全后的 props
 */
export function resolveBlockProps(block: MdcBlock, config: IspeakMdcConfig | null): Record<string, unknown> {
	const props: Record<string, unknown> = { ...(block.props ?? {}) }
	const componentConfig = config?.byKey.get(block.comp)
	if (!componentConfig?.fields?.length)
		return props

	for (const field of componentConfig.fields) {
		if (props[field.key] !== undefined)
			continue
		if (field.default === undefined || field.default === '')
			continue
		props[field.key] = field.default
	}
	return props
}

/**
 * 组件名 → content 目录组件名
 *
 * `Badge` → `ContentBadge`；`hero` → `ContentHero`；`heroSpecial` → `ContentHeroSpecial`
 *
 * @param comp 上游给的组件名
 * @returns 站内组件名
 */
export function toContentComponentName(comp: string): string {
	if (!comp)
		return ''
	const pascal = comp.charAt(0).toUpperCase() + comp.slice(1)
	return `Content${pascal}`
}
