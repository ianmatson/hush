<script lang="ts">
	import type { Component } from 'svelte';
	import { toggleSnooze, type ItemActions } from '$lib/item-toggles';
	import { ASK_LABEL } from '$lib/shared/dashboard';
	import type { DashItem } from '$lib/shared/types';
	import { inYourViews } from '$lib/shared/view-projection';
	import { cn } from '$lib/utils';
	import { Button } from '$lib/components/ui/button';
	import AlarmClock from '@lucide/svelte/icons/alarm-clock';
	import AlarmClockOff from '@lucide/svelte/icons/alarm-clock-off';
	import ArrowUpRight from '@lucide/svelte/icons/arrow-up-right';
	import Bell from '@lucide/svelte/icons/bell';
	import BellOff from '@lucide/svelte/icons/bell-off';
	import Link from '@lucide/svelte/icons/link';
	import Tip from './tip.svelte';

	let {
		item: i,
		size = 'sm',
		actions,
		onopen
	}: {
		item: DashItem;
		size?: 'xs' | 'sm';
		actions: ItemActions;
		onopen?: (i: DashItem, url: string) => unknown;
	} = $props();

	const insteadOfOpening = (act: () => unknown) => (e: MouseEvent) => {
		e.stopPropagation();
		act();
	};
</script>

{#snippet action(label: string, command: string, Icon: Component, act: () => unknown)}
	<Tip text={label} {command}>
		{#snippet children(props)}
			<Button
				{...props}
				variant="ghost"
				size={size === 'xs' ? 'icon-xs' : 'icon-sm'}
				aria-label={label}
				class="hover:bg-foreground/8"
				onclick={insteadOfOpening(act)}><Icon /></Button
			>
		{/snippet}
	</Tip>
{/snippet}

<div
	class={cn(
		'pointer-events-none absolute inset-y-px right-px flex items-center gap-0.5 rounded-r-[inherit] bg-[linear-gradient(to_right,transparent,var(--row-bg)_2rem)] pr-2 pl-10 opacity-0 group-hover:pointer-events-auto group-hover:opacity-100 focus-within:pointer-events-auto focus-within:opacity-100',
		size === 'sm' && 'sm:pr-3'
	)}
>
	{#if inYourViews(i)}
		{@render action(
			i.dismissed ? 'Wake up' : 'Snooze until new activity',
			'dash.snooze',
			i.dismissed ? AlarmClockOff : AlarmClock,
			() => toggleSnooze([i], actions)
		)}
		{@render action(i.muted ? 'Unmute' : 'Mute', 'dash.mute', i.muted ? Bell : BellOff, () =>
			actions.toggleMute([i.id])
		)}
	{/if}
	{@render action('Copy link', 'list.copy', Link, () => actions.copyLinks([i.id]))}
	{#if onopen}
		<Tip text="{ASK_LABEL[i.ask]} on GitHub" command="list.open">
			{#snippet children(props)}
				<Button
					{...props}
					variant={i.turn === 'you' ? 'default' : 'outline'}
					size="sm"
					class="ml-1.5 max-sm:hidden"
					onclick={insteadOfOpening(() => onopen(i, i.actionUrl))}
				>
					{ASK_LABEL[i.ask]}<ArrowUpRight class="opacity-60" />
				</Button>
			{/snippet}
		</Tip>
	{/if}
</div>
