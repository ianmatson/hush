<script lang="ts">
	import type { Component, Snippet } from 'svelte';
	import { TONE_TEXT, type Tone } from '$lib/tones';
	import { cn } from '$lib/utils';
	import Disclosure from './disclosure.svelte';

	let {
		icon: Icon,
		tone,
		title,
		detail,
		label = detail ? `${title}: ${detail}` : title,
		open = $bindable(false),
		extra,
		controls,
		children
	}: {
		icon: Component;
		tone: Tone;
		title: string;
		detail?: string;
		label?: string;
		open?: boolean;
		extra?: Snippet;
		controls?: Snippet;
		children?: Snippet;
	} = $props();
</script>

<Disclosure bind:open {label} {controls} {children}>
	{#snippet header()}
		<Icon class={cn('size-4 shrink-0', TONE_TEXT[tone])} />
		<span class="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-2">
			<span class="font-medium">{title}</span>
			{#if detail}
				<span class="max-w-full min-w-0 truncate text-xs text-muted-foreground">{detail}</span>
			{/if}
		</span>
		{@render extra?.()}
	{/snippet}
</Disclosure>
