<script lang="ts">
	import { cn } from '$lib/utils';

	let { share, class: className }: { share: number; class?: string } = $props();

	const done = $derived(share >= 1);
</script>

<svg
	viewBox="0 0 16 16"
	fill="none"
	stroke-width="1.75"
	stroke-linecap="round"
	stroke-linejoin="round"
	class={cn('size-4 shrink-0', className)}
	aria-hidden="true"
>
	<circle cx="8" cy="8" r="6.5" class="stroke-foreground/12" />
	<circle
		cx="8"
		cy="8"
		r="6.5"
		pathLength="1"
		stroke-dasharray="1"
		stroke-dashoffset={1 - share}
		class={cn(
			'origin-center -rotate-90 transition-[stroke-dashoffset,stroke,opacity] duration-300 ease-out',
			done ? 'stroke-signal-merge' : 'stroke-signal-review',
			share === 0 && 'opacity-0'
		)}
	/>
	{#if done}
		<g class="draw-check stroke-signal-merge"><path d="m5.4 8.2 1.8 1.8 3.4-3.8" /></g>
	{/if}
</svg>
