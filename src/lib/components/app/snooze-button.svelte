<script lang="ts">
	import { willWake, type ItemActions } from '$lib/item-toggles';
	import type { DashItem } from '$lib/shared/types';
	import { snoozeMenu } from '$lib/snooze-menu';
	import * as DropdownMenu from '$lib/components/ui/dropdown-menu';
	import { Button } from '$lib/components/ui/button';
	import AlarmClock from '@lucide/svelte/icons/alarm-clock';
	import AlarmClockOff from '@lucide/svelte/icons/alarm-clock-off';
	import AppMenu from './app-menu.svelte';
	import IconButton from './icon-button.svelte';

	let {
		items,
		actions,
		iconOnly = false
	}: {
		items: DashItem[];
		actions: Pick<ItemActions, 'snooze' | 'unsnooze'>;
		iconOnly?: boolean;
	} = $props();

	const ids = $derived(items.map((i) => i.id));
	const wakes = $derived(willWake(items));
	const icon = $derived(wakes ? AlarmClockOff : AlarmClock);
	const label = $derived(wakes ? 'Wake up' : 'Snooze');
</script>

{#snippet button(props: Record<string, unknown>)}
	{#if iconOnly}
		<IconButton {...props} {icon} {label} command="dash.snooze" />
	{:else}
		{@const Icon = icon}
		<Button {...props} variant="ghost" size="sm" aria-label={label}>
			<Icon class="text-muted-foreground" /><span class="max-sm:sr-only">{label}</span>
		</Button>
	{/if}
{/snippet}

{#if wakes}
	{@render button({ onclick: () => actions.unsnooze(ids) })}
{:else}
	<DropdownMenu.Root>
		<DropdownMenu.Trigger>
			{#snippet child({ props })}{@render button(props)}{/snippet}
		</DropdownMenu.Trigger>
		<DropdownMenu.Content align="start" class="w-60">
			<AppMenu
				entries={snoozeMenu(items, (choice) => actions.snooze(ids, choice))}
				kind="dropdown"
			/>
		</DropdownMenu.Content>
	</DropdownMenu.Root>
{/if}
