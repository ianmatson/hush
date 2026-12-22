<script lang="ts">
	import type { Snippet } from 'svelte';
	import { fold } from '$lib/motion';
	import { cn } from '$lib/utils';
	import ChevronRight from '@lucide/svelte/icons/chevron-right';

	let {
		open = $bindable(false),
		label,
		class: className,
		header,
		controls,
		children
	}: {
		open?: boolean;
		label: string;
		class?: string;
		header: Snippet;
		controls?: Snippet;
		children?: Snippet;
	} = $props();
</script>

<div class={cn('relative flex min-h-10 min-w-0 items-center gap-2.5 px-3 py-1.5', className)}>
	{#if children}
		<button
			type="button"
			class="absolute inset-0 rounded-[inherit] outline-none focus-visible:ring-3 focus-visible:ring-ring/50 pointer-fine:hover:bg-foreground/3"
			aria-expanded={open}
			aria-label={label}
			onclick={() => (open = !open)}
		></button>
	{/if}
	<div
		class="pointer-events-none relative flex min-w-0 flex-1 items-center gap-2.5 [&_a]:pointer-events-auto [&_button]:pointer-events-auto"
	>
		{@render header()}
	</div>
	{#if controls}
		<div class={cn('relative flex shrink-0 items-center gap-1', !children && '-mr-1')}>
			{@render controls()}
		</div>
	{/if}
	{#if children}
		<ChevronRight
			class={cn(
				'pointer-events-none relative size-3.5 shrink-0 text-muted-foreground transition-[rotate] duration-200 ease-out',
				open && 'rotate-90'
			)}
		/>
	{/if}
</div>
{#if children && open}
	<div class="min-w-0" transition:fold>{@render children()}</div>
{/if}
