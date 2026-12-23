<script lang="ts">
	import { createQuery } from '@tanstack/svelte-query';
	import { meQuery } from '$lib/queries';
	import { saveSettings } from '$lib/save-settings';
	import { START_PAGE_KEY, startPath } from '$lib/start-page';
	import SelectRow from './select-row.svelte';
	import SettingsSection from './settings-section.svelte';
	import SwitchRow from './switch-row.svelte';

	const me = createQuery(meQuery);
	const settings = $derived(me.data?.settings);

	let start = $state(localStorage.getItem(START_PAGE_KEY));

	function startWith(path: string) {
		start = path;
		localStorage.setItem(START_PAGE_KEY, path);
	}
</script>

{#if settings}
	{@const { dash, views } = settings}
	<SettingsSection id="all-views" title="All views">
		{#if views.length > 1}
			<SelectRow
				label="Start with"
				description="The view that this browser opens first."
				value={startPath(views, start)}
				options={views.map((view) => ({ id: `/v/${view.id}`, label: view.name }))}
				onchange={startWith}
			/>
		{/if}
		<SwitchRow
			label="Hide what bots open"
			description="Except when it asks for your review, is assigned to you, or a search names its author."
			checked={dash.hideBots}
			onsave={(hideBots) => saveSettings({ dash: { hideBots } })}
		/>
		<SwitchRow
			label="Hide drafts of others"
			description="Except when a search asks for drafts. Your own always show."
			checked={dash.hideOthersDrafts}
			onsave={(hideOthersDrafts) => saveSettings({ dash: { hideOthersDrafts } })}
		/>
	</SettingsSection>
{/if}
