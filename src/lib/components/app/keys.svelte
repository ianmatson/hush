<script lang="ts">
	import { Kbd } from '$lib/components/ui/kbd';
	import { keysOf } from '$lib/keys.svelte';
	import { cn } from '$lib/utils';

	let {
		command,
		text,
		class: className
	}: { command?: string; text?: string; class?: string } = $props();

	const BETWEEN_KEYS = /\s+(?:\+\s+)?/;
	const shown = $derived(text ?? (command ? keysOf(command)[0] : undefined));
	const caps = $derived(shown?.split(BETWEEN_KEYS).filter(Boolean) ?? []);
</script>

{#if caps.length}
	<span class={cn('inline-flex shrink-0 items-center gap-0.5', className)}>
		{#each caps as cap, k (k)}
			{#if cap === '–'}<span class="px-0.5 opacity-50">–</span>
			{:else}<Kbd>{cap}</Kbd>{/if}
		{/each}
	</span>
{/if}
