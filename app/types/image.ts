/** 图片提供方。ipx 由 Nuxt Image 在构建期生成 _ipx 变体。 */
export type ImageTransformProvider = 'none' | 'ipx' | 'wsrv' | 'custom'

/** inside 等比缩放到给定边长内（默认），cover 会按目标尺寸裁切。 */
export type ImageFit = 'inside' | 'cover'

export type ImageFormat = 'webp' | 'avif' | 'auto'

export interface ImageTransformConfig {
	provider: ImageTransformProvider
	/** custom 模式的端点，接收 url / w / h / fit / q / format 查询参数 */
	customBase?: string
	/** 站内相对路径转绝对 URL 时使用的站点地址 */
	baseUrl?: string
	quality?: number
	/** 未声明显示宽度时使用的候选宽度 */
	widths?: number[]
	maxWidth?: number
}

export interface ImageTransformOptions {
	width?: number
	height?: number
	fit?: ImageFit
	quality?: number
	format?: ImageFormat
}
