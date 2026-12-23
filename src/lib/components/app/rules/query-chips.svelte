<script lang="ts">
	import { tick, untrack } from 'svelte';
	import { mergeProps } from 'bits-ui';
	import { createQuery } from '@tanstack/svelte-query';
	import { knownItemsQuery, meQuery } from '$lib/queries';
	import { ruleSuggestions } from '$lib/rule-preview';
	import {
		emptyCondition,
		fieldOfWord,
		fieldsFor,
		isGroup,
		otherMode,
		readConditions,
		writeConditions,
		type Condition,
		type ConditionGroup,
		type Conditions,
		type MatchMode
	} from '$lib/shared/conditions';
	import type { QueryPlace } from '$lib/shared/query';
	import SearchSelect from '$lib/components/app/search-select.svelte';
	import Tip from '$lib/components/app/tip.svelte';
	import Plus from '@lucide/svelte/icons/plus';
	import ConditionChip from './condition-chip.svelte';

	let {
		value = $bindable(),
		place,
		onsettled
	}: { value: string; place: QueryPlace; onsettled?: () => void } = $props();

	const GROUP = 'group';

	const me = createQuery(meQuery);
	const items = createQuery(knownItemsQuery);
	const suggestions = $derived(ruleSuggestions(me.data?.settings, items.data?.rows ?? []));

	const fieldChoices = $derived(
		fieldsFor(place).map(({ word, label }) => ({ value: word, label }))
	);
	const choices = $derived([
		{ options: fieldChoices },
		{ options: [{ value: GROUP, label: 'Group in brackets' }] }
	]);

	let root = $state<HTMLElement | null>(null);
	let shown = $state.raw<Conditions | null>(untrack(() => readConditions(value, place)));
	let written = untrack(() => value);
	let editing = $state<string | null>(null);

	$effect.pre(() => {
		const next = value;
		untrack(() => {
			if (next === written) return;
			written = next;
			shown = readConditions(next, place);
			editing = null;
		});
	});

	function write(next: Conditions) {
		shown = next;
		written = writeConditions(next, place);
		value = written;
		if (editing === null) onsettled?.();
	}

	function edit(path: string | null) {
		editing = path;
		if (path === null) onsettled?.();
	}

	const replaced = <T,>(list: T[], index: number, next: T | null): T[] =>
		next === null
			? list.filter((_, k) => k !== index)
			: list.map((x, k) => (k === index ? next : x));

	function setItem(from: Conditions, index: number, next: Condition | ConditionGroup | null) {
		write({ ...from, items: replaced(from.items, index, next) });
	}

	function setInGroup(from: Conditions, index: number, inner: number, next: Condition | null) {
		const group = from.items[index] as ConditionGroup;
		const conditions = replaced(group.conditions, inner, next);
		setItem(from, index, conditions.length ? { ...group, conditions } : null);
	}

	function add(from: Conditions, choice: string) {
		const item =
			choice === GROUP ? { mode: otherMode(from.mode), conditions: [] } : emptyCondition(choice);
		if (!isGroup(item)) edit(`${from.items.length}`);
		write({ ...from, items: [...from.items, item] });
	}

	function addToGroup(from: Conditions, index: number, word: string) {
		const group = from.items[index] as ConditionGroup;
		edit(`${index}/${group.conditions.length}`);
		setItem(from, index, { ...group, conditions: [...group.conditions, emptyCondition(word)] });
	}

	async function focusLastButton() {
		await tick();
		[...(root?.querySelectorAll('button') ?? [])].at(-1)?.focus();
	}
</script>

{#snippet chip(condition: Condition, path: string, change: (next: Condition | null) => void)}
	{@const field = fieldOfWord(condition.word, place)}
	<ConditionChip
		{condition}
		{field}
		suggestions={(field.suggest && suggestions[field.suggest]) ?? []}
		bind:open={() => editing === path, (open) => edit(open ? path : null)}
		onchange={change}
		onremove={() => {
			change(null);
			void focusLastButton();
		}}
	/>
{/snippet}

{#snippet joiner(mode: MatchMode, flip: () => void)}
	{@const [word, other] = mode === 'all' ? ['and', 'or'] : ['or', 'and']}
	<Tip text="Change to “{other}”">
		{#snippet children(props)}
			<button
				type="button"
				{...mergeProps({ onclick: flip }, props)}
				class="touch-target relative rounded-md px-1 text-ui text-muted-foreground outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
				>{word}</button
			>
		{/snippet}
	</Tip>
{/snippet}

{#snippet adder(groups: typeof choices, onadd: (choice: string) => void)}
	<SearchSelect
		value=""
		{groups}
		label="Add a condition"
		onchange={onadd}
		class="inline-flex h-control pressable items-center gap-1.5 rounded-full pr-3 pl-2 text-ui text-muted-foreground inset-ring inset-ring-hairline outline-none hover:text-foreground hover:inset-ring-foreground/25 focus-visible:ring-3 focus-visible:ring-ring/50"
		><Plus class="size-3.5 opacity-70" />Condition</SearchSelect
	>
{/snippet}

{#if shown}
	{@const current = shown}
	{@const flip = () => write({ ...current, mode: otherMode(current.mode) })}
	<div bind:this={root} class="flex flex-wrap items-center gap-1.5">
		{#each current.items as item, k (k)}
			{#if k > 0}{@render joiner(current.mode, flip)}{/if}
			{#if isGroup(item)}
				<div class="flex max-w-full flex-wrap items-center gap-1.5 rounded-2xl bg-foreground/4 p-1">
					{#each item.conditions as condition, j (j)}
						{#if j > 0}
							{@render joiner(item.mode, () =>
								setItem(current, k, { ...item, mode: otherMode(item.mode) })
							)}
						{/if}
						{@render chip(condition, `${k}/${j}`, (next) => setInGroup(current, k, j, next))}
					{/each}
					{@render adder([{ options: fieldChoices }], (word) => addToGroup(current, k, word))}
				</div>
			{:else}
				{@render chip(item, `${k}`, (next) => setItem(current, k, next))}
			{/if}
		{/each}
		{@render adder(choices, (choice) => add(current, choice))}
	</div>
{/if}
