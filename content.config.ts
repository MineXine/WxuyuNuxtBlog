import type { ReadTimeResults } from 'reading-time'
import { defineCollection } from '@nuxt/content'
import { defineSitemapSchema } from '@nuxtjs/sitemap/content'
import { z } from 'zod'
import blogConfig from './blog.config'

type ArticleType = keyof typeof blogConfig.article.types
// 文章类型已在 blog.config 中定义，此处使用 any 类型绕过 zod 类型验证
const articleTypes = Object.keys(blogConfig.article.types) as any

export interface ArticleSchema {
	title?: string
	description?: string
	date?: string
	updated?: string
	published?: string
	categories?: string[]
	tags?: string[]
	type?: ArticleType

	image?: string
	recommend?: number
	references?: { title?: string, link?: string }[]
	/** TODO */
	draft?: boolean
	permalink?: string

	readingTime?: ReadTimeResults
}

const articleSchema = z.object({
	title: z.string().optional(),
	description: z.string().default(''),
	date: z.string().optional(),
	updated: z.string().optional(),
	published: z.string().optional(),
	categories: z.array(z.string()).default([blogConfig.defaultCategory]),
	tags: z.array(z.string()).default([]),
	type: z.enum(articleTypes).optional().default(articleTypes[0]),

	image: z.string().optional(),
	recommend: z.number().optional(),
	references: z.array(z.object({
		title: z.string().optional(),
		link: z.string().optional(),
	})).optional(),
	draft: z.boolean().default(false),
	permalink: z.string().optional(),

	readingTime: z.object({
		text: z.string(),
		minutes: z.number(),
		time: z.number(),
		words: z.number(),
	}),
}) satisfies z.ZodType<ArticleSchema>

/** 小说集合：文件夹用英文 slug，标题等展示信息写在 index.md 的 frontmatter。 */
const novelSchema = z.object({
	title: z.string(),
	description: z.string().default(''),
	image: z.string().optional(),
	author: z.string().optional(),
	status: z.enum(['ongoing', 'completed', 'paused']).default('ongoing'),
	tags: z.array(z.string()).default([]),
	/** 同级排序，越小越靠前 */
	order: z.number().default(0),
	date: z.string().optional(),
	updated: z.string().optional(),
	draft: z.boolean().default(false),
	/** Wiki 条目分类：角色进入角色栏，其余进入世界观栏 */
	kind: z.enum(['character', 'worldview']).optional(),
	/** Wiki 卡牌所属世界 / 章节标签 */
	world: z.string().optional(),
	/** Wiki 角色卡外框 */
	frame: z.string().optional(),
})

export const collections = {
	content: defineCollection({
		source: '**',
		type: 'page',
		schema: articleSchema.extend({
			sitemap: defineSitemapSchema({
				name: 'content',
				onUrl: (url, entry) => {
					const lastmod = (entry.updated || entry.published || entry.date) as string | undefined
					if (lastmod)
						url.lastmod = new Date(lastmod).toLocaleDateString('sv')
				},
				z,
			}),
		}),
	}),
	novel: defineCollection({
		source: 'novel/**',
		type: 'page',
		schema: novelSchema,
	}),
}
