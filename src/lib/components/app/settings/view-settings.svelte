<script lang="ts">
	import { untrack } from 'svelte';
	import { createQuery } from '@tanstack/svelte-query';
	import { page } from '$app/state';
	import { randomId, unusedName } from '$lib/draft-edits';
	import { knownItemsQuery, meQuery } from '$lib/queries';
	import { saveSettings } from '$lib/save-settings';
	import { takeSearchParams } from '$lib/search-params';
	import { createSettingsDraft } from '$lib/settings-draft.svelte';
	import { CUSTOM_GROUP_BY, groupByLabel } from '$lib/shared/grouping';
	import { DEFAULT_VIEWS, MAX_VIEWS, validateViews } from '$lib/shared/item-views';
	import { counted, lowerFirstWord } from '$lib/shared/text';
	import type { ItemView } from '$lib/shared/types';
	import DocsLink from '$lib/components/app/docs-link.svelte';
	import EditList from './edit-list.svelte';
	import ResetButton from './reset-button.svelte';
	import SettingsSection from './settings-section.svelte';
	import UnsavedChanges from './unsaved-changes.svelte';
	import ViewEditor from './view-editor.svelte';

	const NEW_VIEW_PARAM = 'new';

	const me = createQuery(meQuery);
	const items = createQuery(knownItemsQuery);
	const saved = $derived(me.data?.settings.views);
	const savedIds = $derived(new Set(saved?.map((view) => view.id)));

	const edits = createSettingsDraft<ItemView[]>({
		saved: () => saved,
		save: (views) => saveSettings({ views }, 'Views saved')
	});
	const changed = $derived(JSON.stringify(edits.draft) !== JSON.stringify(DEFAULT_VIEWS));

	const newView = (): ItemView => ({
		id: randomId('view'),
		name: unusedName('New view', edits.draft?.map((view) => view.name) ?? []),
		searches: ['is:open'],
		groupBy: 'status'
	});

	function summary({ searches, groupBy, sections }: ItemView) {
		const found = counted(searches.length, 'search', 'searches');
		if (groupBy === 'none') return found;
		if (groupBy === CUSTOM_GROUP_BY)
			return `${found} · ${counted(sections?.length ?? 0, 'section')}`;
		const groups = me.data?.settings.categoryGroups ?? [];
		return `${found} · By ${lowerFirstWord(groupByLabel(groupBy, groups, items.data?.projects))}`;
	}

	let list = $state<{ add: () => void; show: (view: ItemView) => void }>();
	$effect(() => {
		const { hash } = page.url;
		if (!list) return;
		untrack(() => {
			const named = edits.draft?.find((view) => hash === `#view-${view.id}`);
			if (takeSearchParams(NEW_VIEW_PARAM)[NEW_VIEW_PARAM]) list?.add();
			else if (named) list?.show(named);
		});
	});
</script>

<SettingsSection id="views" title="Your views">
	{#snippet description()}
		Each one shows the open pull requests and issues that its searches find. A search has the words
		of GitHub, and <DocsLink page="query-language#in-a-views-search">a few more</DocsLink>:
		<code>@me</code> is you, and <code>@team</code> is each of your teams.
	{/snippet}
	{#snippet action()}
		<ResetButton {changed} onreset={() => (edits.draft = structuredClone(DEFAULT_VIEWS))} />
	{/snippet}
	{#if edits.draft}
		<EditList
			bind:this={list}
			bind:items={edits.draft}
			label="Your views, in order"
			{summary}
			addLabel="Add a view"
			max={MAX_VIEWS}
			create={newView}
		>
			{#snippet editor(view, index)}
				{#if edits.draft}
					<ViewEditor bind:view={edits.draft[index]} saved={savedIds.has(view.id)} />
				{/if}
			{/snippet}
		</EditList>
	{/if}
</SettingsSection>

<UnsavedChanges draft={edits} error={edits.draft ? validateViews(edits.draft) : null} />
