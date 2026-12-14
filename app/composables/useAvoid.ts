export type AvoidTarget = Ref<HTMLElement | null | undefined>

interface AvoidBounds {
	top: number
	bottom: number
	left: number
	right: number
}

function readBounds(element: HTMLElement): AvoidBounds {
	const { top, bottom, left, right } = element.getBoundingClientRect()
	return { top, bottom, left, right }
}

export function useAvoidTransform(
	originRef: AvoidTarget,
	targets: Ref<AvoidTarget[]>,
) {
	const originBounds = shallowRef<AvoidBounds>()
	const targetBounds = shallowRef<AvoidBounds[]>([])
	let frame = 0

	// 所有布局读取集中到下一帧，避免水合/目标变更后同步触发布局计算。
	function measure() {
		frame = 0
		const origin = originRef.value
		originBounds.value = origin ? readBounds(origin) : undefined
		targetBounds.value = targets.value
			.map(target => target.value)
			.filter((element): element is HTMLElement => Boolean(element))
			.map(readBounds)
	}

	function scheduleMeasure() {
		if (!import.meta.client || frame)
			return
		frame = window.requestAnimationFrame(measure)
	}

	useEventListener('resize', scheduleMeasure)
	useEventListener('scroll', scheduleMeasure, { capture: true, passive: true })
	if (import.meta.client)
		useEventListener(window.visualViewport, ['resize', 'scroll'], scheduleMeasure, { passive: true })

	watch(() => targets.value.map(target => target.value), scheduleMeasure, { immediate: true, flush: 'post' })

	onMounted(scheduleMeasure)
	onBeforeUnmount(() => {
		if (frame)
			window.cancelAnimationFrame(frame)
	})

	const transform = computed(() => {
		const origin = originBounds.value
		if (!originRef.value || !origin)
			return ''

		const shifts = targetBounds.value
			.filter((target) => {
				const hasHOverlap = origin.left < target.right && origin.right > target.left
				const hasVOverlap = target.top < origin.bottom && target.bottom > origin.top
				return hasHOverlap && hasVOverlap
			})
			.map(target => origin.bottom - target.top)

		const maxShift = Math.max(...shifts)
		return maxShift > 0 ? `translateY(-${maxShift + 16}px)` : ''
	})

	return {
		transform,
	}
}

export function useAvoidTarget(
	targetRef: AvoidTarget,
	active?: MaybeRefOrGetter<boolean>,
) {
	const layoutStore = useLayoutStore()

	function add() {
		if (!layoutStore.avoidTargets.includes(targetRef))
			layoutStore.avoidTargets.push(targetRef)
	}

	function remove() {
		const idx = layoutStore.avoidTargets.indexOf(targetRef)
		if (idx > -1)
			layoutStore.avoidTargets.splice(idx, 1)
	}

	watchImmediate([toRef(active), targetRef], ([isActive]) => {
		if (isActive ?? true)
			add()
		else
			remove()
	})

	onUnmounted(remove)
}
