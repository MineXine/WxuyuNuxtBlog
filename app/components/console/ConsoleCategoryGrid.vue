<script setup lang="ts">
import type { ConsoleCategory } from '~/types/console'

defineProps<{
	categories: ConsoleCategory[]
}>()
</script>

<template>
<div class="category-grid">
	<div
		v-for="category in categories"
		:key="category.name"
		class="category-card"
	>
		<span class="category-name">{{ category.name }}</span>
		<strong class="category-count">{{ category.posts }}</strong>
	</div>
</div>
</template>

<style scoped>
.category-grid {
	display: grid;
	grid-template-columns: repeat(2, minmax(0, 1fr));
	gap: 8px;
}

.category-card {
	display: flex;
	align-items: center;
	justify-content: space-between;
	gap: 8px;
	min-height: 38px;
	padding: 0 12px;
	border: 1px solid rgb(136 164 255 / 9%);
	border-radius: 6px;
	background: rgb(18 28 49 / 56%);
	font-size: 10.5px;
	color: rgb(174 188 214 / 78%);
	transition:
		background 0.2s,
		border-color 0.2s;
}

.category-card:hover {
	border-color: rgb(136 164 255 / 22%);
	background: rgb(28 44 76 / 70%);
}

.category-name {
	overflow: hidden;
	white-space: nowrap;
	text-overflow: ellipsis;
}

.category-count {
	font-size: 12px;
	color: rgb(215 226 250 / 88%);
	font-variant-numeric: tabular-nums;
}

@media (max-width: 380px) {
	.category-grid {
		grid-template-columns: minmax(0, 1fr);
	}
}
</style>
