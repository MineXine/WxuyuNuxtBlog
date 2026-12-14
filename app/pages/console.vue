<script setup lang="ts">
import type { ConsoleCategory, ConsoleComment, ConsoleTagCount } from '~/types/console'

definePageMeta({
	layout: false,
})

useHead({
	title: '控制台 | MineXine',
	bodyAttrs: { class: 'console-body' },
})

interface StatsResponse {
	total: { posts: number, words: number }
	categories: ConsoleCategory[]
	tags: string[]
	tagCounts?: ConsoleTagCount[]
}

const { data: stats } = await useFetch<StatsResponse>('/api/stats')
const { data: comments, pending: commentsPending } = await useFetch<ConsoleComment[]>('/api/recent-comments', {
	query: { limit: 8 },
	default: () => [],
})

const tags = computed<ConsoleTagCount[]>(() => {
	const counts = stats.value?.tagCounts
	if (counts?.length)
		return counts.slice(0, 24)

	return (stats.value?.tags ?? [])
		.slice(0, 24)
		.map(name => ({ name, count: 0 }))
})

const categories = computed<ConsoleCategory[]>(() => [...(stats.value?.categories ?? [])]
	.filter(category => category.posts > 0)
	.sort((a, b) => b.posts - a.posts || a.name.localeCompare(b.name, 'zh-CN'))
	.slice(0, 4),
)
</script>

<template>
<div class="console-page">
	<div class="console-glow" aria-hidden="true" />
	<h1 class="console-sr-only">
		控制台
	</h1>

	<div class="console-shell">
		<section id="recent-comments" class="console-main" aria-labelledby="recent-comments-title">
			<header class="console-heading">
				<Icon class="console-heading__icon" name="ph:chat-circle-dots-bold" />
				<h2 id="recent-comments-title">
					最近评论
				</h2>
				<span class="console-heading__rule" aria-hidden="true" />
				<span class="console-heading__count">{{ comments?.length ?? 0 }}</span>
			</header>

			<ConsoleRecentComments :comments="comments" :pending="commentsPending" />
		</section>

		<aside class="console-aside">
			<section class="console-panel" aria-labelledby="console-tags-title">
				<header class="console-heading">
					<Icon class="console-heading__icon" name="ph:hash-bold" />
					<h2 id="console-tags-title">
						标签
					</h2>
					<span class="console-heading__rule" aria-hidden="true" />
					<span class="console-heading__count">{{ tags.length }}</span>
				</header>

				<ConsoleTagCloud :tags="tags" />
			</section>

			<section class="console-panel" aria-labelledby="console-categories-title">
				<header class="console-heading">
					<Icon class="console-heading__icon" name="ph:squares-four-bold" />
					<h2 id="console-categories-title">
						分类
					</h2>
					<span class="console-heading__rule" aria-hidden="true" />
					<span class="console-heading__count">{{ stats?.total?.posts ?? 0 }} 篇</span>
				</header>

				<ConsoleCategoryGrid :categories="categories" />
			</section>
		</aside>
	</div>

	<ConsoleDock />
</div>
</template>

<style scoped>
.console-page,
.console-page :global(*) {
	box-sizing: border-box;
}

.console-page {
	--console-text: #DFE8FF;

	position: relative;
	overflow-x: clip;
	width: 100%;
	min-height: 100dvh;
	max-width: 100%;
	background:
		radial-gradient(ellipse 60% 50% at 50% -8%, rgb(63 105 221 / 20%), transparent 68%),
		radial-gradient(ellipse 28% 38% at 96% 18%, rgb(52 137 255 / 6%), transparent 72%),
		#070B14;
	font-family: "Noto Sans SC", "HarmonyOS Sans SC", "PingFang SC", system-ui, sans-serif;
	color: var(--console-text);
}

.console-page::before {
	content: "";
	position: fixed;
	inset: 0;
	background-image:
		linear-gradient(rgb(129 157 255 / 2.8%) 1px, transparent 1px),
		linear-gradient(90deg, rgb(129 157 255 / 2.8%) 1px, transparent 1px);
	background-size: 46px 46px;
	mask-image: radial-gradient(ellipse 75% 65% at 50% 20%, #000 15%, transparent 78%);
	pointer-events: none;
	z-index: 0;
}

.console-page::selection {
	background: #9DB8FF;
	color: #081020;
}

.console-glow {
	position: fixed;
	top: -24%;
	left: 50%;
	width: min(960px, 120vw);
	height: 560px;
	background: radial-gradient(ellipse, rgb(71 119 255 / 12%), transparent 68%);
	transform: translateX(-50%);
	filter: blur(28px);
	pointer-events: none;
	z-index: 0;
}

.console-sr-only {
	position: absolute;
	overflow: hidden;
	width: 1px;
	height: 1px;
	margin: -1px;
	padding: 0;
	border: 0;
	white-space: nowrap;
	clip: rect(0 0 0 0);
}

.console-shell {
	display: grid;
	grid-template-columns: minmax(0, 1.5fr) minmax(300px, 1fr);
	gap: 18px;
	position: relative;
	width: min(1050px, calc(100% - 40px));
	max-width: 100%;
	margin: 0 auto;
	padding: 22px 0 104px;
	z-index: 1;
}

.console-main {
	min-width: 0;
}

.console-aside {
	display: flex;
	flex-direction: column;
	gap: 20px;
	min-width: 0;
}

.console-panel {
	min-width: 0;
}

.console-heading {
	display: flex;
	align-items: center;
	gap: 7px;
	min-height: 20px;
	margin: 0 0 10px;
	color: rgb(203 217 247 / 86%);
}

.console-heading__icon {
	flex: 0 0 auto;
	font-size: 13px;
	color: #82A3FF;
}

.console-heading h2 {
	margin: 0;
	font-size: 11.5px;
	font-weight: 600;
	letter-spacing: 0.06em;
	line-height: 1;
	white-space: nowrap;
}

.console-heading__rule {
	flex: 1;
	height: 1px;
	background: linear-gradient(90deg, rgb(130 160 255 / 16%), transparent);
}

.console-heading__count {
	flex: 0 0 auto;
	font-size: 9px;
	letter-spacing: 0.04em;
	color: rgb(125 145 181 / 72%);
	font-variant-numeric: tabular-nums;
}

@media (max-width: 900px) {
	.console-shell {
		grid-template-columns: minmax(0, 1fr);
		width: min(720px, calc(100% - 32px));
	}

	.console-aside {
		display: grid;
		grid-template-columns: minmax(0, 1.2fr) minmax(230px, 1fr);
		align-items: start;
		gap: 18px;
	}
}

@media (max-width: 640px) {
	.console-shell {
		width: calc(100% - 24px);
		padding-top: 16px;
		padding-bottom: 86px;
	}

	.console-aside {
		grid-template-columns: minmax(0, 1fr);
		gap: 16px;
	}
}

@media (prefers-reduced-motion: reduce) {
	.console-page *,
	.console-page *::before,
	.console-page *::after {
		transition-duration: 0.01ms !important;
		animation-duration: 0.01ms !important;
	}
}

:global(body.console-body) {
	margin: 0;
	background: #070B14;
}
</style>
