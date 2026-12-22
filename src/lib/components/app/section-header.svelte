<script lang="ts">
	import { MARK_DOT } from '$lib/marks';
	import type { MarkColor } from '$lib/shared/types';
	import { cn } from '$lib/utils';
	import ChevronDown from '@lucide/svelte/icons/chevron-down';

	let {
		label,
		count,
		dot,
		closed = false,
		ontoggle,
		class: className
	}: {
		label: string;
		count?: number;
		dot?: MarkColor;
		closed?: boolean;
		ontoggle?: () => void;
		class?: string;
	} = $props();

	const STICKY =
		'sticky top-(--header-h) z-10 flex h-9 w-full items-center gap-2 bg-linear-to-b from-(--surface,var(--background)) from-70% to-transparent px-3 text-left text-ui';
</script>

{#snippet title()}
	{#if dot}<span class={cn('size-2 shrink-0 rounded-full', MARK_DOT[dot])}></span>{/if}
	<h2 class="truncate font-semibold">{label}</h2>
	{#if count !== undefined}
		<span class="text-xs text-muted-foreground tabular-nums">{count}</span>
	{/if}
{/snippet}

{#if ontoggle}
	<button
		type="button"
		class={cn(
			STICKY,
			'group/section outline-none focus-visible:[&_h2]:underline focus-visible:[&_h2]:underline-offset-4',
			className
		)}
		aria-expanded={!closed}
		onclick={ontoggle}
	>
		{@render title()}
		<ChevronDown
			class={cn(
				'-ml-1 size-3.5 text-muted-foreground opacity-60 transition-[rotate,opacity] duration-200 ease-out group-hover/section:opacity-100',
				closed && '-rotate-90 opacity-100'
			)}
		/>
	</button>
{:else}
	<div class={cn(STICKY, className)}>{@render title()}</div>
{/if}
