<script lang="ts" module>
	export interface RowGroup<Row> {
		key: string;
		label: string;
		color?: string;
		rows: Row[];
	}
</script>

<script lang="ts" generics="Row extends { key: string }">
	import { tick, untrack, type Snippet } from 'svelte';
	import { fade } from 'svelte/transition';
	import {
		flipGroup,
		flipInGroup,
		glideFrom,
		recordPlacesInGroups,
		rowPlaces,
		type RowPlaces
	} from '$lib/group-flip';
	import { BASE_MS, FAST_MS, SLOW_MS, easeOut, fold, rise } from '$lib/motion';
	import { statusColor } from '$lib/shared/projects';
	import SectionHeader from './section-header.svelte';

	let {
		groups,
		groupBy,
		population,
		label,
		glideMs = SLOW_MS,
		isClosed,
		ontoggle,
		row,
		empty
	}: {
		groups: RowGroup<Row>[];
		groupBy: string;
		population: string;
		label: string;
		glideMs?: number;
		isClosed: (key: string) => boolean;
		ontoggle: (key: string) => void;
		row: Snippet<[Row]>;
		empty: Snippet;
	} = $props();

	const FLIP = { duration: BASE_MS, easing: easeOut };
	const SWAP = { duration: FAST_MS, easing: easeOut };
	const LAST_ROW_FOLDS_MS = 120;

	let list = $state<HTMLElement>();
	let regrouping = $state(false);
	let shown = untrack(() => ({ groupBy, population }));
	$effect.pre(() => {
		void groups;
		const before = shown;
		shown = { groupBy, population };
		if (population !== before.population) return;
		const regrouped = groupBy !== before.groupBy;
		untrack(() => {
			if (!list) return;
			if (regrouped) void glide(rowPlaces(list));
			else recordPlacesInGroups(list.children);
		});
	});

	async function glide(before: RowPlaces) {
		regrouping = true;
		await tick();
		regrouping = false;
		if (list) glideFrom(before, list, glideMs);
	}
</script>

{#key `${groupBy} ${population}`}
	<div in:fade={regrouping ? { duration: 0 } : SWAP} bind:this={list}>
		{#each groups as group (group.key)}
			{@const closed = isClosed(group.key)}
			<section animate:flipGroup={FLIP} out:fold class="pb-4">
				{#if group.label}
					<SectionHeader
						label={group.label}
						count={group.rows.length}
						dot={group.color ? statusColor(group.color) : undefined}
						{closed}
						ontoggle={() => ontoggle(group.key)}
					/>
				{/if}
				{#if !closed}
					<ul
						transition:fold
						class="relative grid grid-cols-1"
						role="listbox"
						aria-multiselectable="true"
						aria-label={group.label || label}
					>
						{#each group.rows as item (item.key)}
							<li animate:flipInGroup={FLIP} in:rise={{ y: -8 }} out:fold class="min-w-0 pb-0.5">
								{@render row(item)}
							</li>
						{/each}
					</ul>
				{/if}
			</section>
		{/each}
	</div>
{/key}
{#if !groups.length}
	<div in:rise={{ y: 6, delay: LAST_ROW_FOLDS_MS }}>{@render empty()}</div>
{/if}
