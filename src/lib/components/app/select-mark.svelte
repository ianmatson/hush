<script lang="ts">
	import type { Snippet } from 'svelte';
	import { cn } from '$lib/utils';
	import Check from '@lucide/svelte/icons/check';

	/**
	 * The row's icon or avatar. It turns into a checkbox on hover, and it stays one while
	 * any row is selected (like Gmail).
	 */
	let {
		checked,
		selecting,
		label,
		class: className,
		ontoggle,
		children
	}: {
		checked: boolean;
		selecting: boolean;
		label: string;
		class?: string;
		ontoggle?: (e: MouseEvent) => void;
		children: Snippet;
	} = $props();

	const SWAP = 'transition-[opacity,scale] duration-150 motion-reduce:transition-opacity';
</script>

<button
	type="button"
	role="checkbox"
	aria-checked={checked}
	aria-label={label}
	class={cn(
		'group/mark touch-target relative shrink-0 rounded-full outline-none focus-visible:ring-3 focus-visible:ring-ring/50',
		className
	)}
	onclick={(e) => {
		e.stopPropagation();
		ontoggle?.(e);
	}}
>
	<span
		class={cn(
			'block',
			SWAP,
			checked || selecting
				? 'scale-90 opacity-0'
				: 'group-hover/mark:scale-90 group-hover/mark:opacity-0'
		)}
	>
		{@render children()}
	</span>
	<span
		class={cn(
			'absolute inset-0 flex items-center justify-center rounded-full',
			SWAP,
			checked
				? 'bg-primary text-primary-foreground'
				: 'bg-(--row-bg) inset-ring-[1.5px] inset-ring-muted-foreground/45',
			!checked &&
				!selecting &&
				'scale-90 opacity-0 group-hover/mark:scale-100 group-hover/mark:opacity-100'
		)}
	>
		{#if checked}<Check class="size-1/2 draw-check" strokeWidth={2.5} />{/if}
	</span>
</button>
