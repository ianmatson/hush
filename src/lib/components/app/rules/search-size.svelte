<script lang="ts">
	import { createQuery } from '@tanstack/svelte-query';
	import { searchCountQuery } from '$lib/queries';
	import { searchIsUnscoped, SOURCE_RESULTS_MAX, type SourceCount } from '$lib/shared/item-views';
	import { splitSearch } from '$lib/shared/query';
	import { counted, listed } from '$lib/shared/text';

	let { query, href }: { query: string; href: string } = $props();

	const TYPING_PAUSE_MS = 600;

	let settled = $state({ query: '' });
	$effect(() => {
		const next = { query: query.trim() };
		const timer = setTimeout(() => (settled = next), TYPING_PAUSE_MS);
		return () => clearTimeout(timer);
	});

	const parts = $derived(splitSearch(query));
	const countable = $derived(!!query.trim() && !parts.errors.length);
	const isSettled = $derived(settled.query === query.trim());
	const count = createQuery(() => ({
		...searchCountQuery(settled.query),
		enabled: countable && isSettled
	}));

	const found = ({ pr, issue }: SourceCount) =>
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

{#if countable}
	<p class="text-xs text-pretty text-muted-foreground" role="status">
		{#if !isSettled || count.isPending}
			Counting what GitHub finds…
		{:else}
			GitHub {count.data ? 'finds' : 'could not count this.'}
			<a class="text-link" {href} target="_blank" rel="noreferrer"
				>{count.data ? found(count.data) : 'Try it there'}</a
			>.
			{#if count.data && tooMany(count.data)}
				Hush keeps the {SOURCE_RESULTS_MAX} that changed last.
			{/if}
			{#if parts.hush}
				Of these, it keeps what matches <code>{parts.hush}</code>.
			{/if}
		{/if}
		{#if searchIsUnscoped(query)}
			<span class="text-signal-warn"
				>This searches all of GitHub: add a person, a team, a repository, or an owner.</span
			>
		{/if}
	</p>
{/if}
