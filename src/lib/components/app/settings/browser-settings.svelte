<script lang="ts">
	import { createQuery } from '@tanstack/svelte-query';
	import { api } from '$lib/api';
	import { attempt } from '$lib/attempt';
	import { deviceIcon } from '$lib/device-icon';
	import { keys, queryClient, sessionsQuery } from '$lib/queries';
	import type { SessionDTO } from '$lib/shared/types';
	import { ago } from '$lib/time';
	import { Button } from '$lib/components/ui/button';
	import LoadedRows from './loaded-rows.svelte';
	import SettingRow from './setting-row.svelte';
	import SettingsSection from './settings-section.svelte';

	const sessions = createQuery(sessionsQuery);
	const elsewhere = $derived(sessions.data?.some((session) => !session.current));

	async function end(work: () => Promise<unknown>) {
		await attempt(work);
		await queryClient.invalidateQueries({ queryKey: keys.sessions });
	}

	const lastUse = ({ current, lastSeenAt, createdAt }: SessionDTO) =>
		`${current ? 'This browser' : `Used ${ago(lastSeenAt)}`} · Signed in ${ago(createdAt)}`;
</script>

<SettingsSection
	id="browsers"
	title="Browsers"
	description="Where you are signed in. A browser signs out after 7 days without use."
>
	{#snippet action()}
		{#if elsewhere}
			<Button
				variant="ghost"
				size="xs"
				class="text-muted-foreground"
				onclick={() => end(api.endOtherSessions)}>Sign out everywhere else</Button
			>
		{/if}
	{/snippet}
	<LoadedRows query={sessions} what="your browsers">
		{#snippet children(all)}
			{#each all as session (session.id)}
				{@const Icon = deviceIcon(session.label)}
				<SettingRow label={session.label ?? 'Browser'} description={lastUse(session)}>
					{#snippet media()}<Icon class="size-4.5 text-muted-foreground" />{/snippet}
					{#if !session.current}
						<Button variant="ghost" size="sm" onclick={() => end(() => api.endSession(session.id))}
							>Sign out</Button
						>
					{/if}
				</SettingRow>
			{/each}
		{/snippet}
	</LoadedRows>
</SettingsSection>
