<script lang="ts">
	import { onMount, type Snippet } from 'svelte';
	import { BASE_MS, rise } from '$lib/motion';
	import { ui } from '$lib/ui.svelte';

	let {
		label,
		transient = false,
		children
	}: { label: string; transient?: boolean; children: Snippet } = $props();

	onMount(() => {
		ui.docksOpen += 1;
		return () => (ui.docksOpen -= 1);
	});
</script>

<div
	data-dock
	class="pointer-events-none fixed inset-x-0 bottom-[max(1rem,env(safe-area-inset-bottom))] z-20 flex justify-center px-2 sm:px-4"
	transition:rise={{ y: 16, duration: transient ? BASE_MS : 0 }}
>
	<div
		role="toolbar"
		aria-label={label}
		class="pointer-events-auto flex max-w-full items-center gap-1 overflow-x-auto rounded-2xl bg-popover/92 p-1.5 shadow-float backdrop-blur-xl pointer-coarse:gap-2 [&>hr]:mx-1 [&>hr]:h-5 [&>hr]:w-px [&>hr]:shrink-0 [&>hr]:border-0 [&>hr]:bg-hairline"
	>
		{@render children()}
	</div>
</div>
