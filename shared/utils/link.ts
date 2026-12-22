import { isPathFile } from 'site-config-stack/urls'
import { domainIcons, mainDomainIcons } from './icon'

const domainTip: Record<string, string> = {
	'github.io': 'GitHub Pages 域名',
	'netlify.app': 'Netlify 域名',
	'pages.dev': 'Cloudflare 域名',
	'thisis.host': '纸鹿提供的域名',
	'vercel.app': 'Vercel 域名',
	'zeabur.app': 'Zeabur 域名',
}

/**
 * 常见二级公共后缀。parse-domain 的完整规则集会显著增大首屏 JS，
 * 这里只保留站点实际会用到的平台域名；其余域名按最后两段处理。
 */
const privateSuffixes = new Set([
	'github.io',
	'gitlab.io',
	'netlify.app',
	'pages.dev',
	'vercel.app',
	'zeabur.app',
	'thisis.host',
	'zabaur.app',
])

/** 需要保留三段的 ICANN 后缀，避免把 `example.co.uk` 截成 `co.uk`。 */
const multiPartSuffixes = new Set([
	'com.cn',
	'net.cn',
	'org.cn',
	'edu.cn',
	'gov.cn',
	'co.uk',
	'org.uk',
	'ac.uk',
	'gov.uk',
	'co.jp',
	'ne.jp',
	'or.jp',
	'ac.jp',
	'com.au',
	'net.au',
	'org.au',
	'edu.au',
	'com.br',
	'com.mx',
	'com.sg',
	'com.hk',
	'com.tw',
])

function toHostname(url: string) {
	try {
		const normalized = url.startsWith('//') ? `https:${url}` : url.includes('://') ? url : `https://${url}`
		return new URL(normalized).hostname.replace(/\.$/, '')
	}
	catch {
		return url
	}
}

export function getDomain(url: string) {
	return toHostname(url)
}

export function getMainDomain(url: string, useIcann?: boolean) {
	const hostname = getDomain(url)
	const parts = hostname.split('.')
	if (parts.length <= 2)
		return hostname

	const lastTwo = parts.slice(-2).join('.')
	const lastThree = parts.slice(-3).join('.')

	// 非 ICANN 模式保留平台后缀前的一段，例如 a.b.github.io -> b.github.io。
	if (!useIcann && privateSuffixes.has(lastTwo))
		return lastThree

	// ICANN 模式把平台后缀视为公共后缀：a.b.github.io -> github.io。
	if (useIcann && privateSuffixes.has(lastTwo))
		return lastTwo

	if (multiPartSuffixes.has(lastTwo))
		return lastThree

	return lastTwo
}

export function getDomainIcon(url: string) {
	const domain = getDomain(url)
	const mainDomain = getMainDomain(url, true)
	if (domain in domainIcons)
		return domainIcons[domain]
	return mainDomainIcons[mainDomain]
}

export function getDomainType(mainDomain: string) {
	return domainTip[mainDomain]
}

const githubUsernameRegex = /github\.com\/([a-zA-Z0-9-]+)(?:\/[^/]+)?(\/?)$/

export function getGithubUsername(url?: string) {
	if (!url)
		return ''
	return url.match(githubUsernameRegex)?.[1] ?? ''
}

export function isExtLink(url?: string) {
	return url
		? url.includes(':') || url.startsWith('//') || !!isPathFile(url)
		: false
}

export function safelyDecodeUriComponent(str: string) {
	try {
		return decodeURIComponent(str)
	}
	catch {
		return str
	}
}

/** 静态托管添加的尾斜杠不应改变页面身份或 Content 缓存键。 */
export function normalizeContentPath(path: string) {
	return path.replace(/\/+$/, '') || '/'
}
