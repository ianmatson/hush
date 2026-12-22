<script lang="ts">
	import { createQuery } from '@tanstack/svelte-query';
	import { meQuery } from '$lib/queries';
	import { saveSettings, togglePushFact } from '$lib/save-settings';
	import { PUSH_FACTS } from '$lib/shared/push-facts';
	import ChipSet from './chip-set.svelte';
	import SettingRow from './setting-row.svelte';
	import SettingsSection from './settings-section.svelte';
	import SwitchRow from './switch-row.svelte';

	const me = createQuery(meQuery);
	const settings = $derived(me.data?.settings);

	const alertAboutNewIn = (ids: string[]) =>
		saveSettings({
			views: settings?.views.map((view) => ({
				...view,
				pushNew: ids.includes(view.id) || undefined
			}))
		});
</script>

{#if settings}
	<SettingsSection
		id="what"
		title="What alerts you"
		description="In the pull requests and issues of your views. What you do yourself, and what bots say, never does."
	>
		{#each PUSH_FACTS as { id, label, note } (id)}
			<SwitchRow
				{label}
				description={note}
				checked={settings.pushFacts.includes(id)}
				onsave={(on) => togglePushFact(id, on)}
			/>
		{/each}
		<SettingRow
			label="Something new is in a view"
			description="A pull request or issue that someone else opened."
		>
			{#snippet extra()}
				<ChipSet
					label="Views that alert you about new items"
					options={settings.views.map(({ id, name }) => ({ id, label: name }))}
					chosen={settings.views.filter((view) => view.pushNew).map((view) => view.id)}
					onchange={alertAboutNewIn}
				/>
			{/snippet}
		</SettingRow>
	</SettingsSection>
{/if}
