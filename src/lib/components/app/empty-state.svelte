<script lang="ts">
	import type { Component, Snippet } from 'svelte';
	import { rise } from '$lib/motion';
	import { cn } from '$lib/utils';

	let {
		icon: Icon,
		title,
		drawn = false,
		class: className,
		children,
		action
	}: {
		icon: Component;
		title: string;
		drawn?: boolean;
		class?: string;
		children?: Snippet;
		action?: Snippet;
	} = $props();
</script>

<div
	class={cn('flex flex-col items-center px-6 py-24 text-center', className)}
	in:rise={{ y: 6 }}
	data-empty-state
>
	<span
		class="mb-4 flex size-12 items-center justify-center rounded-2xl bg-panel text-muted-foreground shadow-raised"
	>
		<Icon class={cn('size-5', drawn && 'draw-check text-signal-merge')} />
	</span>
	<p class="font-medium">{title}</p>
	{#if children}
		<div class="mt-1 max-w-sm text-sm text-pretty text-muted-foreground">
			{@render children()}
		</div>
	{/if}
	{#if action}<div class="mt-4">{@render action()}</div>{/if}
</div>
