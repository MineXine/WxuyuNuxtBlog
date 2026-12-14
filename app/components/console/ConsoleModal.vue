<script setup lang="ts">
const { isOpen, closeConsole } = useConsole()

watch(isOpen, (open) => {
	if (!import.meta.client)
		return
	document.body.style.overflow = open ? 'hidden' : ''
}, { immediate: true })

onBeforeUnmount(() => {
	if (import.meta.client)
		document.body.style.overflow = ''
})

if (import.meta.client) {
	useEventListener(document, 'keydown', (event) => {
		if (event.key === 'Escape' && isOpen.value)
			closeConsole()
	})
}
</script>

<template>
<ClientOnly>
	<Teleport to="body">
		<Transition name="console-modal">
			<div
				v-if="isOpen"
				class="console-modal"
				role="dialog"
				aria-modal="true"
				aria-label="控制台"
			>
				<div class="console-modal__backdrop" @click="closeConsole" />
				<div class="console-modal__panel">
					<ConsoleDashboard @close="closeConsole" />
				</div>
			</div>
		</Transition>
	</Teleport>
</ClientOnly>
</template>

<style scoped>
.console-modal {
	display: grid;
	place-items: center;
	position: fixed;
	inset: 0;
	padding: 12px;
	z-index: calc(var(--z-index-popover, 100) + 10);
}

.console-modal__backdrop {
	position: absolute;
	inset: 0;
	background: rgb(2 6 14 / 74%);
	backdrop-filter: blur(7px);
}

.console-modal__panel {
	position: relative;
	overflow-y: auto;
	width: min(1120px, 100%);
	height: min(760px, calc(100dvh - 24px));
	border: 1px solid rgb(136 164 255 / 14%);
	border-radius: 14px;
	box-shadow:
		0 30px 90px rgb(0 0 0 / 55%),
		0 0 0 1px rgb(255 255 255 / 3%) inset;
	background: #070B14;
	overscroll-behavior: contain;
	scrollbar-width: thin;
	z-index: 1;
}

.console-modal-enter-active,
.console-modal-leave-active {
	transition: opacity 0.2s ease;
}

.console-modal-enter-active .console-modal__panel,
.console-modal-leave-active .console-modal__panel {
	transition:
		transform 0.24s cubic-bezier(0.22, 1, 0.36, 1),
		opacity 0.2s ease;
}

.console-modal-enter-from,
.console-modal-leave-to {
	opacity: 0;
}

.console-modal-enter-from .console-modal__panel,
.console-modal-leave-to .console-modal__panel {
	opacity: 0;
	transform: translateY(12px) scale(0.985);
}

@media (max-width: 640px) {
	.console-modal {
		padding: 0;
	}

	.console-modal__panel {
		width: 100%;
		height: 100dvh;
		border: 0;
		border-radius: 0;
	}
}
</style>
