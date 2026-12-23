<script lang="ts">
	import { ui } from '$lib/ui.svelte';
	import { Toaster } from '$lib/components/ui/sonner';

	const LONG_ENOUGH_TO_UNDO_MS = 8000;
	const GAP = 24;
	const PHONE_GAP = 16;
	const ABOVE_DOCK = 76;

	const above = (gap: number) => (ui.docksOpen ? ABOVE_DOCK : gap);
</script>

<Toaster
	position="bottom-center"
	swipeDirections={['left', 'right', 'bottom']}
	duration={LONG_ENOUGH_TO_UNDO_MS}
	offset={{ bottom: above(GAP) }}
	mobileOffset={{ bottom: `calc(${above(PHONE_GAP)}px + env(safe-area-inset-bottom, 0px))` }}
/>
