<script lang="ts">
	import { tick, untrack } from 'svelte';
	import { createQuery } from '@tanstack/svelte-query';
	import { unusedName } from '$lib/draft-edits';
	import { knownItemsQuery, meQuery, teamsQuery } from '$lib/queries';
	import {
		CUSTOM_GROUP_BY,
		EVERYTHING_ELSE_SECTION,
		groupByLabel,
		groupByOptions,
		type GroupByKind
	} from '$lib/shared/grouping';
	import {
		githubSearchOf,
		MAX_VIEW_SEARCHES,
		MAX_VIEW_SECTIONS,
		searchKinds
	} from '$lib/shared/item-views';
	import { queryInWords } from '$lib/shared/conditions';
	import { searchChoices, type SearchChoice } from '$lib/shared/query';
	import type { GroupBy, ItemView, ViewSection } from '$lib/shared/types';
	import { viewFeedView } from '$lib/shared/views';
	import { QUIET_SELECT_CLASS } from '$lib/components/ui/select/select-trigger.svelte';
	import Disclosure from '$lib/components/app/disclosure.svelte';
	import IconButton from '$lib/components/app/icon-button.svelte';
	import QueryChips from '$lib/components/app/rules/query-chips.svelte';
	import QueryInput from '$lib/components/app/rules/query-input.svelte';
	import RuleEditor from '$lib/components/app/rules/rule-editor.svelte';
	import SearchSize from '$lib/components/app/rules/search-size.svelte';
	import SearchSelect, { type SearchSelectGroup } from '$lib/components/app/search-select.svelte';
	import Trash from '@lucide/svelte/icons/trash';
	import AddRow from './add-row.svelte';
	import EditList from './edit-list.svelte';
	import FeedRow from './feed-row.svelte';
	import SettingRow from './setting-row.svelte';

	let { view = $bindable(), saved }: { view: ItemView; saved: boolean } = $props();

	const NEW_SEARCH = 'is:open';
	const HEADING: Partial<Record<GroupByKind, string>> = {
		category: 'Category groups',
		project: 'Projects'
	};
	const BOX =
		'divide-y divide-hairline overflow-clip rounded-lg bg-panel inset-ring inset-ring-hairline';

	const me = createQuery(meQuery);
	const teams = createQuery(teamsQuery);
	const items = createQuery(knownItemsQuery);
	const settings = $derived(me.data?.settings);

	let searches = $state<HTMLElement | null>(null);
	let openSearch = $state<number | null>(untrack(() => (saved ? null : 0)));

	async function addSearch() {
		view.searches = [...view.searches, NEW_SEARCH];
		openSearch = view.searches.length - 1;
		await tick();
		searches?.querySelector<HTMLElement>(`[data-search="${openSearch}"] textarea`)?.focus();
	}

	function removeSearch(index: number) {
		view.searches = view.searches.filter((_, k) => k !== index);
		openSearch = null;
	}

	function onGitHub(choice: SearchChoice) {
		const excluded = settings?.dash.excludedTeams ?? [];
		const team = teams.data?.teams.find((t) => !excluded.includes(t.slug))?.slug ?? '';
		const type = searchKinds(choice).includes('issue') ? 'issues' : 'pullrequests';
		const words = githubSearchOf(choice).replaceAll('@team', team);
		return `https://github.com/search?type=${type}&q=${encodeURIComponent(words)}`;
	}

	const groupings = $derived.by(() => {
		const groups = settings?.categoryGroups ?? [];
		const projects = items.data?.projects ?? [];
		const options = groupByOptions(groups, projects, true);
		if (!options.some((o) => o.id === view.groupBy))
			options.push({
				id: view.groupBy,
				label: groupByLabel(view.groupBy, groups, projects),
				kind: 'project'
			});
		return [undefined, ...Object.values(HEADING)].map<SearchSelectGroup>((heading) => ({
			heading,
			options: options
				.filter((o) => HEADING[o.kind] === heading)
				.map(({ id, label }) => ({ value: id, label }))
		}));
	});

	const newSection = (): ViewSection => ({
		name: unusedName(
			'Section',
			(view.sections ?? []).map((s) => s.name),
			(view.sections?.length ?? 0) + 1
		),
		rule: ''
	});

	function groupBy(by: GroupBy) {
		view.groupBy = by;
		if (by === CUSTOM_GROUP_BY && !view.sections?.length) view.sections = [newSection()];
	}

	function setSections(sections: ViewSection[]) {
		view.sections = sections.length ? sections : undefined;
		if (!sections.length) view.groupBy = 'none';
	}
</script>

<SettingRow label="Searches" description="The view shows what any of them finds.">
	{#snippet extra()}
		<div bind:this={searches} class={BOX}>
			{#each view.searches as query, index (index)}
				{@const { choices, errors } = searchChoices(query)}
				<div data-search={index}>
					<Disclosure
						label="Search {index + 1}"
						bind:open={() => openSearch === index, (open) => (openSearch = open ? index : null)}
					>
						{#snippet header()}
							{#if openSearch === index}
								<QueryInput
									bind:value={view.searches[index]}
									label="Search {index + 1}"
									place="search"
									class="-mx-2 -my-0.5 min-h-7 w-[calc(100%+1rem)] border-transparent bg-transparent px-2 py-1 hover:bg-foreground/4 focus:bg-foreground/4 focus-visible:border-transparent focus-visible:ring-0 dark:bg-transparent"
								/>
							{:else}
								<span class="truncate font-mono text-xs">{query || 'No search yet'}</span>
							{/if}
						{/snippet}
						{#snippet controls()}
							{#if openSearch === index}
								<IconButton
									icon={Trash}
									label="Delete search {index + 1}"
									tip="Delete"
									onclick={() => removeSearch(index)}
								/>
							{/if}
						{/snippet}
						<div class="grid grid-cols-1 gap-2.5 px-3 pt-1 pb-3">
							<QueryChips bind:value={view.searches[index]} place="search" />
							{#if !errors.length}
								<div class="grid grid-cols-1 gap-1">
									{#each choices as choice, k (k)}
										<SearchSize {choice} named={choices.length > 1} href={onGitHub(choice)} />
									{/each}
								</div>
							{/if}
						</div>
					</Disclosure>
				</div>
			{/each}
			{#if view.searches.length < MAX_VIEW_SEARCHES}
				<AddRow label="Add a search" onclick={addSearch} />
			{/if}
		</div>
	{/snippet}
</SettingRow>

<SettingRow
	label="Group by"
	description={view.groupBy === CUSTOM_GROUP_BY
		? `An item goes in the first section whose rule it matches, or else in ${EVERYTHING_ELSE_SECTION}.`
		: undefined}
	open={view.groupBy === CUSTOM_GROUP_BY}
>
	<SearchSelect
		value={view.groupBy}
		groups={groupings}
		onchange={(by) => groupBy(by as GroupBy)}
		label="Group by"
		size="sm"
		class={QUIET_SELECT_CLASS}
	/>
	{#snippet extra()}
		<div class={BOX}>
			<EditList
				bind:items={() => view.sections ?? [], setSections}
				label="Sections, in order"
				summary={(section) => queryInWords(section.rule) || 'No rule yet'}
				addLabel="Add a section"
				max={MAX_VIEW_SECTIONS}
				create={newSection}
			>
				{#snippet editor(section)}
					<div class="px-4 pb-4">
						<RuleEditor bind:value={section.rule} place="section" view={view.id} />
					</div>
				{/snippet}
			</EditList>
		</div>
	{/snippet}
</SettingRow>

<FeedRow feed={viewFeedView(view.id)} {saved} />
