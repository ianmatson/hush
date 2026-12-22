<script lang="ts">
	import { onMount, type Component } from 'svelte';
	import { createQuery } from '@tanstack/svelte-query';
	import { api } from '$lib/api';
	import { attempt } from '$lib/attempt';
	import { deviceIcon } from '$lib/device-icon';
	import {
		currentSubscription,
		disablePush,
		enablePush,
		pushSupport,
		type PushSupport
	} from '$lib/push';
	import { keys, meQuery, pushDevicesQuery, queryClient, slackQuery } from '$lib/queries';
	import { saveSettings } from '$lib/save-settings';
	import { counted } from '$lib/shared/text';
	import type { AlertChannels } from '$lib/shared/types';
	import { greetReturnFromSlack } from '$lib/slack-return';
	import { ago } from '$lib/time';
	import { Button } from '$lib/components/ui/button';
	import SlackLogo from '$lib/components/app/slack-logo.svelte';
	import LoadedRows from './loaded-rows.svelte';
	import SettingRow from './setting-row.svelte';
	import SettingsSection from './settings-section.svelte';
	import SwitchRow from './switch-row.svelte';

	const PUSH: Record<PushSupport, string> = {
		supported: 'On your devices, also when Hush is closed.',
		'needs-install':
			'On an iPhone or iPad, add Hush to your Home Screen (Share → Add to Home Screen), and open it from there.',
		unsupported: 'This browser cannot get push notifications.'
	};
	const support = pushSupport();
	const canPushHere = support === 'supported';

	const me = createQuery(meQuery);
	const devices = createQuery(pushDevicesQuery);
	const slack = createQuery(slackQuery);
	const channels = $derived(me.data?.settings.alertChannels);
	const pushes = $derived(!!channels?.push && !!devices.data?.length);
	const messages = $derived(!!channels?.slack && !!slack.data?.connection);
	const missingHere = $derived(
		canPushHere && !devices.data?.some(({ endpoint }) => endpoint === here?.endpoint)
	);

	const setChannel = (channel: keyof AlertChannels, on: boolean) =>
		saveSettings({ alertChannels: { [channel]: on } });

	let here = $state.raw<PushSubscription | null>(null);

	async function readThisDevice() {
		here = await currentSubscription().catch(() => null);
	}

	async function changeDevices(change: () => Promise<unknown>) {
		const changed = await attempt(change);
		await readThisDevice();
		await queryClient.invalidateQueries({ queryKey: keys.pushDevices });
		return changed;
	}

	const removeDevice = (endpoint: string) =>
		changeDevices(() => (endpoint === here?.endpoint ? disablePush() : api.unsubscribe(endpoint)));

	async function setPush(on: boolean) {
		const needsDevice = on && !devices.data?.length;
		if (needsDevice && !(await changeDevices(enablePush))) return false;
		return setChannel('push', on);
	}

	async function disconnectSlack() {
		await attempt(api.disconnectSlack);
		await queryClient.invalidateQueries({ queryKey: keys.slack });
	}

	const sendTest = () =>
		attempt(
			() =>
				Promise.all([
					pushes && api.testPush().then(({ sent }) => counted(sent, 'device')),
					messages && api.testSlack().then(() => 'Slack')
				]),
			(places) => `A test went to ${places.filter(Boolean).join(' and ')}`
		);

	onMount(() => {
		void readThisDevice();
		greetReturnFromSlack();
	});
</script>

{#snippet place(
	Icon: Component<{ class?: string }>,
	name: string,
	detail: string,
	action: string,
	onclick: () => unknown
)}
	<li class="flex min-h-8 items-center gap-2.5 text-ui">
		<Icon class="size-4 shrink-0 text-muted-foreground" />
		<span class="truncate">{name}</span>
		<span class="shrink-0 text-xs text-muted-foreground">{detail}</span>
		<Button variant="ghost" size="xs" class="-mr-2 ml-auto text-muted-foreground" {onclick}
			>{action}</Button
		>
	</li>
{/snippet}

{#snippet yourDevices()}
	<ul>
		{#each devices.data ?? [] as { id, endpoint, label, createdAt } (id)}
			{@render place(
				deviceIcon(label),
				label ?? 'Browser',
				endpoint === here?.endpoint ? 'This device' : `Added ${ago(createdAt)}`,
				'Remove',
				() => removeDevice(endpoint)
			)}
		{/each}
	</ul>
	{#if pushes && missingHere}
		<Button variant="outline" size="sm" class="mt-2" onclick={() => changeDevices(enablePush)}
			>Add this device</Button
		>
	{/if}
{/snippet}

{#if channels}
	<SettingsSection id="where" title="Where alerts go">
		{#snippet action()}
			{#if pushes || messages}
				<Button variant="ghost" size="xs" class="text-muted-foreground" onclick={sendTest}
					>Send a test</Button
				>
			{/if}
		{/snippet}
		<LoadedRows query={devices} what="your devices">
			{#snippet children(all)}
				<SwitchRow
					label="Push"
					description={PUSH[support]}
					checked={pushes}
					disabled={!canPushHere && !all.length}
					open={all.length > 0}
					children={yourDevices}
					onsave={setPush}
				/>
			{/snippet}
		</LoadedRows>
		<LoadedRows query={slack} what="Slack">
			{#snippet children({ available, connection })}
				{#if connection}
					<SwitchRow
						label="Slack"
						description="Direct messages from the Hush app."
						checked={channels.slack}
						open
						onsave={(on) => setChannel('slack', on)}
					>
						<ul>
							{@render place(
								SlackLogo,
								connection.teamName,
								`Connected ${ago(connection.connectedAt)}`,
								'Disconnect',
								disconnectSlack
							)}
						</ul>
					</SwitchRow>
				{:else if available}
					<SettingRow
						label="Slack"
						description="Direct messages from the Hush app. An admin of your workspace may need to approve it."
					>
						<Button variant="outline" size="sm" href="/api/slack/connect" data-sveltekit-reload
							>Connect</Button
						>
					</SettingRow>
				{/if}
			{/snippet}
		</LoadedRows>
	</SettingsSection>
{/if}
