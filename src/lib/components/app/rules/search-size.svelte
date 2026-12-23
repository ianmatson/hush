<script lang="ts">
	import { createQuery } from '@tanstack/svelte-query';
	import { searchCountQuery } from '$lib/queries';
	import { searchIsUnscoped, SOURCE_RESULTS_MAX, type SourceCount } from '$lib/shared/item-views';
	import type { SearchChoice } from '$lib/shared/query';
	import { counted, listed } from '$lib/shared/text';

	let { choice, named, href }: { choice: SearchChoice; named: boolean; href: string } = $props();

	const TYPING_PAUSE_MS = 600;

	let settled = $state('');
	$effect(() => {
		const next = choice.text;
		const timer = setTimeout(() => (settled = next), TYPING_PAUSE_MS);
		return () => clearTimeout(timer);
	});

	const isSettled = $derived(settled === choice.text);
	const count = createQuery(() => ({ ...searchCountQuery(settled), enabled: isSettled }));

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

<p class="text-xs text-pretty text-muted-foreground" role="status">
	{#if named}<code class="wrap-anywhere text-foreground">{choice.text}</code>:{/if}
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
		{#if choice.hush}
			Of these, it keeps what matches <code>{choice.hush}</code>.
		{/if}
	{/if}
	{#if searchIsUnscoped(choice)}
		<span class="text-signal-warn"
			>This searches all of GitHub: add a person, a team, a repository, or an owner.</span
		>
	{/if}
</p>
