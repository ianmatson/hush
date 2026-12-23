<script lang="ts">
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { createQuery } from '@tanstack/svelte-query';
	import { itemsQuery, searchItemsQuery } from '$lib/queries';
	import { exampleSearches, SEARCH_PATH, searchPath } from '$lib/search-page';
	import { searchError, unsavedView } from '$lib/shared/item-views';
	import type { ItemView } from '$lib/shared/types';
	import { withYourRows } from '$lib/shared/view-projection';
	import { cn } from '$lib/utils';
	import { Button } from '$lib/components/ui/button';
	import Dashboard from '$lib/components/app/dashboard.svelte';
	import DocsLink from '$lib/components/app/docs-link.svelte';
	import QueryChips from '$lib/components/app/rules/query-chips.svelte';
	import QueryInput from '$lib/components/app/rules/query-input.svelte';
	import SearchSize from '$lib/components/app/rules/search-size.svelte';
	import SaveSearch from '$lib/components/app/save-search.svelte';
	import Search from '@lucide/svelte/icons/search';

	const question = $derived(page.url.searchParams.get('q')?.trim() ?? '');
	const canBeAsked = $derived(!!question && !searchError(question));
	let text = $derived(question);
	const edited = $derived(text.trim() !== question);
	let display = $state.raw<Partial<ItemView>>({});

	const yours = createQuery(itemsQuery);
	const found = createQuery(() => searchItemsQuery(question));

	const examples = $derived(exampleSearches(yours.data?.rows ?? []));
	const asked = $derived<ItemView>({ ...unsavedView(question), ...display });
	const answered = $derived(found.data?.question ?? question);
	const answer = $derived(
		found.data && {
			...found.data,
			rows: withYourRows(found.data.rows, yours.data?.rows ?? [])
		}
	);
	const moreOnGitHub = $derived(
		!!answer?.views.some(({ health }) => health.some(({ truncated }) => truncated))
	);

	function ask() {
		const asking = text.trim();
		if (!edited || (asking && searchError(asking))) return;
		void goto(asking ? searchPath(asking) : SEARCH_PATH, { keepFocus: true, noScroll: true });
	}

	function askAgain() {
		if (edited) ask();
		else if (canBeAsked) void found.refetch();
	}

	let field = $state<HTMLElement>();
	$effect(() => {
		if (!question) field?.querySelector('textarea')?.focus();
	});
</script>

<svelte:head><title>{question || 'New view'} · Hush</title></svelte:head>

<search bind:this={field} data-page class="mx-auto block max-w-4xl px-3 pt-3 sm:pt-4">
	<div class="rounded-xl bg-panel shadow-raised *:border-hairline *:not-first:border-t">
		<div class="flex items-start gap-1 p-1.5 pl-3">
			<Search class="mt-2 size-4 shrink-0 text-muted-foreground" />
			<QueryInput
				bind:value={text}
				label="Search for pull requests and issues"
				place="search"
				onsubmit={askAgain}
				class="border-transparent bg-transparent focus-visible:border-transparent focus-visible:ring-0 md:text-ui dark:bg-transparent"
			/>
			<div class="grid shrink-0 items-start justify-items-end *:[grid-area:1/1]">
				<Button size="sm" class={cn(!edited && 'invisible')} onclick={ask}>Search</Button>
				{#if canBeAsked}
					<SaveSearch
						search={asked}
						suggestedName={examples.find(({ search }) => search === question)?.name}
						class={cn(edited && 'invisible')}
					/>
				{/if}
			</div>
		</div>
		<div class={cn('box-content min-h-control px-3 py-2', !edited && 'empty:hidden')}>
			<QueryChips bind:value={text} place="search" onsettled={ask} />
		</div>
		{#if canBeAsked && moreOnGitHub}
			<SearchSize search={answered} class="px-3 py-2" />
		{/if}
	</div>
</search>

{#if canBeAsked}
	{#key answered}
		<Dashboard
			view={{ ...asked, searches: [answered] }}
			{answer}
			query={found}
			updatedAt={found.data?.evaluatedAt ?? null}
			onrefresh={() => found.refetch()}
			onchange={(patch) => (display = { ...display, ...patch })}
		/>
	{/key}
{:else if !question}
	<main data-page class="mx-auto max-w-4xl px-3 pt-6 pb-24">
		<p class="px-3 text-ui text-pretty text-muted-foreground">
			A view is a search that Hush keeps up to date. Write one in the
			<DocsLink page="query-language#in-a-views-search">words of GitHub</DocsLink>, or start with
			one of these:
		</p>
		<ul class="mt-2">
			{#each examples as { name, search } (search)}
				<li>
					<a
						href={searchPath(search)}
						class="flex min-h-11 flex-wrap items-center justify-between gap-x-4 gap-y-0.5 rounded-lg px-3 py-2 outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50"
					>
						<span class="text-sm">{name}</span>
						<code class="truncate text-xs text-muted-foreground">{search}</code>
					</a>
				</li>
			{/each}
		</ul>
	</main>
{/if}
