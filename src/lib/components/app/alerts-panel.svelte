<script lang="ts">
	import { untrack } from 'svelte';
	import { createQuery } from '@tanstack/svelte-query';
	import { alertsQuery, pushDevicesQuery } from '$lib/queries';
	import { alertsSeen, markAlertsSeen } from '$lib/alerts.svelte';
	import { groupedBy } from '$lib/shared/grouped-by';
	import { SETTINGS_PAGES } from '$lib/shared/settings-schema';
	import { dayName, dayOf } from '$lib/time';
	import { ui } from '$lib/ui.svelte';
	import { Button } from '$lib/components/ui/button';
	import Bell from '@lucide/svelte/icons/bell';
	import CloudAlert from '@lucide/svelte/icons/cloud-alert';
	import Settings from '@lucide/svelte/icons/settings';
	import AlertRow from './alert-row.svelte';
	import EmptyState from './empty-state.svelte';
	import IconButton from './icon-button.svelte';
	import RetryButton from './retry-button.svelte';
	import RowsSkeleton from './rows-skeleton.svelte';
	import SectionHeader from './section-header.svelte';
	import SidePanel from './side-panel.svelte';

	/** The alert history of the last 30 days. */
	const alerts = createQuery(alertsQuery);
	const devices = createQuery(() => ({ ...pushDevicesQuery(), enabled: ui.alertsOpen }));
	const days = $derived([...groupedBy(alerts.data ?? [], (a) => dayOf(a.sentAt))]);
	const hasNoDevice = $derived(devices.data?.length === 0);
	const SETTINGS = SETTINGS_PAGES.notifications.href;

	// Dots mark what was new when you opened the panel; the bell counts from then.
	let seenBefore = $state(0);
	$effect(() => {
		if (!ui.alertsOpen) return;
		seenBefore = untrack(() => alertsSeen.at);
		untrack(() => alerts.refetch());
	});
	$effect(() => {
		const newest = alerts.data?.[0]?.sentAt;
		if (ui.alertsOpen && newest) markAlertsSeen(newest);
	});

	const close = () => (ui.alertsOpen = false);
	function onkeydown(e: KeyboardEvent) {
		if (!ui.alertsOpen || e.key !== 'Escape' || e.defaultPrevented) return;
		e.preventDefault();
		close();
	}
</script>

<svelte:window {onkeydown} />

{#snippet turnOnPush()}
	<Button variant="outline" size="sm" href={SETTINGS} onclick={close}>Turn on push</Button>
{/snippet}

<SidePanel open={ui.alertsOpen} onclose={close} label="alerts" title="Alerts">
	{#snippet start()}
		<h2 class="px-1 text-sm font-semibold">Alerts</h2>
	{/snippet}
	{#snippet actions()}
		<IconButton icon={Settings} label="Alert settings" href={SETTINGS} onclick={close} />
	{/snippet}

	{#if alerts.isPending}
		<div class="px-1 pt-2"><RowsSkeleton /></div>
	{:else if days.length}
		<div class="px-1 pb-4">
			{#each days as [day, sent] (day)}
				{@const name = dayName(day)}
				<section class="pt-1.5" aria-label={name}>
					<SectionHeader label={name} class="top-0" />
					{#each sent as alert (alert.id)}
						<AlertRow {alert} isNew={alert.sentAt > seenBefore} onopen={close} />
					{/each}
				</section>
			{/each}
		</div>
	{:else if alerts.isError}
		<EmptyState icon={CloudAlert} title="Could not load your alerts">
			{alerts.error.message}
			{#snippet action()}<RetryButton query={alerts} />{/snippet}
		</EmptyState>
	{:else}
		<EmptyState icon={Bell} title="No alerts yet" action={hasNoDevice ? turnOnPush : undefined}>
			Hush keeps each alert here for 30 days.
		</EmptyState>
	{/if}
</SidePanel>
