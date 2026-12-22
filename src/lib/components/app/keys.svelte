<script lang="ts">
	import { Kbd } from '$lib/components/ui/kbd';
	import { cn } from '$lib/utils';

	let { text, class: className }: { text: string | undefined; class?: string } = $props();

	const BETWEEN_KEYS = /\s+(?:\+\s+)?/;
	const caps = $derived(text?.split(BETWEEN_KEYS).filter(Boolean) ?? []);
</script>

{#if caps.length}
	<span class={cn('inline-flex shrink-0 items-center gap-0.5', className)}>
		{#each caps as cap, k (k)}
			{#if cap === '/' && caps.length > 1}<span class="px-0.5 opacity-50">/</span>
			{:else if cap === '–'}<span class="px-0.5 opacity-50">–</span>
			{:else}<Kbd>{cap}</Kbd>{/if}
		{/each}
	</span>
{/if}
