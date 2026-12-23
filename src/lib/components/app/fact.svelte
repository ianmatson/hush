<script lang="ts">
	import type { FactContent } from '$lib/item-facts';
	import { TONE_FILL, TONE_TEXT } from '$lib/tones';
	import { cn } from '$lib/utils';
	import Tip from './tip.svelte';

	let {
		label,
		tone,
		icon: Icon,
		tip,
		isNew = false,
		filled = isNew,
		class: className
	}: FactContent & { filled?: boolean; class?: string } = $props();
</script>

<Tip focusable={false} text={tip}>
	{#snippet children(props)}
		<span
			{...props}
			class={cn(
				'inline-flex h-5 max-w-full min-w-0 items-center gap-1 text-xs whitespace-nowrap',
				filled ? ['rounded-md px-1.5 font-medium', TONE_FILL[tone]] : TONE_TEXT[tone],
				className
			)}
		>
			{#if Icon}<Icon class="size-3 shrink-0" />{/if}<span class="truncate">{label}</span>
		</span>
	{/snippet}
</Tip>
