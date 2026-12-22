<script lang="ts">
	import { keysOf } from '$lib/keys.svelte';
	import type { SnoozeChoice } from '$lib/shared/item-snooze';
	import type { Snoozable } from '$lib/shared/snooze';
	import { snoozeMenu } from '$lib/snooze-menu';
	import * as DropdownMenu from '$lib/components/ui/dropdown-menu';
	import { Button } from '$lib/components/ui/button';
	import AlarmClock from '@lucide/svelte/icons/alarm-clock';
	import AlarmClockOff from '@lucide/svelte/icons/alarm-clock-off';
	import AppMenu from './app-menu.svelte';
	import IconButton from './icon-button.svelte';

	let {
		snoozed,
		items,
		labelClass,
		iconOnly = false,
		onpick,
		onwake
	}: {
		snoozed: boolean;
		items: Snoozable[];
		labelClass?: string;
		iconOnly?: boolean;
		onpick: (choice: SnoozeChoice) => unknown;
		onwake: () => unknown;
	} = $props();

	const icon = $derived(snoozed ? AlarmClockOff : AlarmClock);
	const label = $derived(snoozed ? 'Wake up' : 'Snooze');
</script>

{#snippet button(props: Record<string, unknown>)}
	{#if iconOnly}
		<IconButton {...props} {icon} {label} keys={keysOf('dash.snooze')[0]} />
	{:else}
		{@const Icon = icon}
		<Button {...props} variant="ghost" size="sm" class="touch-target relative" aria-label={label}>
			<Icon class="text-muted-foreground" /><span class={labelClass}>{label}</span>
		</Button>
	{/if}
{/snippet}

{#if snoozed}
	{@render button({ onclick: onwake })}
{:else}
	<DropdownMenu.Root>
		<DropdownMenu.Trigger>
			{#snippet child({ props })}{@render button(props)}{/snippet}
		</DropdownMenu.Trigger>
		<DropdownMenu.Content align="start" class="w-60">
			<AppMenu entries={snoozeMenu(items, onpick)} kind="dropdown" />
		</DropdownMenu.Content>
	</DropdownMenu.Root>
{/if}
