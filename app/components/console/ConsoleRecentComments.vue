<script setup lang="ts">
import type { ConsoleComment } from '~/types/console'

withDefaults(defineProps<{
	comments?: ConsoleComment[]
	pending?: boolean
}>(), {
	comments: () => [],
})

function isoDate(timestamp: number) {
	return timestamp ? new Date(timestamp).toISOString() : ''
}

function removeBrokenAvatar(event: Event) {
	if (event.target instanceof HTMLImageElement)
		event.target.remove()
}
</script>

<template>
<div class="console-comments">
	<div v-if="pending && !comments.length" class="comments-grid" aria-hidden="true">
		<div v-for="index in 8" :key="index" class="comment-card comment-card--skeleton">
			<span class="comment-avatar skeleton-avatar" />
			<div class="comment-skeleton">
				<span class="skeleton-line skeleton-name" />
				<span class="skeleton-line" />
				<span class="skeleton-line skeleton-short" />
			</div>
		</div>
	</div>

	<div v-else-if="comments.length" class="comments-grid">
		<a
			v-for="comment in comments"
			:key="comment.id"
			class="comment-card"
			:href="comment.url"
			target="_blank"
			rel="noopener noreferrer"
		>
			<span class="comment-avatar">
				<span class="avatar-fallback">{{ comment.nick.slice(0, 1) }}</span>
				<img
					v-if="comment.avatar"
					:src="comment.avatar"
					:alt="`${comment.nick} 的头像`"
					loading="lazy"
					referrerpolicy="no-referrer"
					@error="removeBrokenAvatar"
				>
			</span>

			<span class="comment-body">
				<span class="comment-name">{{ comment.nick }}</span>
				<span class="comment-text">{{ comment.text }}</span>
				<span v-if="comment.created" class="comment-meta">
					<UtilDate :date="isoDate(comment.created)" relative />
					<span aria-hidden="true">·</span>
					<span>查看讨论</span>
				</span>
			</span>
		</a>
	</div>

	<div v-else class="comments-empty">
		<Icon name="ph:chat-circle-dots-light" />
		<span>暂时没有可以展示的评论</span>
	</div>
</div>
</template>

<style scoped>
.comments-grid {
	display: grid;
	grid-template-columns: repeat(2, minmax(0, 1fr));
	gap: 10px;
	width: 100%;
	min-width: 0;
}

.comment-card {
	display: grid;
	grid-template-columns: 30px minmax(0, 1fr);
	gap: 10px;
	position: relative;
	overflow: hidden;
	width: 100%;
	min-width: 0;
	min-height: 82px;
	max-width: 100%;
	padding: 11px 12px;
	border: 1px solid rgb(136 164 255 / 10%);
	border-radius: 10px;
	box-shadow:
		inset 0 1px rgb(255 255 255 / 3%),
		0 12px 30px rgb(0 0 0 / 14%);
	background: linear-gradient(145deg, rgb(23 35 61 / 68%), rgb(10 17 31 / 82%));
	text-decoration: none;
	color: inherit;
	transition:
		border-color 0.2s,
		background 0.2s,
		transform 0.2s;
}

.comment-card:hover {
	border-color: rgb(122 154 255 / 28%);
	background: linear-gradient(145deg, rgb(30 46 79 / 78%), rgb(11 19 35 / 90%));
	transform: translateY(-1px);
}

.comment-avatar {
	display: grid;
	place-items: center;
	position: relative;
	overflow: hidden;
	width: 30px;
	height: 30px;
	border: 1px solid rgb(152 178 255 / 18%);
	border-radius: 50%;
	background: linear-gradient(135deg, #28406D, #16223C);
	font-size: 11px;
	font-weight: 600;
	color: rgb(208 220 255 / 80%);
}

.comment-avatar img {
	position: absolute;
	inset: 0;
	width: 100%;
	height: 100%;
	object-fit: cover;
}

.avatar-fallback {
	user-select: none;
}

.comment-body {
	display: flex;
	flex-direction: column;
	overflow: hidden;
	min-width: 0;
}

.comment-name {
	overflow: hidden;
	font-size: 11.5px;
	font-weight: 600;
	line-height: 1.4;
	white-space: nowrap;
	text-overflow: ellipsis;
	color: #9FBCFF;
}

.comment-text {
	display: -webkit-box;
	overflow: hidden;
	overflow-wrap: anywhere;
	margin-top: 2px;
	font-size: 11.5px;
	-webkit-line-clamp: 3;
	line-height: 1.55;
	word-break: break-word;
	color: rgb(178 190 213 / 78%);
	-webkit-box-orient: vertical;
}

.comment-meta {
	display: flex;
	align-items: center;
	gap: 4px;
	margin-top: auto;
	padding-top: 5px;
	font-size: 9.5px;
	color: rgb(120 136 165 / 72%);
}

.comment-card--skeleton {
	pointer-events: none;
}

.skeleton-avatar,
.skeleton-line {
	background: linear-gradient(90deg, rgb(41 55 83 / 55%), rgb(58 77 114 / 55%), rgb(41 55 83 / 55%));
	background-size: 200% 100%;
	animation: console-shimmer 1.8s infinite linear;
}

.skeleton-line {
	display: block;
	height: 7px;
	margin-top: 6px;
	border-radius: 99px;
}

.skeleton-name {
	width: 38%;
	height: 6px;
	margin-top: 2px;
}

.skeleton-short {
	width: 64%;
}

.comment-skeleton {
	display: flex;
	flex-direction: column;
}

.comments-empty {
	display: flex;
	flex-direction: column;
	align-items: center;
	justify-content: center;
	gap: 8px;
	min-height: 180px;
	border: 1px dashed rgb(136 164 255 / 12%);
	border-radius: 10px;
	font-size: 12px;
	color: rgb(133 148 179 / 65%);
}

.comments-empty svg {
	font-size: 26px;
}

@keyframes console-shimmer {
	to {
		background-position: -200% 0;
	}
}

@media (max-width: 640px) {
	.comments-grid {
		grid-template-columns: minmax(0, 1fr);
	}
}
</style>
