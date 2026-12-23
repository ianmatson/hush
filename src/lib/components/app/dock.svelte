<script lang="ts">
	import type { Snippet } from 'svelte';
	import { BASE_MS, rise } from '$lib/motion';
	import { raiseToasts } from '$lib/ui.svelte';

	let {
		label,
		transient = false,
		children
	}: { label: string; transient?: boolean; children: Snippet } = $props();
</script>

<div
	data-dock
	{@attach raiseToasts}
	class="pointer-events-none fixed inset-x-0 bottom-[max(1rem,env(safe-area-inset-bottom))] z-20 flex justify-center px-2 sm:px-4"
	transition:rise={{ y: 16, duration: transient ? BASE_MS : 0 }}
>
	<div
		role="toolbar"
		aria-label={label}
		class="pointer-events-auto flex max-w-full items-center gap-controls overflow-x-auto rounded-2xl bg-popover/92 p-1.5 shadow-float backdrop-blur-xl [&>hr]:h-5 [&>hr]:w-px [&>hr]:shrink-0 [&>hr]:border-0 [&>hr]:bg-hairline pointer-fine:[&>hr]:mx-1"
	>
		{@render children()}
	</div>
</div>
