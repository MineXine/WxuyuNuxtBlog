export function useConsole() {
	const isOpen = useState('console:is-open', () => false)

	function openConsole() {
		isOpen.value = true
	}

	function closeConsole() {
		isOpen.value = false
	}

	function toggleConsole() {
		isOpen.value = !isOpen.value
	}

	return {
		isOpen,
		openConsole,
		closeConsole,
		toggleConsole,
	}
}
