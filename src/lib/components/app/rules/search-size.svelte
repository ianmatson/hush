<script lang="ts">
	import type { Snippet } from 'svelte';
	import { createQuery } from '@tanstack/svelte-query';
	import { meQuery, searchCountQuery, teamsQuery } from '$lib/queries';
	import { searchUrlOnGitHub } from '$lib/search-page';
	import { SOURCE_RESULTS_MAX, type SourceCount } from '$lib/shared/item-views';
	import { searchChoices, type SearchChoice } from '$lib/shared/query';
	import { counted, listed } from '$lib/shared/text';
	import { cn } from '$lib/utils';

	let {
		search,
		note,
		class: className
	}: { search: string; note?: Snippet<[SearchChoice]>; class?: string } = $props();

	const TYPING_PAUSE_MS = 600;

	let settled = $state('');
	$effect(() => {
		const next = search;
		const timer = setTimeout(() => (settled = next), TYPING_PAUSE_MS);
		return () => clearTimeout(timer);
	});

	const choices = $derived(searchChoices(search).choices);
	const isSettled = $derived(settled === search);
	const counts = createQuery(() => ({ ...searchCountQuery(settled), enabled: isSettled }));

	const me = createQuery(meQuery);
	const asksTeams = $derived(choices.some(({ github }) => github.includes('@team')));
	const teams = createQuery(() => ({ ...teamsQuery(), enabled: asksTeams }));
	const team = $derived.by(() => {
		const excluded = me.data?.settings.dash.excludedTeams ?? [];
		return teams.data?.teams.find(({ slug }) => !excluded.includes(slug))?.slug;
	});

	const inWords = ({ pr, issue }: SourceCount) =>
		listed(
			[
				pr !== null && counted(pr, 'pull request'),
				issue !== null && counted(issue, 'issue')
			].filter((part) => part !== false),
			'and'
		);
	const tooMany = ({ pr, issue }: SourceCount) =>
		Math.max(pr ?? 0, issue ?? 0) > SOURCE_RESULTS_MAX;
</script>

<div class={cn('grid grid-cols-1 gap-1', className)} role="status">
	{#each choices as choice, k (k)}
		{@const count = counts.data?.[k]}
		<p class="text-xs text-pretty text-muted-foreground">
			{#if choices.length > 1}<code class="wrap-anywhere text-foreground">{choice.text}</code>:{/if}
			{#if !isSettled || counts.isPending}
				Counting what GitHub finds…
			{:else}
				GitHub {count ? 'finds' : 'could not count this.'}
				<a class="text-link" href={searchUrlOnGitHub(choice, team)} target="_blank" rel="noreferrer"
					>{count ? inWords(count) : 'Try it there'}</a
				>.
				{#if count && tooMany(count)}
					Hush shows the {SOURCE_RESULTS_MAX} that changed last.
				{/if}
				{#if choice.hush}
					Of these, it shows what matches <code>{choice.hush}</code>.
				{/if}
			{/if}
			{@render note?.(choice)}
		</p>
	{/each}
</div>
