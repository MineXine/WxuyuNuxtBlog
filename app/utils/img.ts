import type { ImageTransformConfig, ImageTransformOptions } from '~/types/image'

// @keep-sorted
const services = {
	baidu: 'https://image.baidu.com/search/down?url=',
	/** https://webp.se/fly/ */
	fly: 'https://fly.webp.se/?url=',
	/** https://wsrv.nl/docs/ */
	weserv: 'https://wsrv.nl/?url=',
}

export type ImgService = keyof typeof services | boolean

// https://wsrv.nl/docs/quick-reference.html
export function getWsrvGhAvatar(name = '', options: Record<string, any> = { size: 92 }) {
	const srcUrl = `github.com/${name}.png?size=${options.size}`
	delete options.size

	const params = new URLSearchParams(srcUrl)
	Object.entries(options).forEach(([key, value]) => params.set(key, value))
	return services.weserv + params.toString()
}

// https://docs.webp.se/public-services/github-avatar/
export function getGithubAvatar(name = '', options = { size: 120 }) {
	return `https://avatars-githubusercontent-webp.webp.se/${name}?s=${options.size}`
}

export const getGithubIcon = (name = '') => getWsrvGhAvatar(name, { size: 32, mask: 'circle' })

export enum OicqAvatarSize {
	Size1080,
	Size40,
	Size40_,
	Size100,
	Size140,
	Size640,
	Size40__ = 40,
	Size100_ = 100,
	Size640_ = 640,
}

// https://users.qzone.qq.com/fcg-bin/cgi_get_portrait.fcg?uins=
export function getOicqAvatar(qq = '', size = OicqAvatarSize.Size140) {
	return `https://q1.qlogo.cn/g?b=qq&nk=${qq}&s=${size}`
}

export enum QgroupAvatarSize {
	Size640,
	Size100 = 100,
	Size640_ = 640,
}

export function getOciqGroupAvatar(group = '', size = QgroupAvatarSize.Size100) {
	return `https://p.qlogo.cn/gh/${group}/${group}/${size}/`
}

interface GstaticFaviconOptions {
	provider?: 'gstatic'
	size?: 16 | 32 | 64 | 96 | 128 | 256 | 512
}

interface WebpseFaviconOptions {
	provider: 'google' | 'duckduckgo' | 'microlink'
	size?: number
}

// https://github.com/microlinkhq/unavatar
// https://docs.webp.se/public-services/unavatar/
export function getFavicon(domain: string, options?: GstaticFaviconOptions | WebpseFaviconOptions) {
	const { provider = 'gstatic', size = 32 } = options || {}
	if (provider === 'gstatic')
		return `https://t0.gstatic.cn/faviconV2?client=SOCIAL&fallback_opts=SIZE&url=http://${domain}&size=${size}`
	return `https://unavatar.webp.se/${provider}/${domain}?w=${size}`
}

export function getImgUrl(src: string, service?: ImgService | true) {
	if (!service)
		return src
	if (service === true)
		service = 'fly'
	if (service in services)
		return services[service] + src
	return src
}

const defaultWidths = [240, 320, 480, 640, 800, 960, 1280, 1600, 1920]

/** 站内相对路径转绝对 URL，供需要完整地址的图片服务使用。 */
export function toAbsoluteImageUrl(src: string, baseUrl?: string) {
	if (/^[a-z][\d+.a-z-]*:/i.test(src) || src.startsWith('//'))
		return src
	if (!baseUrl)
		return src
	try {
		return new URL(src, baseUrl).toString()
	}
	catch {
		return src
	}
}

/**
 * 由组件声明的显示宽度推导候选宽度。
 * 有显示宽度时只保留 1x / 1.5x / 2x 三档，避免为小图标生成整组尺寸。
 */
export function getImageWidths(displayWidth?: number, config?: ImageTransformConfig) {
	const maxWidth = config?.maxWidth ?? 2048
	const steps = (config?.widths?.length ? config.widths : defaultWidths)
		.filter(width => width > 0 && width <= maxWidth)
		.sort((a, b) => a - b)

	if (!displayWidth || !Number.isFinite(displayWidth) || displayWidth <= 0)
		return steps

	const widths = [displayWidth, displayWidth * 1.5, displayWidth * 2]
		.map(width => Math.min(Math.ceil(width), maxWidth))
		.filter(width => width > 0)

	return [...new Set(widths)].sort((a, b) => a - b)
}

/** 生成一次运行时缩放请求；未启用服务时原样返回。 */
export function getImageTransformUrl(
	src: string,
	options: ImageTransformOptions = {},
	config?: ImageTransformConfig,
) {
	const provider = config?.provider ?? 'none'
	if (provider === 'none' || !src || src.startsWith('data:') || src.startsWith('blob:'))
		return src

	const width = options.width ? Math.round(options.width) : undefined
	const height = options.height ? Math.round(options.height) : undefined
	const fit = options.fit ?? 'inside'
	const quality = options.quality ?? config?.quality ?? 78
	const format = options.format ?? 'webp'

	const params = new URLSearchParams()
	params.set('url', toAbsoluteImageUrl(src, config?.baseUrl))
	if (width)
		params.set('w', String(width))
	if (height)
		params.set('h', String(height))
	params.set('fit', fit)
	params.set('q', String(quality))
	params.set('format', format)

	if (provider === 'wsrv') {
		params.delete('format')
		// wsrv 使用 output 指定输出格式，auto 交给它自行协商为 webp
		params.set('output', format === 'auto' ? 'webp' : format)
		return `https://wsrv.nl/?${params.toString()}`
	}

	if (provider === 'custom' && config?.customBase) {
		const separator = config.customBase.includes('?') ? '&' : '?'
		return `${config.customBase}${separator}${params.toString()}`
	}

	return src
}

export function getImageSrcSet(
	src: string,
	widths: number[],
	options: ImageTransformOptions,
	config?: ImageTransformConfig,
) {
	if ((config?.provider ?? 'none') === 'none' || widths.length < 2)
		return ''

	return widths
		.map(width => `${getImageTransformUrl(src, { ...options, width }, config)} ${width}w`)
		.join(', ')
}
