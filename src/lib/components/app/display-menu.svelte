<script lang="ts">
	import { goto } from '$app/navigation';
	import { Button } from '$lib/components/ui/button';
	import * as Popover from '$lib/components/ui/popover';
	import { Segmented } from '$lib/components/ui/segmented';
	import * as Select from '$lib/components/ui/select';
	import { Switch } from '$lib/components/ui/switch';
	import ToolbarButton from './toolbar-button.svelte';
	import SlidersHorizontal from '@lucide/svelte/icons/sliders-horizontal';
	import Pencil from '@lucide/svelte/icons/pencil';
	import { fold } from '$lib/motion';
	import { groupByOk, type GroupByOption } from '$lib/shared/grouping';
	import { KEEP_CLOSED_HOURS } from '$lib/shared/closed-items';
	import { SORT_BY, SORT_BY_ORDER, isDefaultSort, isSortBy, sortWithBy } from '$lib/shared/sorting';
	import type { GroupBy, ViewSort, ViewSortDir } from '$lib/shared/types';

	let {
		groupBy,
		groupByName,
		groupByChoices,
		setGroupBy,
		sort,
		setSort,
		editSectionsPath,
		hasSections,
		noProjectAccess,
		keepClosed,
		setKeepClosed,
		closedLabel
	}: {
		groupBy: GroupBy;
		groupByName: string;
		groupByChoices: GroupByOption[];
		setGroupBy: (by: GroupBy) => void;
		sort: ViewSort;
		setSort: (s: ViewSort) => void;
		editSectionsPath: string;
		hasSections: boolean;
		noProjectAccess: boolean;
		keepClosed: boolean;
		setKeepClosed: (on: boolean) => void;
		closedLabel: string;
	} = $props();

	const startsNewKind = (k: number) =>
		k > 0 && groupByChoices[k].kind !== groupByChoices[k - 1].kind;
	const summary = $derived(
		isDefaultSort(sort) ? groupByName : `${groupByName} · ${SORT_BY[sort.by].label}`
	);
	const directions = $derived<{ value: ViewSortDir; label: string }[]>([
		{ value: 'asc', label: SORT_BY[sort.by].ascLabel },
		{ value: 'desc', label: SORT_BY[sort.by].descLabel }
	]);
	const turnFirstApplies = $derived(sort.by !== 'turn');
</script>

<Popover.Root>
	<Popover.Trigger>
		{#snippet child({ props })}
			<ToolbarButton
				{...props}
				icon={SlidersHorizontal}
				label={summary}
				aria-label="Display: {summary}"
			/>
		{/snippet}
	</Popover.Trigger>
	<Popover.Content
		align="end"
		class="grid w-[22.5rem] max-w-[calc(100vw-1rem)] gap-0 p-0 text-ui *:px-3.5 *:py-3 [&>*+*]:border-t [&>*+*]:border-hairline"
	>
		<div class="grid grid-cols-[4.5rem_minmax(0,1fr)] items-center gap-2">
			<span class="text-muted-foreground">Group by</span>
			<Select.Root
				type="single"
				value={groupBy}
				onValueChange={(v) => groupByOk(v) && setGroupBy(v)}
			>
				<Select.Trigger size="sm" class="w-full" aria-label="Group by">{groupByName}</Select.Trigger
				>
				<Select.Content class="max-h-[60vh]">
					{#each groupByChoices as o, k (o.id)}
						{#if startsNewKind(k)}<Select.Separator />{/if}
						<Select.Item value={o.id} label={o.label} />
					{/each}
					{#if noProjectAccess}
						<Select.Separator />
						<p class="px-2 py-1.5 text-xs text-muted-foreground">
							Project status needs project access
						</p>
					{/if}
				</Select.Content>
			</Select.Root>

			<span class="text-muted-foreground">Sort by</span>
			<Select.Root
				type="single"
				value={sort.by}
				onValueChange={(v) => isSortBy(v) && setSort(sortWithBy(sort, v))}
			>
				<Select.Trigger size="sm" class="w-full" aria-label="Sort by"
					>{SORT_BY[sort.by].label}</Select.Trigger
				>
				<Select.Content>
					{#each SORT_BY_ORDER as by (by)}
						<Select.Item value={by} label={SORT_BY[by].label} />
					{/each}
				</Select.Content>
			</Select.Root>

			<span class="text-muted-foreground">Order</span>
			<Segmented
				label="Order"
				size="sm"
				grow
				options={directions}
				value={sort.dir}
				onchange={(dir) => setSort({ ...sort, dir })}
			/>
		</div>

		{#if turnFirstApplies}
			<label class="flex items-start justify-between gap-4" transition:fold>
				<span class="grid gap-0.5">
					<span>Your turn first</span>
					<span class="text-xs text-muted-foreground"
						>In each section: your turn, then your team's, then theirs.</span
					>
				</span>
				<Switch
					checked={sort.turnFirst}
					onCheckedChange={(on) => setSort({ ...sort, turnFirst: on })}
				/>
			</label>
		{/if}

		<label class="flex items-start justify-between gap-4">
			<span class="grid gap-0.5">
				<span>{closedLabel}</span>
				<span class="text-xs text-muted-foreground">
					Keep them at the end of the list for {KEEP_CLOSED_HOURS} hours after they close.
				</span>
			</span>
			<Switch checked={keepClosed} onCheckedChange={setKeepClosed} />
		</label>

		<div class="p-1!">
			<Button
				variant="ghost"
				class="w-full justify-start gap-2 px-2.5 text-ui font-normal"
				onclick={() => goto(editSectionsPath)}
			>
				<Pencil class="text-muted-foreground" />
				{hasSections ? 'Edit custom sections…' : 'Make custom sections…'}
			</Button>
		</div>
	</Popover.Content>
</Popover.Root>
