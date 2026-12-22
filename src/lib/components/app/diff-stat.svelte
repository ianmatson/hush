<script lang="ts">
	import { cn } from '$lib/utils';

	let {
		additions,
		deletions,
		quiet = false,
		class: className
	}: { additions: number; deletions: number; quiet?: boolean; class?: string } = $props();
</script>

<span class={cn('shrink-0 whitespace-nowrap tabular-nums', className)}
	>{#if additions || !deletions}<span class={cn(!quiet && 'text-signal-merge')}>+{additions}</span
		>{/if}
	{#if deletions}<span class={cn(!quiet && 'text-signal-fail')}>−{deletions}</span>{/if}</span
>
