<script lang="ts">
	import { splitPath } from '$lib/shared/diff';
	import { cn } from '$lib/utils';
	import Tip from './tip.svelte';

	let {
		path,
		from,
		href,
		class: className
	}: { path: string; from?: string; href?: string; class?: string } = $props();

	const parts = $derived(splitPath(path));
	const moved = $derived(from ? `${from} → ` : '');
</script>

<Tip focusable={false} onlyWhenTruncated text="{moved}{path}">
	{#snippet children(props)}
		<svelte:element
			this={href ? 'a' : 'span'}
			{...props}
			{href}
			class={cn(
				'flex min-w-0 font-mono text-xs',
				href && 'underline-offset-2 hover:underline',
				className
			)}
			><span class="min-w-0 truncate text-muted-foreground">{moved}{parts.directory}</span><span
				class="max-w-full shrink-0 truncate text-foreground">{parts.name}</span
			></svelte:element
		>
	{/snippet}
</Tip>
