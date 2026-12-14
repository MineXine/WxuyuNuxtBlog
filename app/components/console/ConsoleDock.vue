<script setup lang="ts">
const emit = defineEmits<{
	close: []
}>()

const isFullscreen = ref(false)

function syncFullscreen() {
	isFullscreen.value = Boolean(document.fullscreenElement)
}

async function toggleFullscreen() {
	try {
		if (document.fullscreenElement)
			await document.exitFullscreen()
		else
			await document.documentElement.requestFullscreen()
	}
	catch {
		// 浏览器可能禁止全屏，不影响控制台其他操作
	}
}

function scrollToComments() {
	document.getElementById('recent-comments')?.scrollIntoView({
		behavior: 'smooth',
		block: 'start',
	})
}

onMounted(syncFullscreen)
if (import.meta.client)
	useEventListener(document, 'fullscreenchange', syncFullscreen)
</script>

<template>
<nav class="console-dock" aria-label="控制台快捷操作">
	<NuxtLink to="/" class="dock-button" title="返回博客首页" aria-label="返回博客首页" @click="emit('close')">
		<Icon name="ph:house-bold" />
	</NuxtLink>

	<button type="button" class="dock-button" title="定位到最近评论" aria-label="定位到最近评论" @click="scrollToComments">
		<Icon name="ph:chat-circle-dots-bold" />
	</button>

	<NuxtLink to="/link" class="dock-button" title="友链与站点信息" aria-label="友链与站点信息" @click="emit('close')">
		<Icon name="ph:info-bold" />
	</NuxtLink>

	<button
		type="button"
		class="dock-button"
		:class="{ 'is-active': isFullscreen }"
		:title="isFullscreen ? '退出全屏' : '进入全屏'"
		:aria-label="isFullscreen ? '退出全屏' : '进入全屏'"
		@click="toggleFullscreen"
	>
		<Icon :name="isFullscreen ? 'ph:arrows-in-simple-bold' : 'ph:arrows-out-simple-bold'" />
	</button>

	<NuxtLink to="/archive" class="dock-button" title="文章归档" aria-label="文章归档" @click="emit('close')">
		<Icon name="ph:squares-four-bold" />
	</NuxtLink>

	<button type="button" class="dock-button dock-button--quiet" title="退出控制台" aria-label="退出控制台" @click="emit('close')">
		<Icon name="ph:power-bold" />
	</button>
</nav>
</template>

<style scoped>
.console-dock {
	display: flex;
	gap: 9px;
	position: fixed;
	bottom: 22px;
	left: 50%;
	padding: 7px 9px;
	border: 1px solid rgb(131 160 255 / 12%);
	border-radius: 999px;
	box-shadow:
		0 18px 45px rgb(0 0 0 / 35%),
		inset 0 1px rgb(255 255 255 / 4%);
	background: rgb(7 12 23 / 62%);
	backdrop-filter: blur(20px) saturate(130%);
	transform: translateX(-50%);
	z-index: 5;
}

.dock-button {
	display: grid;
	place-items: center;
	width: 36px;
	height: 36px;
	padding: 0;
	border: 1px solid rgb(134 160 255 / 10%);
	border-radius: 50%;
	background: rgb(22 33 57 / 74%);
	color: rgb(157 174 206 / 82%);
	transition:
		color 0.2s,
		background 0.2s,
		border-color 0.2s,
		transform 0.2s,
		box-shadow 0.2s;
	cursor: pointer;
}

.dock-button:hover,
.dock-button:focus-visible {
	border-color: rgb(138 166 255 / 32%);
	box-shadow: 0 6px 20px rgb(56 95 194 / 22%);
	background: rgb(37 53 88 / 82%);
	color: #E2EBFF;
	transform: translateY(-2px);
}

.dock-button:focus-visible {
	outline: 2px solid rgb(126 159 255 / 55%);
	outline-offset: 2px;
}

.dock-button.is-active {
	border-color: rgb(141 169 255 / 42%);
	background: rgb(56 83 146 / 65%);
	color: #DCE8FF;
}

.dock-button--quiet {
	color: rgb(147 159 183 / 62%);
}

.dock-button svg {
	font-size: 15px;
}

@media (max-width: 640px) {
	.console-dock {
		gap: 6px;
		bottom: 12px;
		padding: 6px 7px;
	}

	.dock-button {
		width: 34px;
		height: 34px;
	}
}
</style>
