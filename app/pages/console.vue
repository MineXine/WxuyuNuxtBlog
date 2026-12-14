<script setup lang="ts">
definePageMeta({
	layout: false,
})

const { openConsole } = useConsole()

onMounted(() => {
	openConsole()
	navigateTo('/', { replace: true })
})
</script>

<template>
<div class="console-entry">
	<span>正在打开控制台…</span>
</div>
</template>

<style scoped>
.console-entry {
	display: grid;
	place-items: center;
	min-height: 100dvh;
	background: #070B14;
	font-family: "Noto Sans SC", "HarmonyOS Sans SC", system-ui, sans-serif;
	font-size: 12px;
	letter-spacing: 0.08em;
	color: rgb(170 188 222 / 70%);
}
</style>
