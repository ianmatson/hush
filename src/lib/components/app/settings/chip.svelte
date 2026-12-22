<script lang="ts">
	import type { Snippet } from 'svelte';
	import Check from '@lucide/svelte/icons/check';
	import Plus from '@lucide/svelte/icons/plus';

	let {
		on,
		hint,
		detail,
		children,
		onclick
	}: {
		on: boolean;
		hint?: string;
		detail?: string | number;
		children: Snippet;
		onclick: () => void;
	} = $props();

	const Icon = $derived(on ? Check : Plus);
</script>

<button
	type="button"
	aria-pressed={on}
	title={hint}
	class={[
		'inline-flex h-7 max-w-full pressable items-center gap-1.5 rounded-full pr-3 pl-2 text-ui outline-none focus-visible:ring-3 focus-visible:ring-ring/50 pointer-coarse:h-9',
		on
			? 'bg-foreground/8 hover:bg-foreground/12'
			: 'text-muted-foreground inset-ring inset-ring-hairline hover:text-foreground hover:inset-ring-foreground/25'
	]}
	{onclick}
>
	<Icon class="size-3.5 shrink-0 opacity-70" />
	<span class="truncate">{@render children()}</span>
	{#if detail !== undefined}
		<span class="text-xs text-muted-foreground tabular-nums">{detail}</span>
	{/if}
</button>
