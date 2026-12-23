<script lang="ts">
	import { createQuery } from '@tanstack/svelte-query';
	import { meQuery } from '$lib/queries';
	import { START_PAGE_KEY, startPath } from '$lib/start-page';
	import SelectRow from './select-row.svelte';
	import SettingsSection from './settings-section.svelte';

	const me = createQuery(meQuery);
	const views = $derived(me.data?.settings.views ?? []);

	let start = $state(localStorage.getItem(START_PAGE_KEY));

	function startWith(path: string) {
		start = path;
		localStorage.setItem(START_PAGE_KEY, path);
	}
</script>

{#if views.length > 1}
	<SettingsSection id="all-views" title="All views">
		<SelectRow
			label="Start with"
			description="The view that this browser opens first."
			value={startPath(views, start)}
			options={views.map((view) => ({ id: `/v/${view.id}`, label: view.name }))}
			onchange={startWith}
		/>
	</SettingsSection>
{/if}
