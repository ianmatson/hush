<script lang="ts">
	import { tick } from 'svelte';
	import { keysOf } from '$lib/keys.svelte';
	import {
		STACK_ROWS_BEFORE_COLLAPSE,
		collapsedStackWindow,
		type Stack,
		type StackMember
	} from '$lib/shared/stacks';
	import type { Turn } from '$lib/shared/types';
	import { cn } from '$lib/utils';
	import { ciBadge } from '$lib/ci-badge';
	import { itemHoverZone } from '$lib/item-hover.svelte';
	import Layers from '@lucide/svelte/icons/layers';

	let {
		stack,
		currentKey,
		outsideLabel = 'not in this list',
		onpick
	}: {
		stack: Stack;
		currentKey: string;
		outsideLabel?: string;
		onpick: (m: StackMember) => void;
	} = $props();

	const membersTopFirst = $derived([...stack.membersBottomFirst].reverse());
	const size = $derived(stack.membersBottomFirst.length);
	const positionOf = (m: StackMember) => stack.membersBottomFirst.indexOf(m) + 1;

	let showAll = $state(false);
	let toggle = $state<HTMLButtonElement>();
	async function showHiddenRows() {
		showAll = true;
		await tick();
		toggle?.focus();
	}
	const collapsible = $derived(size > STACK_ROWS_BEFORE_COLLAPSE);
	const shownRange = $derived(
		collapsible && !showAll
			? collapsedStackWindow(
					size,
					membersTopFirst.findIndex((m) => m.key === currentKey)
				)
			: { start: 0, end: size, hiddenAbove: 0, hiddenBelow: 0 }
	);
	const shownMembers = $derived(membersTopFirst.slice(shownRange.start, shownRange.end));

	const turnDot: Record<Turn, string> = {
		you: 'bg-primary',
		team: 'bg-signal-review',
		them: 'bg-muted-foreground/40',
		none: 'bg-muted-foreground/40'
	};
</script>

<section class="border-b px-2 py-2" aria-label="Stack">
	<div class="flex items-center gap-1.5 px-2 pt-0.5 pb-1 text-xs text-muted-foreground">
		<Layers class="size-3.5" />
		<span class="font-medium">Stack of {size}</span>
		{#if collapsible}
			<button
				bind:this={toggle}
				type="button"
				class="underline underline-offset-2 hover:text-foreground"
				aria-expanded={showAll}
				onclick={() => (showAll = !showAll)}>{showAll ? 'Show fewer' : 'Show all'}</button
			>
		{/if}
		<span class="ml-auto shrink-0"
			><kbd class="font-sans">{keysOf('dash.stackUp')[0] ?? ''}</kbd>
			<kbd class="font-sans">{keysOf('dash.stackDown')[0] ?? ''}</kbd> to move</span
		>
	</div>
	{#snippet hiddenRows(count: number, where: string)}
		{#if count}
			<button
				type="button"
				class="w-full rounded-lg px-2 py-0.5 pl-9 text-left text-xs text-muted-foreground/80 hover:bg-muted/60 hover:text-foreground"
				onclick={showHiddenRows}>{count} more {where}</button
			>
		{/if}
	{/snippet}
	{@render hiddenRows(shownRange.hiddenAbove, 'above')}
	<ol class="grid grid-cols-1">
		{#each shownMembers as m (m.key)}
			{@const current = m.key === currentKey}
			{@const ci = ciBadge(m.itemInList?.ci)}
			{@const itemInList = m.itemInList}
			<li>
				<button
					type="button"
					{@attach itemInList ? itemHoverZone(() => ({ item: itemInList, marks: [] })) : undefined}
					class={cn(
						'flex w-full items-center gap-2 rounded-lg px-2 py-1 text-left text-xs transition-colors',
						current
							? 'bg-muted font-medium text-foreground'
							: 'text-muted-foreground hover:bg-muted/60'
					)}
					aria-current={current || undefined}
					onclick={() => onpick(m)}
				>
					<span class="w-5 shrink-0 text-right tabular-nums opacity-60">{positionOf(m)}</span>
					<span
						class={cn(
							'size-1.5 shrink-0 rounded-full',
							m.itemInList ? turnDot[m.itemInList.turn] : 'border border-muted-foreground/50'
						)}
					></span>
					<span class="shrink-0 font-mono opacity-70">#{m.number}</span>
					<span class="min-w-0 flex-1 truncate">{m.title}</span>
					{#if !m.itemInList}
						<span class="shrink-0 opacity-70">{outsideLabel}</span>
					{:else if m.draft}
						<span class="shrink-0 opacity-70">draft</span>
					{/if}
					{#if ci}<ci.icon class={cn('size-3 shrink-0', ci.tone)} />{/if}
				</button>
			</li>
		{/each}
	</ol>
	{@render hiddenRows(shownRange.hiddenBelow, 'below')}
</section>
