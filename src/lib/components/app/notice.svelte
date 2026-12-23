<script lang="ts" module>
	import type { Component } from 'svelte';
	import CircleAlert from '@lucide/svelte/icons/circle-alert';
	import Info from '@lucide/svelte/icons/info';
	import TriangleAlert from '@lucide/svelte/icons/triangle-alert';
	import type { Tone } from '$lib/tones';

	export type NoticeTone = Extract<Tone, 'muted' | 'warn' | 'bad'>;

	const ICON: Record<NoticeTone, Component> = {
		muted: Info,
		warn: TriangleAlert,
		bad: CircleAlert
	};
</script>

<script lang="ts">
	import type { Snippet } from 'svelte';
	import { TONE_TEXT } from '$lib/tones';
	import { cn } from '$lib/utils';
	import X from '@lucide/svelte/icons/x';
	import IconButton from './icon-button.svelte';

	let {
		tone = 'muted',
		title,
		children,
		actions,
		onclose,
		class: className
	}: {
		tone?: NoticeTone;
		title?: string;
		children?: Snippet;
		actions?: Snippet;
		onclose?: () => void;
		class?: string;
	} = $props();

	const Icon = $derived(ICON[tone]);
</script>

<div
	role={tone === 'bad' ? 'alert' : 'status'}
	class={cn(
		'flex items-start gap-2.5 rounded-xl bg-panel px-3 py-2.5 text-ui shadow-raised',
		className
	)}
>
	<Icon class={cn('mt-0.5 size-4 shrink-0', TONE_TEXT[tone])} />
	<div class="grid min-w-0 flex-1 grid-cols-1 gap-0.5 wrap-anywhere">
		{#if title}<p class="font-medium">{title}</p>{/if}
		{#if children}
			<div class="text-pretty text-muted-foreground">{@render children()}</div>
		{/if}
		{#if actions}
			<div class="mt-1.5 flex flex-wrap items-center gap-1.5">{@render actions()}</div>
		{/if}
	</div>
	{#if onclose}
		<IconButton icon={X} label="Close" size="icon-xs" class="-mr-1" onclick={onclose} />
	{/if}
</div>
