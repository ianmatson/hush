<script lang="ts">
	import { createQuery } from '@tanstack/svelte-query';
	import { knownItemsQuery, meQuery } from '$lib/queries';
	import { matchesOf } from '$lib/rule-preview';
	import type { QueryPlace } from '$lib/shared/query';
	import QueryChips from './query-chips.svelte';
	import QueryInput from './query-input.svelte';
	import RuleMatches from './rule-matches.svelte';

	let {
		value = $bindable(),
		place = 'rule',
		view
	}: { value: string; place?: QueryPlace; view?: string } = $props();

	const me = createQuery(meQuery);
	const items = createQuery(knownItemsQuery);
	const tested = $derived(
		(items.data?.rows ?? []).filter((item) => !view || item.views.includes(view))
	);
	const matches = $derived(
		me.data ? matchesOf(value, me.data.login, me.data.settings, tested) : null
	);
</script>

<div class="grid grid-cols-1 gap-2.5">
	<QueryInput bind:value label="Rule" {place} />
	<QueryChips bind:value {place} />
	{#if matches}<RuleMatches {matches} />{/if}
</div>
