<script lang="ts">
	import { createQuery } from '@tanstack/svelte-query';
	import { api } from '$lib/api';
	import { attempt } from '$lib/attempt';
	import { keys, meQuery, queryClient, teamsQuery } from '$lib/queries';
	import { saveSettings } from '$lib/save-settings';
	import { counted } from '$lib/shared/text';
	import { Button } from '$lib/components/ui/button';
	import Chip from './chip.svelte';
	import LoadedRows from './loaded-rows.svelte';
	import SettingRow from './setting-row.svelte';
	import SettingsSection from './settings-section.svelte';

	const me = createQuery(meQuery);
	const teams = createQuery(teamsQuery);
	const excluded = $derived(me.data?.settings.dash.excludedTeams ?? []);
	let looking = $state(false);

	async function lookAgain() {
		looking = true;
		await attempt(
			async () => {
				const answer = await api.teams(true);
				queryClient.setQueryData(keys.teams, answer);
				return answer.teams.length;
			},
			(found) => `Hush found ${counted(found, 'team')}`
		);
		looking = false;
	}

	const toggle = (slug: string) =>
		saveSettings({
			dash: {
				excludedTeams: excluded.includes(slug)
					? excluded.filter((other) => other !== slug)
					: [...excluded, slug]
			}
		});
</script>

<SettingsSection id="teams" title="Teams">
	{#snippet description()}
		What <code>@team</code> means in a search. Leave out a team that is too big to follow.
	{/snippet}
	{#snippet action()}
		<Button
			variant="ghost"
			size="xs"
			class="text-muted-foreground"
			disabled={looking}
			onclick={lookAgain}>{looking ? 'Looking…' : 'Look again'}</Button
		>
	{/snippet}
	<LoadedRows query={teams} what="your teams">
		{#snippet children({ teams: found, error })}
			{#if found.length}
				{@const severalOrgs = new Set(found.map((team) => team.org)).size > 1}
				<div
					role="group"
					aria-label="Teams that @team stands for"
					class="flex flex-wrap gap-1.5 px-4 py-3.5 pointer-coarse:gap-2"
				>
					{#each found as { slug, name, org } (slug)}
						<Chip
							on={!excluded.includes(slug)}
							detail={severalOrgs ? org : undefined}
							hint={slug}
							onclick={() => toggle(slug)}>{name}</Chip
						>
					{/each}
				</div>
			{:else}
				<SettingRow
					label="No teams"
					description={error ??
						'GitHub lists none for you. A custom token needs the read:org scope, and an organization with SAML must authorize it.'}
				/>
			{/if}
		{/snippet}
	</LoadedRows>
</SettingsSection>
